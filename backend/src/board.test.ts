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

async function signedInAgent(email: string) {
  const agent = request.agent(createApp());
  await agent.post("/api/register").send({ email, password: PASSWORD });
  await agent.post("/api/login").send({ email, password: PASSWORD });
  return agent;
}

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
      const res = await request(createApp()).put("/api/board").send({ columns: board() });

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

    it("returns the saved columns", async () => {
      const agent = await signedInAgent(EMAIL_A);
      await agent.put("/api/board").send({ columns: board() });

      const res = await agent.get("/api/board");

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ columns: board() });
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
    it("saves the board and returns it", async () => {
      const agent = await signedInAgent(EMAIL_A);

      const res = await agent.put("/api/board").send({ columns: board() });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ columns: board() });
    });

    it("replaces the board when saved again", async () => {
      const agent = await signedInAgent(EMAIL_A);
      await agent.put("/api/board").send({ columns: board() });

      await agent.put("/api/board").send({ columns: otherBoard() });

      expect((await agent.get("/api/board")).body).toEqual({ columns: otherBoard() });
      expect(await testBoards()).toBe(1);
    });

    it("stores and returns the cleaned board: trimmed titles, unknown fields dropped", async () => {
      const agent = await signedInAgent(EMAIL_A);
      const dirty = [{ id: "c1", title: " Todo ", extra: 1, tasks: [{ id: "t1", title: " A ", x: 2 }] }];

      const res = await agent.put("/api/board").send({ columns: dirty });

      const clean = [{ id: "c1", title: "Todo", tasks: [{ id: "t1", title: "A" }] }];
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ columns: clean });
      expect((await agent.get("/api/board")).body).toEqual({ columns: clean });
    });

    it("answers 400 invalid-board for an invalid board and keeps the old one", async () => {
      const agent = await signedInAgent(EMAIL_A);
      await agent.put("/api/board").send({ columns: board() });
      const duplicate = [
        { id: "c1", title: "A", tasks: [] },
        { id: "c1", title: "B", tasks: [] },
      ];

      const res = await agent.put("/api/board").send({ columns: duplicate });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ code: "invalid-board", message: "The board is not valid" });
      expect((await agent.get("/api/board")).body).toEqual({ columns: board() });
    });

    it.each([
      ["no columns field", {}],
      ["columns that is not an array", { columns: "x" }],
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

      await agentA.put("/api/board").send({ userId: userB!.id, columns: board() });

      expect((await agentA.get("/api/board")).body).toEqual({ columns: board() });
      expect((await agentB.get("/api/board")).status).toBe(404);
    });

    it("rejects a session whose user no longer exists with 401", async () => {
      const agent = await signedInAgent(EMAIL_A);
      await prisma.user.delete({ where: { email: EMAIL_A } });

      const res = await agent.put("/api/board").send({ columns: board() });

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
      expect(JSON.stringify({ columns: large }).length).toBeGreaterThan(100 * 1024);

      const res = await agent.put("/api/board").send({ columns: large });

      expect(res.status).toBe(200);
    });

    it("answers 413 for a body over 256 kb and stores nothing", async () => {
      const agent = await signedInAgent(EMAIL_A);
      const huge = [{ id: "c1", title: "A", tasks: [{ id: "t1", title: "x".repeat(300 * 1024) }] }];

      const res = await agent.put("/api/board").send({ columns: huge });

      expect(res.status).toBe(413);
      expect(res.body.code).toBe("payload-too-large");
      expect(await testBoards()).toBe(0);
    });
  });

  describe("two users", () => {
    it("never see each other's board", async () => {
      const agentA = await signedInAgent(EMAIL_A);
      const agentB = await signedInAgent(EMAIL_B);
      await agentA.put("/api/board").send({ columns: board() });

      expect((await agentB.get("/api/board")).status).toBe(404);
      await agentB.put("/api/board").send({ columns: otherBoard() });

      expect((await agentA.get("/api/board")).body).toEqual({ columns: board() });
      expect((await agentB.get("/api/board")).body).toEqual({ columns: otherBoard() });
    });
  });
});
