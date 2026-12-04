import { jest } from "@jest/globals";
import { getBoard, saveBoard } from "./board";
import { onSessionEnded } from "./http";

const columns = [
  { id: "c1", title: "Todo", tasks: [{ id: "t1", title: "Write tests" }] },
  { id: "c2", title: "Done", tasks: [] },
];

function mockFetchResponse(status: number, body: unknown) {
  const fetchMock = jest.fn(async (_url: string, _init?: RequestInit) => ({
    ok: status < 400,
    status,
    json: async () => body,
  }));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

function mockNetworkFailure() {
  globalThis.fetch = jest.fn(async () => {
    throw new TypeError("Failed to fetch");
  }) as unknown as typeof fetch;
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe("getBoard", () => {
  it("requests /api/board and returns the columns", async () => {
    const fetchMock = mockFetchResponse(200, { columns, version: 4 });

    const result = await getBoard();

    expect(fetchMock).toHaveBeenCalledWith("/api/board");
    expect(result).toEqual({ kind: "board", columns, version: 4 });
  });

  it("returns none when the user has no board yet (404)", async () => {
    mockFetchResponse(404, { code: "no-board", message: "No board yet" });

    expect(await getBoard()).toEqual({ kind: "none" });
  });

  it("returns signed-out for a 401, and tells the app the session ended", async () => {
    mockFetchResponse(401, { code: "unauthenticated", message: "Not logged in" });
    const listener = jest.fn();
    const stop = onSessionEnded(listener);

    expect(await getBoard()).toEqual({ kind: "signed-out" });

    expect(listener).toHaveBeenCalledTimes(1);
    stop();
  });

  it("returns failed for a server error", async () => {
    mockFetchResponse(500, { code: "server-error", message: "Something went wrong" });

    expect(await getBoard()).toEqual({ kind: "failed" });
  });

  it("returns failed when the request itself fails", async () => {
    mockNetworkFailure();

    expect(await getBoard()).toEqual({ kind: "failed" });
  });

  it("returns failed when the answer is not the agreed JSON shape", async () => {
    mockFetchResponse(200, { unexpected: true });
    expect(await getBoard()).toEqual({ kind: "failed" });

    mockFetchResponse(200, { columns: "x", version: 1 });
    expect(await getBoard()).toEqual({ kind: "failed" });

    mockFetchResponse(200, { columns }); // no version
    expect(await getBoard()).toEqual({ kind: "failed" });

    mockFetchResponse(200, { columns, version: "2" }); // not a number
    expect(await getBoard()).toEqual({ kind: "failed" });
  });
});

describe("saveBoard", () => {
  it("puts the columns and the version they started from as JSON to /api/board", async () => {
    const fetchMock = mockFetchResponse(200, { columns, version: 6 });

    const result = await saveBoard(columns, 5);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/board");
    expect(init?.method).toBe("PUT");
    expect(new Headers(init?.headers).get("Content-Type")).toBe("application/json");
    expect(JSON.parse(init?.body as string)).toEqual({ columns, baseVersion: 5 });
    expect(result).toEqual({ kind: "saved", version: 6 });
  });

  it("asks the browser to finish the request when the page closes, when keepalive is set", async () => {
    const fetchMock = mockFetchResponse(200, { columns, version: 2 });

    await saveBoard(columns, 1, { keepalive: true });

    expect(fetchMock.mock.calls[0][1]?.keepalive).toBe(true);
  });

  it("does not set keepalive by default", async () => {
    const fetchMock = mockFetchResponse(200, { columns });

    await saveBoard(columns, 1);

    expect(fetchMock.mock.calls[0][1]?.keepalive).toBeUndefined();
  });

  it("leaves keepalive off for a body too large for it (about 64 kb), instead of failing", async () => {
    const fetchMock = mockFetchResponse(200, { columns });
    const large = [{ id: "c1", title: "A", tasks: [{ id: "t1", title: "x".repeat(70_000) }] }];

    await saveBoard(large, 1, { keepalive: true });

    expect(fetchMock.mock.calls[0][1]?.keepalive).toBeUndefined();
  });

  it("sends version 0 when there is no board on the server yet", async () => {
    const fetchMock = mockFetchResponse(200, { columns, version: 1 });

    const result = await saveBoard(columns, 0);

    expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string).baseVersion).toBe(0);
    expect(result).toEqual({ kind: "saved", version: 1 });
  });

  it("returns failed when the answer to a save has no usable version", async () => {
    mockFetchResponse(200, { columns });
    expect(await saveBoard(columns, 1)).toEqual({ kind: "failed" });

    mockFetchResponse(200, { columns, version: "2" });
    expect(await saveBoard(columns, 1)).toEqual({ kind: "failed" });
  });

  describe("when the board was changed elsewhere (409)", () => {
    const theirs = [{ id: "t9", title: "Theirs", tasks: [] }];

    it("returns conflict with the current board and version", async () => {
      mockFetchResponse(409, { code: "board-changed", message: "x", columns: theirs, version: 8 });

      expect(await saveBoard(columns, 5)).toEqual({ kind: "conflict", columns: theirs, version: 8 });
    });

    it("returns conflict with no board when the server has none", async () => {
      mockFetchResponse(409, { code: "board-changed", message: "x", columns: null, version: 0 });

      expect(await saveBoard(columns, 5)).toEqual({ kind: "conflict", columns: null, version: 0 });
    });

    it("does not tell the app that the session ended", async () => {
      mockFetchResponse(409, { code: "board-changed", message: "x", columns: theirs, version: 8 });
      const listener = jest.fn();
      const stop = onSessionEnded(listener);

      await saveBoard(columns, 5);

      expect(listener).not.toHaveBeenCalled();
      stop();
    });

    it("returns failed when the 409 does not carry the current board and version", async () => {
      mockFetchResponse(409, { code: "board-changed" });
      expect(await saveBoard(columns, 5)).toEqual({ kind: "failed" });

      mockFetchResponse(409, { columns: "x", version: 3 });
      expect(await saveBoard(columns, 5)).toEqual({ kind: "failed" });

      mockFetchResponse(409, { columns: theirs, version: "3" });
      expect(await saveBoard(columns, 5)).toEqual({ kind: "failed" });
    });
  });

  it.each([
    [400, "invalid-board"],
    [413, "payload-too-large"],
  ])("returns rejected for a %i, which retrying cannot fix", async (status, code) => {
    mockFetchResponse(status, { code, message: "No" });

    expect(await saveBoard(columns, 1)).toEqual({ kind: "rejected" });
  });

  it("returns signed-out for a 401, and tells the app the session ended", async () => {
    mockFetchResponse(401, { code: "unauthenticated", message: "Not logged in" });
    const listener = jest.fn();
    const stop = onSessionEnded(listener);

    expect(await saveBoard(columns, 1)).toEqual({ kind: "signed-out" });

    expect(listener).toHaveBeenCalledTimes(1);
    stop();
  });

  it.each([500, 502, 503])("returns failed for a %i, which may work later", async (status) => {
    mockFetchResponse(status, { code: "server-error", message: "Something went wrong" });

    expect(await saveBoard(columns, 1)).toEqual({ kind: "failed" });
  });

  it("returns failed when the request itself fails", async () => {
    mockNetworkFailure();

    expect(await saveBoard(columns, 1)).toEqual({ kind: "failed" });
  });
});
