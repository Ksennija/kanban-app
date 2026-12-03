import { jest } from "@jest/globals";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import NavBar from "./NavBar";
import { installFakeBoardApi } from "../../test/fakeBoardApi";
import { initialColumns, useBoardStore } from "../../store/boardStore";
import { loadBoard, startSync, stopSync } from "../../store/boardSync";

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <NavBar user={null} />
    </MemoryRouter>,
  );
}

describe("NavBar", () => {
  it("shows only Sign up and Sign in links", () => {
    renderAt("/signin");

    const nav = screen.getByRole("navigation");
    expect(nav.querySelectorAll("a")).toHaveLength(2);
    expect(
      screen.getByRole("link", { name: "Sign up" }).getAttribute("href"),
    ).toBe("/signup");
    expect(
      screen.getByRole("link", { name: "Sign in" }).getAttribute("href"),
    ).toBe("/signin");
    expect(screen.queryByRole("link", { name: "Board" })).toBeNull();
  });

  it("marks only the link for the current page", () => {
    renderAt("/signin");

    expect(
      screen
        .getByRole("link", { name: "Sign in" })
        .getAttribute("aria-current"),
    ).toBe("page");
    expect(
      screen
        .getByRole("link", { name: "Sign up" })
        .getAttribute("aria-current"),
    ).toBeNull();
  });

  it("marks no link on /", () => {
    renderAt("/");

    expect(
      screen
        .getAllByRole("link")
        .filter((link) => link.getAttribute("aria-current") === "page"),
    ).toHaveLength(0);
  });
});

describe("NavBar when signed in", () => {
  const user = { email: "user@example.com" };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  function renderSignedIn(path: string, onLoggedOut = jest.fn()) {
    render(
      <MemoryRouter initialEntries={[path]}>
        <NavBar user={user} onLoggedOut={onLoggedOut} />
      </MemoryRouter>,
    );
    return onLoggedOut;
  }

  function mockLogout(status: number) {
    globalThis.fetch = jest.fn(async () => ({
      ok: status < 400,
      status,
    })) as unknown as typeof fetch;
  }

  it("shows Board and Sign out, but not Sign up or Sign in", () => {
    renderSignedIn("/board");

    const nav = screen.getByRole("navigation");
    const names = within(nav)
      .getAllByRole("link")
      .map((link) => link.textContent);
    expect(
      screen.getByRole("link", { name: "Kanban" }).getAttribute("href"),
    ).toBe("/");
    expect(names).toEqual(["Board"]);
    expect(screen.getByRole("button", { name: "Sign out" })).not.toBeNull();
    expect(screen.queryByRole("link", { name: /sign (up|in)/i })).toBeNull();
  });

  it("marks the current page", () => {
    renderSignedIn("/board");

    expect(
      screen.getByRole("link", { name: "Board" }).getAttribute("aria-current"),
    ).toBe("page");
  });

  it("calls onLoggedOut after a successful logout", async () => {
    mockLogout(200);
    const onLoggedOut = renderSignedIn("/board");

    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));

    expect(onLoggedOut).toHaveBeenCalledTimes(1);
  });

  describe("a board change that is still waiting to be saved", () => {
    afterEach(() => {
      stopSync();
      useBoardStore.setState({ columns: initialColumns });
    });

    async function withUnsavedChange(logoutStatus: number, putStatus?: number) {
      const api = installFakeBoardApi(
        [{ id: "c1", title: "Todo", tasks: [] }],
        async (url) => {
          if (url === "/api/logout") return { ok: logoutStatus < 400, status: logoutStatus, json: async () => ({}) };
          throw new Error(`Unexpected request: ${url}`);
        },
      );
      if (putStatus !== undefined) api.answerNext(putStatus);
      await loadBoard("user@example.com");
      startSync();
      useBoardStore.getState().addTask("c1", "Last minute");
      const onLoggedOut = renderSignedIn("/board");
      return { api, onLoggedOut };
    }

    it("is saved before the session is ended by signing out", async () => {
      const { api, onLoggedOut } = await withUnsavedChange(200);

      await userEvent.click(screen.getByRole("button", { name: "Sign out" }));

      expect(api.order.filter((c) => c !== "GET /api/board")).toEqual(["PUT /api/board", "POST /api/logout"]);
      expect(JSON.stringify(api.getBoard())).toContain("Last minute");
      expect(onLoggedOut).toHaveBeenCalledTimes(1);
    });

    it("still signs out when saving it fails", async () => {
      const { onLoggedOut } = await withUnsavedChange(200, 500);

      await userEvent.click(screen.getByRole("button", { name: "Sign out" }));

      expect(onLoggedOut).toHaveBeenCalledTimes(1);
    });
  });

  it("signs out at once when there is nothing to save", async () => {
    const api = installFakeBoardApi(null, async () => ({ ok: true, status: 200, json: async () => ({}) }));
    const onLoggedOut = renderSignedIn("/board");

    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));

    expect(api.puts()).toHaveLength(0);
    expect(onLoggedOut).toHaveBeenCalledTimes(1);
  });

  it("shows an error and stays signed in when logout fails", async () => {
    mockLogout(500);
    const onLoggedOut = renderSignedIn("/board");

    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Something went wrong",
    );
    expect(onLoggedOut).not.toHaveBeenCalled();
  });
});

describe("NavBar mobile menu", () => {
  function renderMenu() {
    render(
      <MemoryRouter initialEntries={["/board"]}>
        <NavBar user={{ email: "user@example.com" }} />
        <button type="button">Outside</button>
      </MemoryRouter>,
    );
    return screen.getByRole("button", { name: "Toggle navigation" });
  }

  it("starts closed and points at the navigation panel", () => {
    const menu = renderMenu();

    expect(menu.getAttribute("aria-expanded")).toBe("false");
    expect(menu.textContent).toBe("☰");
    expect(menu.getAttribute("aria-controls")).toBe(
      screen.getByRole("navigation").id,
    );
  });

  it("opens on click and shows × while open", async () => {
    const menu = renderMenu();

    await userEvent.click(menu);

    expect(menu.getAttribute("aria-expanded")).toBe("true");
    expect(menu.textContent).toBe("×");
  });

  it.each([
    ["Enter", "{Enter}"],
    ["Space", " "],
  ])("opens and closes with %s", async (_name, key) => {
    const menu = renderMenu();
    menu.focus();

    await userEvent.keyboard(key);
    expect(menu.getAttribute("aria-expanded")).toBe("true");

    await userEvent.keyboard(key);
    expect(menu.getAttribute("aria-expanded")).toBe("false");
  });

  it("closes on Escape and returns focus to the button", async () => {
    const menu = renderMenu();
    await userEvent.click(menu);
    screen.getByRole("link", { name: "Board" }).focus();

    await userEvent.keyboard("{Escape}");

    expect(menu.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(menu);
  });

  it("closes on a click outside the header", async () => {
    const menu = renderMenu();
    await userEvent.click(menu);

    await userEvent.click(screen.getByRole("button", { name: "Outside" }));

    expect(menu.getAttribute("aria-expanded")).toBe("false");
  });

  it("closes after a link is chosen", async () => {
    const menu = renderMenu();
    await userEvent.click(menu);

    await userEvent.click(screen.getByRole("link", { name: "Board" }));

    expect(menu.getAttribute("aria-expanded")).toBe("false");
  });

  it("stays open when the panel itself is clicked, not a link", async () => {
    const menu = renderMenu();
    await userEvent.click(menu);

    await userEvent.click(screen.getByRole("navigation"));

    expect(menu.getAttribute("aria-expanded")).toBe("true");
  });
});
