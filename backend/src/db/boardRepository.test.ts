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

  it("returns the columns that were saved, unchanged", async () => {
    await saveBoard(idA, columnsA);

    expect(await findBoard(idA)).toEqual(columnsA);
  });

  it("replaces the board when saved again", async () => {
    await saveBoard(idA, columnsA);

    await saveBoard(idA, columnsB);

    expect(await findBoard(idA)).toEqual(columnsB);
    expect(await prisma.board.count({ where: { userId: idA } })).toBe(1);
  });

  it("keeps every user's board separate", async () => {
    await saveBoard(idA, columnsA);
    await saveBoard(idB, columnsB);

    expect(await findBoard(idA)).toEqual(columnsA);
    expect(await findBoard(idB)).toEqual(columnsB);
  });

  it("saves an empty board", async () => {
    await saveBoard(idA, []);

    expect(await findBoard(idA)).toEqual([]);
  });

  it("deletes the board together with its user", async () => {
    await saveBoard(idA, columnsA);

    await prisma.user.delete({ where: { id: idA } });

    expect(await prisma.board.count({ where: { userId: idA } })).toBe(0);
  });

  it("saves nothing and says so for a user that does not exist", async () => {
    expect(await saveBoard("no-such-user", columnsA)).toBe("no-user");
    expect(await prisma.board.count({ where: { userId: "no-such-user" } })).toBe(0);
  });

  it("says saved when it saves", async () => {
    expect(await saveBoard(idA, columnsA)).toBe("saved");
  });
});
