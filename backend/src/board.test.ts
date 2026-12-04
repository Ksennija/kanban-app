import request from "supertest";
import { createApp } from "./app.js";
import { prisma } from "./db/client.js";
import { pool } from "./db/pool.js";

const EMAIL_A = "boardroute-a@example.com";
const EMAIL_B = "boardroute-b@example.com";
const PASSWORD = "ValidPass123";
const UNAUTHENTICATED = { code: "unauthenticated", message: "Not logged in" };

const board = () => [
  { id: "c1", title: "Todo", tasks: [{ id: "t1", title: "Write tests" }] },
  { id: "c2", title: "Done", tasks: [] },
];
const otherBoard = () => [{ id: "c9", title: "Other", tasks: [] }];
const thirdBoard = () => [{ id: "c5", title: "Third", tasks: [] }];

async function signedInAgent(email: string) {
  const agent = request.agent(createApp());
  await agent.post("/api/register").send({ email, password: PASSWORD });
  await agent.post("/api/login").send({ email, password: PASSWORD });
  return agent;
}

type Agent = Awaited<ReturnType<typeof signedInAgent>>;

// PUT with the version the client started from (0: it has no board on the server yet; leave it out
// to get 0). An explicit undefined leaves the field out of the body, which is what the test for a
// missing baseVersion needs.
const put = (agent: Agent, columns: unknown, ...base: [unknown?]) =>
  agent.put("/api/board").send({ columns, baseVersion: base.length === 0 ? 0 : base[0] } as object);

// How many boards the two test users have. The table may hold other people's boards (a browser
// run against the same database, say), so the tests never count the whole table.
const testBoards = () =>
  prisma.board.count({ where: { user: { email: { in: [EMAIL_A, EMAIL_B] } } } });

async function removeUsers() {
  for (const email of [EMAIL_A, EMAIL_B]) {
    const user = await prisma.user.findUnique({ where: { email } });
    if (user) {
      await prisma.session.deleteMany({ where: { sess: { path: ["userId"], equals: user.id } } });
    }
  }
  await prisma.user.deleteMany({ where: { email: { in: [EMAIL_A, EMAIL_B] } } });
}

