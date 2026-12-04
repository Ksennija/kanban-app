import { prisma } from "./client.js";
import { pool } from "./pool.js";
import { findBoard, saveBoard } from "./boardRepository.js";
import { createUser, findUserByEmail } from "./userRepository.js";

const EMAIL_A = "boardrepo-a@example.com";
const EMAIL_B = "boardrepo-b@example.com";

const columnsA = [
  { id: "c1", title: "Todo", tasks: [{ id: "t1", title: "Write tests" }] },
  { id: "c2", title: "Done", tasks: [] },
];
const columnsB = [{ id: "c9", title: "Other", tasks: [] }];
const columnsC = [{ id: "c5", title: "Third", tasks: [] }];

async function newUser(email: string): Promise<string> {
  await createUser(email, "hashed-password");
  const user = await findUserByEmail(email);
  return user!.id;
}

describe("boardRepository", () => {
  let idA: string;
  let idB: string;

  beforeEach(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [EMAIL_A, EMAIL_B] } } });
    idA = await newUser(EMAIL_A);
    idB = await newUser(EMAIL_B);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [EMAIL_A, EMAIL_B] } } });
    await prisma.$disconnect();
    await pool.end();
  });

  it("returns null for a user who has no board", async () => {
    expect(await findBoard(idA)).toBeNull();
  });

  describe("the first save (base version 0)", () => {
    it("creates the board as version 1 and returns that version", async () => {
      expect(await saveBoard(idA, columnsA, 0)).toEqual({ kind: "saved", version: 1 });

      expect(await findBoard(idA)).toEqual({ columns: columnsA, version: 1 });
    });

    it("saves an empty board", async () => {
      await saveBoard(idA, [], 0);

      expect(await findBoard(idA)).toEqual({ columns: [], version: 1 });
    });

    it("is a conflict when a board already exists, and changes nothing", async () => {
      await saveBoard(idA, columnsA, 0);

      const result = await saveBoard(idA, columnsB, 0);

      expect(result).toEqual({ kind: "conflict", current: { columns: columnsA, version: 1 } });
      expect(await findBoard(idA)).toEqual({ columns: columnsA, version: 1 });
    });

    it("says no-user, and stores nothing, for a user that does not exist", async () => {
      expect(await saveBoard("no-such-user", columnsA, 0)).toEqual({ kind: "no-user" });
      expect(await prisma.board.count({ where: { userId: "no-such-user" } })).toBe(0);
    });
  });

  describe("a later save", () => {
    it("raises the version by one each time, and keeps the latest columns", async () => {
      await saveBoard(idA, columnsA, 0);

      expect(await saveBoard(idA, columnsB, 1)).toEqual({ kind: "saved", version: 2 });
      expect(await saveBoard(idA, columnsC, 2)).toEqual({ kind: "saved", version: 3 });

      expect(await findBoard(idA)).toEqual({ columns: columnsC, version: 3 });
      expect(await prisma.board.count({ where: { userId: idA } })).toBe(1);
    });

    it("is a conflict when it started from an old version, and stores nothing", async () => {
      await saveBoard(idA, columnsA, 0);
      await saveBoard(idA, columnsB, 1); // another tab saved: version 2

      const result = await saveBoard(idA, columnsC, 1); // this tab still has version 1

      expect(result).toEqual({ kind: "conflict", current: { columns: columnsB, version: 2 } });
      expect(await findBoard(idA)).toEqual({ columns: columnsB, version: 2 });
    });

    it("is a conflict when it claims a version that does not exist yet", async () => {
      await saveBoard(idA, columnsA, 0);

      const result = await saveBoard(idA, columnsB, 7);

      expect(result).toEqual({ kind: "conflict", current: { columns: columnsA, version: 1 } });
    });

    it("is a conflict with no current board when there is no board at all", async () => {
      expect(await saveBoard(idA, columnsA, 3)).toEqual({ kind: "conflict", current: null });
      expect(await findBoard(idA)).toBeNull();
    });

    it("lets exactly one of two saves from the same version win", async () => {
      await saveBoard(idA, columnsA, 0);

      const results = await Promise.all([
        saveBoard(idA, columnsB, 1),
        saveBoard(idA, columnsC, 1),
      ]);

      expect(results.filter((r) => r.kind === "saved")).toHaveLength(1);
      expect(results.filter((r) => r.kind === "conflict")).toHaveLength(1);
      const stored = await findBoard(idA);
      expect(stored?.version).toBe(2);
      const winner = results.find((r) => r.kind === "saved");
      expect(winner).toEqual({ kind: "saved", version: 2 });
    });

    it("lets exactly one of several simultaneous first saves create the board", async () => {
      const results = await Promise.all([
        saveBoard(idA, columnsA, 0),
        saveBoard(idA, columnsB, 0),
        saveBoard(idA, columnsC, 0),
      ]);

      expect(results.filter((r) => r.kind === "saved")).toHaveLength(1);
      expect(results.filter((r) => r.kind === "conflict")).toHaveLength(2);
      expect((await findBoard(idA))?.version).toBe(1);
    });
  });

  it("keeps every user's board and version separate", async () => {
    await saveBoard(idA, columnsA, 0);
    await saveBoard(idA, columnsC, 1);
    await saveBoard(idB, columnsB, 0);

    expect(await findBoard(idA)).toEqual({ columns: columnsC, version: 2 });
    expect(await findBoard(idB)).toEqual({ columns: columnsB, version: 1 });
  });

  it("deletes the board together with its user", async () => {
    await saveBoard(idA, columnsA, 0);

    await prisma.user.delete({ where: { id: idA } });

    expect(await prisma.board.count({ where: { userId: idA } })).toBe(0);
  });
});
