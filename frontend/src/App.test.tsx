import { jest } from "@jest/globals";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { apiFetch } from "./api/http";
import App from "./App";

type MockResponse = { status: number; body: unknown };

// Routes fetch calls by "METHOD /path"; each route returns the next queued response.
function mockApi(routes: Record<string, MockResponse[]>) {
  const fetchMock = jest.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${url}`;
    const response = routes[key]?.shift();
    if (!response) throw new Error(`Unexpected request: ${key}`);
    return {
      ok: response.status < 400,
      status: response.status,
      json: async () => response.body,
    };
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

const NOT_LOGGED_IN = {
  status: 401,
  body: { code: "unauthenticated", message: "Not logged in" },
};
const LOGGED_IN_ME = { status: 200, body: { email: "user@example.com" } };
const LOGIN_OK = { status: 200, body: { code: "logged-in", message: "Logged in" } };
const LOGOUT_OK = { status: 200, body: { code: "logged-out", message: "Logged out" } };
const REGISTER_OK = { status: 201, body: { code: "registered", message: "Registered" } };

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

async function signIn() {
  await userEvent.type(await screen.findByLabelText(/email/i), "user@example.com");
  await userEvent.type(screen.getByLabelText(/password/i), "ValidPass123");
  await userEvent.click(screen.getByRole("button", { name: /sign in/i }));
}

describe("App", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("shows the sign in page at / and at /signin when signed out, with no navigation bar", async () => {
    mockApi({ "GET /api/me": [NOT_LOGGED_IN, NOT_LOGGED_IN] });

    const { unmount } = renderAt("/");
    expect(await screen.findByRole("heading", { name: /sign in/i })).not.toBeNull();
    expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
    unmount();

    renderAt("/signin");
    expect(await screen.findByRole("heading", { name: /sign in/i })).not.toBeNull();
    expect(screen.queryByRole("button", { name: /sign out/i })).toBeNull();
  });

  it("shows the error page at an unknown URL, with a way back", async () => {
    mockApi({ "GET /api/me": [NOT_LOGGED_IN] });

    renderAt("/xyz");

    expect(await screen.findByRole("heading", { level: 1, name: "Page not found" })).not.toBeNull();
    expect(screen.getByRole("link", { name: "Go to sign in" }).getAttribute("href")).toBe("/signin");
  });

  it("shows the Board page, the user and a navigation bar to a user who is signed in already", async () => {
    mockApi({ "GET /api/me": [LOGGED_IN_ME] });

    renderAt("/board");

    expect(await screen.findByRole("heading", { level: 1, name: "Board" })).not.toBeNull();
    expect(screen.getByText("Logged in as user@example.com")).not.toBeNull();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Board" })).not.toBeNull();
    expect(within(nav).getByRole("button", { name: "Sign out" })).not.toBeNull();
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.queryByRole("heading", { name: /sign in/i })).toBeNull();
  });

  it.each(["/", "/signin", "/signup"])("sends a signed-in user opening %s to the Board page", async (path) => {
    mockApi({ "GET /api/me": [LOGGED_IN_ME] });

    renderAt(path);

    expect(await screen.findByRole("heading", { level: 1, name: "Board" })).not.toBeNull();
  });

  it("sends a signed-out user opening /board to the sign in page", async () => {
    mockApi({ "GET /api/me": [NOT_LOGGED_IN] });

    renderAt("/board");

    expect(await screen.findByRole("heading", { name: /sign in/i })).not.toBeNull();
  });

  it("shows the Board page after signing in", async () => {
    mockApi({ "GET /api/me": [NOT_LOGGED_IN, LOGGED_IN_ME], "POST /api/login": [LOGIN_OK] });

    renderAt("/signin");
    await signIn();

    expect(await screen.findByRole("heading", { level: 1, name: "Board" })).not.toBeNull();
    expect(screen.getByText("Logged in as user@example.com")).not.toBeNull();
  });

  it("gives each user their own board after one signs out and another signs in", async () => {
    localStorage.clear();
    const OTHER_ME = { status: 200, body: { email: "other@example.com" } };
    mockApi({
      "GET /api/me": [LOGGED_IN_ME, OTHER_ME],
      "POST /api/logout": [LOGOUT_OK],
      "POST /api/login": [LOGIN_OK],
    });

    renderAt("/board");
    await userEvent.type(
      (await screen.findAllByPlaceholderText("New task..."))[0],
      "First user task{Enter}",
    );
    expect(screen.getByText("First user task")).not.toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /sign out/i }));
    await userEvent.type(await screen.findByLabelText(/email/i), "other@example.com");
    await userEvent.type(screen.getByLabelText(/password/i), "ValidPass123");
    await userEvent.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByText("Create layout")).not.toBeNull();
    expect(screen.getByText("Logged in as other@example.com")).not.toBeNull();
    expect(screen.queryByText("First user task")).toBeNull();
  });

  it("says so, and stays on the sign in page, when the login is accepted but the session cannot be read", async () => {
    mockApi({ "GET /api/me": [NOT_LOGGED_IN, NOT_LOGGED_IN], "POST /api/login": [LOGIN_OK] });

    renderAt("/signin");
    await signIn();

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Signed in, but the session could not be started. Check that your browser allows cookies, then try again.",
    );
    expect(screen.getByRole("heading", { level: 1, name: "Sign in" })).not.toBeNull();
  });

  it("lands on the sign in page after signing up, says the account was created, and drops the message after signing in", async () => {
    mockApi({
      "GET /api/me": [NOT_LOGGED_IN, LOGGED_IN_ME],
      "POST /api/register": [REGISTER_OK],
      "POST /api/login": [LOGIN_OK],
    });

    renderAt("/signup");
    await userEvent.type(await screen.findByLabelText(/email/i), "new@example.com");
    await userEvent.type(screen.getByLabelText(/password/i), "ValidPass123");
    await userEvent.click(screen.getByRole("button", { name: /sign up/i }));

    expect((await screen.findByRole("status")).textContent).toBe("Account created. Sign in to continue.");

    await signIn();
    expect(await screen.findByRole("heading", { level: 1, name: "Board" })).not.toBeNull();
    expect(screen.queryByText("Account created. Sign in to continue.")).toBeNull();
  });

  it("returns to the sign in page after signing out, with no message", async () => {
    mockApi({ "GET /api/me": [LOGGED_IN_ME], "POST /api/logout": [LOGOUT_OK] });

    renderAt("/board");
    await userEvent.click(await screen.findByRole("button", { name: /sign out/i }));

    expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).not.toBeNull();
    expect(screen.queryByText(/user@example\.com/)).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("stays signed in and shows an error when signing out fails", async () => {
    mockApi({
      "GET /api/me": [LOGGED_IN_ME],
      "POST /api/logout": [{ status: 500, body: { code: "server-error", message: "Something went wrong" } }],
    });

    renderAt("/board");
    await userEvent.click(await screen.findByRole("button", { name: /sign out/i }));

    expect((await screen.findByRole("alert")).textContent).toBe("Something went wrong");
    expect(screen.getByText(/user@example\.com/)).not.toBeNull();
  });

  describe("a session that ended", () => {
    const SESSION_ENDED = "Your session ended. Sign in again.";

    it("sends the user to the sign in page with a message when any request answers 401", async () => {
      mockApi({ "GET /api/me": [LOGGED_IN_ME], "GET /api/anything": [NOT_LOGGED_IN] });
      renderAt("/board");
      await screen.findByRole("heading", { level: 1, name: "Board" });

      await act(async () => {
        await apiFetch("/api/anything");
      });

      expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).not.toBeNull();
      expect(screen.getByRole("status").textContent).toBe(SESSION_ENDED);
      expect(screen.queryByText(/user@example\.com/)).toBeNull();
    });

    it("shows the Board page again, without the message, after the user signs in again", async () => {
      mockApi({
        "GET /api/me": [LOGGED_IN_ME, LOGGED_IN_ME],
        "GET /api/anything": [NOT_LOGGED_IN],
        "POST /api/login": [LOGIN_OK],
      });
      renderAt("/board");
      await screen.findByRole("heading", { level: 1, name: "Board" });
      await act(async () => {
        await apiFetch("/api/anything");
      });
      await screen.findByText(SESSION_ENDED);

      await signIn();

      expect(await screen.findByRole("heading", { level: 1, name: "Board" })).not.toBeNull();
      expect(screen.queryByText(SESSION_ENDED)).toBeNull();
    });

    it("ignores a late 401 that arrives after the user has signed out", async () => {
      mockApi({
        "GET /api/me": [LOGGED_IN_ME],
        "POST /api/logout": [LOGOUT_OK],
        "GET /api/late": [NOT_LOGGED_IN],
      });
      renderAt("/board");
      await userEvent.click(await screen.findByRole("button", { name: /sign out/i }));
      await screen.findByRole("heading", { level: 1, name: "Sign in" });

      await act(async () => {
        await apiFetch("/api/late");
      });

      expect(screen.queryByRole("status")).toBeNull();
    });
  });
});