describe("/api/board", () => {
  beforeEach(removeUsers);
  afterAll(async () => {
    await removeUsers();
    await prisma.$disconnect();
    await pool.end();
  });

  describe("without a session", () => {
    it("rejects GET with 401 unauthenticated", async () => {
      const res = await request(createApp()).get("/api/board");

      expect(res.status).toBe(401);
      expect(res.body).toEqual(UNAUTHENTICATED);
    });

    it("rejects PUT with 401 unauthenticated and stores nothing", async () => {
      const res = await request(createApp())
        .put("/api/board")
        .send({ columns: board(), baseVersion: 0 });

      expect(res.status).toBe(401);
      expect(res.body).toEqual(UNAUTHENTICATED);
      expect(await testBoards()).toBe(0);
    });
  });

  describe("GET", () => {
    it("answers 404 no-board for a user who has no board yet", async () => {
      const agent = await signedInAgent(EMAIL_A);

      const res = await agent.get("/api/board");

      expect(res.status).toBe(404);
      expect(res.body).toEqual({ code: "no-board", message: "No board yet" });
    });

    it("returns the saved columns and their version", async () => {
      const agent = await signedInAgent(EMAIL_A);
      await put(agent, board(), 0);

      const res = await agent.get("/api/board");

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ columns: board(), version: 1 });
    });

    it("rejects a session whose user no longer exists with 401", async () => {
      const agent = await signedInAgent(EMAIL_A);
      await prisma.user.delete({ where: { email: EMAIL_A } });

      const res = await agent.get("/api/board");

      expect(res.status).toBe(401);
      expect(res.body).toEqual(UNAUTHENTICATED);
    });
  });

  describe("PUT", () => {
    it("saves the first board with base version 0 and returns it as version 1", async () => {
      const agent = await signedInAgent(EMAIL_A);

      const res = await put(agent, board(), 0);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ columns: board(), version: 1 });
    });

    it("replaces the board when saved from the current version, and raises the version", async () => {
      const agent = await signedInAgent(EMAIL_A);
      await put(agent, board(), 0);

      const res = await put(agent, otherBoard(), 1);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ columns: otherBoard(), version: 2 });
      expect((await agent.get("/api/board")).body).toEqual({ columns: otherBoard(), version: 2 });
      expect(await testBoards()).toBe(1);
    });

    it("never conflicts with its own earlier save: each answer's version is the next base", async () => {
      const agent = await signedInAgent(EMAIL_A);
      let version = 0;

      for (const columns of [board(), otherBoard(), thirdBoard(), board()]) {
        const res = await put(agent, columns, version);
        expect(res.status).toBe(200);
        version = res.body.version;
      }

      expect(version).toBe(4);
    });

    it("stores and returns the cleaned board: trimmed titles, unknown fields dropped", async () => {
      const agent = await signedInAgent(EMAIL_A);
      const dirty = [{ id: "c1", title: " Todo ", extra: 1, tasks: [{ id: "t1", title: " A ", x: 2 }] }];

      const res = await put(agent, dirty, 0);

      const clean = [{ id: "c1", title: "Todo", tasks: [{ id: "t1", title: "A" }] }];
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ columns: clean, version: 1 });
      expect((await agent.get("/api/board")).body).toEqual({ columns: clean, version: 1 });
    });

    describe("when the board was changed elsewhere", () => {
      const CONFLICT = { code: "board-changed", message: "The board was changed somewhere else" };

      it("answers 409 with the current board and version, and stores nothing", async () => {
        const tabA = await signedInAgent(EMAIL_A);
        await put(tabA, board(), 0); // version 1, seen by both tabs
        await put(tabA, otherBoard(), 1); // the other tab saved: version 2

        const res = await put(tabA, thirdBoard(), 1); // this tab still has version 1

        expect(res.status).toBe(409);
        expect(res.body).toEqual({ ...CONFLICT, columns: otherBoard(), version: 2 });
        expect((await tabA.get("/api/board")).body).toEqual({ columns: otherBoard(), version: 2 });
      });

      it("lets the user keep their version: saving again from the version in the 409 works", async () => {
        const agent = await signedInAgent(EMAIL_A);
        await put(agent, board(), 0);
        await put(agent, otherBoard(), 1);
        const refused = await put(agent, thirdBoard(), 1);

        const res = await put(agent, thirdBoard(), refused.body.version);

        expect(res.status).toBe(200);
        expect(res.body).toEqual({ columns: thirdBoard(), version: 3 });
      });

      it("answers 409 for the first save when a board already exists", async () => {
        const agent = await signedInAgent(EMAIL_A);
        await put(agent, board(), 0);

        const res = await put(agent, otherBoard(), 0);

        expect(res.status).toBe(409);
        expect(res.body).toEqual({ ...CONFLICT, columns: board(), version: 1 });
      });

      it("answers 409 with no board when it claims a version but there is no board", async () => {
        const agent = await signedInAgent(EMAIL_A);

        const res = await put(agent, board(), 4);

        expect(res.status).toBe(409);
        expect(res.body).toEqual({ ...CONFLICT, columns: null, version: 0 });
        expect(await testBoards()).toBe(0);
      });

      it("lets exactly one of two simultaneous saves from the same version win", async () => {
        const agent = await signedInAgent(EMAIL_A);
        await put(agent, board(), 0);

        const [first, second] = await Promise.all([
          put(agent, otherBoard(), 1),
          put(agent, thirdBoard(), 1),
        ]);

        expect([first.status, second.status].sort()).toEqual([200, 409]);
        const winner = first.status === 200 ? first : second;
        const loser = first.status === 200 ? second : first;
        expect(winner.body.version).toBe(2);
        expect(loser.body.columns).toEqual(winner.body.columns);
        expect((await agent.get("/api/board")).body).toEqual({ columns: winner.body.columns, version: 2 });
      });

      it("checks the board before the version: an invalid board is a 400, not a 409", async () => {
        const agent = await signedInAgent(EMAIL_A);
        await put(agent, board(), 0);
        const duplicate = [
          { id: "c1", title: "A", tasks: [] },
          { id: "c1", title: "B", tasks: [] },
        ];

        const res = await put(agent, duplicate, 99);

        expect(res.status).toBe(400);
        expect(res.body.code).toBe("invalid-board");
      });
    });

    it("answers 400 invalid-board for an invalid board and keeps the old one and its version", async () => {
      const agent = await signedInAgent(EMAIL_A);
      await put(agent, board(), 0);
      const duplicate = [
        { id: "c1", title: "A", tasks: [] },
        { id: "c1", title: "B", tasks: [] },
      ];

      const res = await put(agent, duplicate, 1);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ code: "invalid-board", message: "The board is not valid" });
      expect((await agent.get("/api/board")).body).toEqual({ columns: board(), version: 1 });
    });

    it.each([
      ["no baseVersion", undefined],
      ["a baseVersion that is a string", "1"],
      ["a baseVersion with a fraction", 1.5],
      ["a negative baseVersion", -1],
      ["a baseVersion that is null", null],
      ["a baseVersion that is not finite", "Infinity"],
    ])("answers 400 invalid-board for %s and stores nothing", async (_name, baseVersion) => {
      const agent = await signedInAgent(EMAIL_A);

      const res = await put(agent, board(), baseVersion);

      expect(res.status).toBe(400);
      expect(res.body.code).toBe("invalid-board");
      expect(await testBoards()).toBe(0);
    });

    it.each([
      ["no columns field", { baseVersion: 0 }],
      ["columns that is not an array", { columns: "x", baseVersion: 0 }],
      ["a body that is not an object", []],
    ])("answers 400 invalid-board for %s and stores nothing", async (_name, body) => {
      const agent = await signedInAgent(EMAIL_A);

      const res = await agent.put("/api/board").send(body as object);

      expect(res.status).toBe(400);
      expect(res.body.code).toBe("invalid-board");
      expect(await testBoards()).toBe(0);
    });

    it("answers 400 invalid-json for a body that is not JSON", async () => {
      const agent = await signedInAgent(EMAIL_A);

      const res = await agent
        .put("/api/board")
        .set("Content-Type", "application/json")
        .send("{not json");

      expect(res.status).toBe(400);
      expect(res.body.code).toBe("invalid-json");
    });

    it("uses the user of the session, never one named in the body", async () => {
      const agentA = await signedInAgent(EMAIL_A);
      const agentB = await signedInAgent(EMAIL_B);
      const userB = await prisma.user.findUnique({ where: { email: EMAIL_B } });

      await agentA.put("/api/board").send({ userId: userB!.id, columns: board(), baseVersion: 0 });

      expect((await agentA.get("/api/board")).body).toEqual({ columns: board(), version: 1 });
      expect((await agentB.get("/api/board")).status).toBe(404);
    });

    it("rejects a session whose user no longer exists with 401", async () => {
      const agent = await signedInAgent(EMAIL_A);
      await prisma.user.delete({ where: { email: EMAIL_A } });

      const res = await put(agent, board(), 0);

      expect(res.status).toBe(401);
      expect(res.body).toEqual(UNAUTHENTICATED);
    });

    it("accepts a body larger than the default 100 kb, up to 256 kb", async () => {
      const agent = await signedInAgent(EMAIL_A);
      const tasks = (offset: number) =>
        Array.from({ length: 500 }, (_, i) => ({ id: `t${offset + i}`, title: "x".repeat(190) }));
      const large = [
        { id: "c1", title: "A", tasks: tasks(0) },
        { id: "c2", title: "B", tasks: tasks(500) },
      ];
      expect(JSON.stringify({ columns: large, baseVersion: 0 }).length).toBeGreaterThan(100 * 1024);

      const res = await put(agent, large, 0);

      expect(res.status).toBe(200);
    });

    it("answers 413 for a body over 256 kb and stores nothing", async () => {
      const agent = await signedInAgent(EMAIL_A);
      const huge = [{ id: "c1", title: "A", tasks: [{ id: "t1", title: "x".repeat(300 * 1024) }] }];

      const res = await put(agent, huge, 0);

      expect(res.status).toBe(413);
      expect(res.body.code).toBe("payload-too-large");
      expect(await testBoards()).toBe(0);
    });
  });

  describe("two users", () => {
    it("never see each other's board or version", async () => {
      const agentA = await signedInAgent(EMAIL_A);
      const agentB = await signedInAgent(EMAIL_B);
      await put(agentA, board(), 0);
      await put(agentA, thirdBoard(), 1);

      expect((await agentB.get("/api/board")).status).toBe(404);
      await put(agentB, otherBoard(), 0);

      expect((await agentA.get("/api/board")).body).toEqual({ columns: thirdBoard(), version: 2 });
      expect((await agentB.get("/api/board")).body).toEqual({ columns: otherBoard(), version: 1 });
    });
  });
});
