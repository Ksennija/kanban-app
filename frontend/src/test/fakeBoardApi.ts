import { jest } from "@jest/globals";

// A stand-in for GET and PUT /api/board for tests: one versioned board in memory, a log of the
// calls, and ways to make the next answers fail or wait, or to have "another tab" change the board.
// Other requests are not expected and throw, unless `others` answers them.
export type BoardCall = { method: "GET" | "PUT"; body?: unknown; keepalive?: boolean };

type Answer = { ok: boolean; status: number; json: () => Promise<unknown> };

export function installFakeBoardApi(
  initial: unknown[] | null = null,
  // Answers every request that is not for /api/board (sign in, /api/me, ...).
  others?: (url: string, init?: RequestInit) => Promise<Answer>,
) {
  let board: unknown[] | null = initial;
  // 0 means no board; a board starts at 1 and every accepted save raises it by one, as the server does.
  let version = initial === null ? 0 : 1;
  const calls: BoardCall[] = [];
  // Every request in order, "METHOD /path", including the ones for `others`.
  const order: string[] = [];
  const forced: Array<number | "network"> = [];
  const beforePut: Array<() => void> = [];
  let held: Array<() => void> | null = null;

  const fetchMock = jest.fn(async (url: string, init?: RequestInit) => {
    const method = (init?.method ?? "GET") as "GET" | "PUT";
    order.push(`${method} ${url}`);
    if (url !== "/api/board") {
      if (!others) throw new Error(`Unexpected request: ${url}`);
      return others(url, init);
    }
    const body = init?.body ? JSON.parse(init.body as string) : undefined;
    calls.push({ method, body, keepalive: init?.keepalive });

    if (held) await new Promise<void>((resolve) => held!.push(resolve));

    const next = forced.shift();
    if (next === "network") throw new TypeError("Failed to fetch");
    if (next !== undefined) {
      return { ok: next < 400, status: next, json: async () => ({ code: "forced", message: "forced" }) };
    }
    if (method === "PUT") {
      beforePut.shift()?.();
      if (body.baseVersion !== version) {
        return {
          ok: false,
          status: 409,
          json: async () => ({ code: "board-changed", message: "changed", columns: board, version }),
        };
      }
      board = body.columns;
      version += 1;
      return { ok: true, status: 200, json: async () => ({ columns: board, version }) };
    }
    if (board === null) {
      return { ok: false, status: 404, json: async () => ({ code: "no-board", message: "No board yet" }) };
    }
    return { ok: true, status: 200, json: async () => ({ columns: board, version }) };
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;

  return {
    calls,
    order,
    puts: () => calls.filter((c) => c.method === "PUT"),
    gets: () => calls.filter((c) => c.method === "GET"),
    getBoard: () => board,
    getVersion: () => version,
    // Another tab or device saves this board: the stored board changes and its version goes up
    // (or the board is removed with null).
    setBoard: (columns: unknown[] | null) => {
      board = columns;
      version = columns === null ? 0 : version + 1;
    },
    // Runs just before the next save is checked, to change the board "between" the client's
    // earlier request and this save.
    beforeNextPut: (change: () => void) => {
      beforePut.push(change);
    },
    // The next requests are answered with these statuses, in order ("network" = the request fails).
    answerNext: (...answers: Array<number | "network">) => {
      forced.push(...answers);
    },
    // Requests wait until release() is called.
    hold: () => {
      held = [];
    },
    release: () => {
      const waiting = held ?? [];
      held = null;
      waiting.forEach((resolve) => resolve());
    },
  };
}
