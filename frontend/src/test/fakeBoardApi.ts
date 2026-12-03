import { jest } from "@jest/globals";

// A stand-in for GET and PUT /api/board for tests: one board in memory, a log of the calls, and
// ways to make the next answers fail or wait. Other requests are not expected and throw.
export type BoardCall = { method: "GET" | "PUT"; body?: unknown; keepalive?: boolean };

type Answer = { ok: boolean; status: number; json: () => Promise<unknown> };

export function installFakeBoardApi(
  initial: unknown[] | null = null,
  // Answers every request that is not for /api/board (sign in, /api/me, ...).
  others?: (url: string, init?: RequestInit) => Promise<Answer>,
) {
  let board: unknown[] | null = initial;
  const calls: BoardCall[] = [];
  // Every request in order, "METHOD /path", including the ones for `others`.
  const order: string[] = [];
  const forced: Array<number | "network"> = [];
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
      board = body.columns;
      return { ok: true, status: 200, json: async () => ({ columns: board }) };
    }
    if (board === null) {
      return { ok: false, status: 404, json: async () => ({ code: "no-board", message: "No board yet" }) };
    }
    return { ok: true, status: 200, json: async () => ({ columns: board }) };
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;

  return {
    calls,
    order,
    puts: () => calls.filter((c) => c.method === "PUT"),
    gets: () => calls.filter((c) => c.method === "GET"),
    getBoard: () => board,
    setBoard: (columns: unknown[] | null) => {
      board = columns;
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
