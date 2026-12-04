import { jest } from "@jest/globals";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import NavBar from "./NavBar";
import { installFakeBoardApi } from "../../test/fakeBoardApi";
import { clearDraft, reportDraft } from "../../store/boardDrafts";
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

  });

  describe("when a change cannot be saved", () => {
    const LEAVE = "Your latest changes could not be saved. Leave anyway?";
    const SIGN_OUT = "Your latest changes could not be saved. Sign out anyway?";
    let confirmSpy: ReturnType<typeof jest.spyOn>;

    function Where() {
      return <p data-testid="where">{useLocation().pathname}</p>;
    }

    afterEach(() => {
      stopSync();
      clearDraft("c1");
      useBoardStore.setState({ columns: initialColumns });
    });

    // A board with one change that cannot be saved (the next save is answered with `status`), or
    // that can (no status). The page is /board unless told otherwise.
    async function setUp(options: { failWith?: number; path?: string; change?: boolean } = {}) {
      const { failWith, path = "/board", change = true } = options;
      confirmSpy = jest.spyOn(window, "confirm").mockReturnValue(false);
      const api = installFakeBoardApi([{ id: "c1", title: "Todo", tasks: [] }], async (url) => {
        if (url === "/api/logout") return { ok: true, status: 200, json: async () => ({}) };
        throw new Error(`Unexpected request: ${url}`);
      });
      await loadBoard("user@example.com");
      startSync();
      if (change) useBoardStore.getState().addTask("c1", "Last minute");
      if (failWith !== undefined) api.answerNext(failWith);
      const onLoggedOut = jest.fn();
      render(
        <MemoryRouter initialEntries={[path]}>
          <NavBar user={user} onLoggedOut={onLoggedOut} />
          <Where />
        </MemoryRouter>,
      );
      return { api, onLoggedOut };
    }
    const where = () => screen.getByTestId("where").textContent;

    it("lets the logo through without a question when nothing is unsaved", async () => {
      const { api } = await setUp({ change: false });

      await userEvent.click(screen.getByRole("link", { name: "Kanban" }));

      expect(where()).toBe("/");
      expect(confirmSpy).not.toHaveBeenCalled();
      expect(api.puts()).toHaveLength(0);
    });

    it("lets the Board link through without a question when nothing is unsaved", async () => {
      await setUp({ change: false, path: "/" });

      await userEvent.click(screen.getByRole("link", { name: "Board" }));

      expect(where()).toBe("/board");
      expect(confirmSpy).not.toHaveBeenCalled();
    });

    it("saves a waiting change and leaves by the logo without a question when that works", async () => {
      const { api } = await setUp();

      await userEvent.click(screen.getByRole("link", { name: "Kanban" }));

      await waitFor(() => expect(where()).toBe("/"));
      expect(api.puts()).toHaveLength(1);
      expect(JSON.stringify(api.getBoard())).toContain("Last minute");
      expect(confirmSpy).not.toHaveBeenCalled();
    });

    it("asks before leaving by the logo, and stays on the page when the user says no", async () => {
      await setUp({ failWith: 500 });

      await userEvent.click(screen.getByRole("link", { name: "Kanban" }));

      await waitFor(() => expect(confirmSpy).toHaveBeenCalledTimes(1));
      expect(confirmSpy).toHaveBeenCalledWith(LEAVE);
      expect(where()).toBe("/board");
    });

    it("leaves by the logo when the user says yes", async () => {
      await setUp({ failWith: 500 });
      confirmSpy.mockReturnValue(true);

      await userEvent.click(screen.getByRole("link", { name: "Kanban" }));

      await waitFor(() => expect(where()).toBe("/"));
    });

    it("asks the same before the Board link, from another page", async () => {
      await setUp({ failWith: 500, path: "/" });

      await userEvent.click(screen.getByRole("link", { name: "Board" }));

      await waitFor(() => expect(confirmSpy).toHaveBeenCalledWith(LEAVE));
      expect(where()).toBe("/");
    });

    it("does not intercept a Ctrl-click, which opens another tab and leaves the board where it is", async () => {
      const { api } = await setUp({ failWith: 500 });

      fireEvent.click(screen.getByRole("link", { name: "Kanban" }), { ctrlKey: true });

      expect(confirmSpy).not.toHaveBeenCalled();
      expect(api.puts()).toHaveLength(0);
    });

    it("asks before signing out, and neither signs out nor sends a logout when the user says no", async () => {
      const { api, onLoggedOut } = await setUp({ failWith: 500 });

      await userEvent.click(screen.getByRole("button", { name: "Sign out" }));

      await waitFor(() => expect(confirmSpy).toHaveBeenCalledWith(SIGN_OUT));
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Sign out" }).hasAttribute("disabled")).toBe(false),
      );
      expect(api.order).not.toContain("POST /api/logout");
      expect(onLoggedOut).not.toHaveBeenCalled();
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("signs out when the user says yes", async () => {
      const { api, onLoggedOut } = await setUp({ failWith: 500 });
      confirmSpy.mockReturnValue(true);

      await userEvent.click(screen.getByRole("button", { name: "Sign out" }));

      await waitFor(() => expect(onLoggedOut).toHaveBeenCalledTimes(1));
      expect(api.order).toContain("POST /api/logout");
    });

    describe("text typed in a New task field and not added", () => {
      const DRAFT = "You have text in a new task that has not been added.";

      it("makes the logo ask, and Cancel keeps the user on the page", async () => {
        const { api } = await setUp({ change: false });
        reportDraft("c1", "Not added yet");

        await userEvent.click(screen.getByRole("link", { name: "Kanban" }));

        await waitFor(() => expect(confirmSpy).toHaveBeenCalledWith(`${DRAFT} Leave anyway?`));
        expect(where()).toBe("/board");
        expect(api.puts()).toHaveLength(0);
      });

      it("lets the logo through when the user says yes", async () => {
        await setUp({ change: false });
        reportDraft("c1", "Not added yet");
        confirmSpy.mockReturnValue(true);

        await userEvent.click(screen.getByRole("link", { name: "Kanban" }));

        await waitFor(() => expect(where()).toBe("/"));
      });

      it("makes the Board link ask", async () => {
        await setUp({ change: false, path: "/" });
        reportDraft("c1", "Not added yet");

        await userEvent.click(screen.getByRole("link", { name: "Board" }));

        await waitFor(() => expect(confirmSpy).toHaveBeenCalledWith(`${DRAFT} Leave anyway?`));
        expect(where()).toBe("/");
      });

      it("makes Sign out ask, and Cancel sends no logout request", async () => {
        const { api, onLoggedOut } = await setUp({ change: false });
        reportDraft("c1", "Not added yet");

        await userEvent.click(screen.getByRole("button", { name: "Sign out" }));

        await waitFor(() => expect(confirmSpy).toHaveBeenCalledWith(`${DRAFT} Sign out anyway?`));
        expect(api.order).not.toContain("POST /api/logout");
        expect(onLoggedOut).not.toHaveBeenCalled();
      });

      it("does not ask when the field is empty again", async () => {
        await setUp({ change: false });
        reportDraft("c1", "Not added yet");
        reportDraft("c1", "");

        await userEvent.click(screen.getByRole("link", { name: "Kanban" }));

        expect(confirmSpy).not.toHaveBeenCalled();
        expect(where()).toBe("/");
      });
    });

    it("signs out without a question when the change can be saved", async () => {
      const { api, onLoggedOut } = await setUp();

      await userEvent.click(screen.getByRole("button", { name: "Sign out" }));

      await waitFor(() => expect(onLoggedOut).toHaveBeenCalledTimes(1));
      expect(confirmSpy).not.toHaveBeenCalled();
      expect(api.puts()).toHaveLength(1);
    });
  });

  it("signs out at once when there is nothing to save", async () => {
    const api = installFakeBoardApi(null, async () => ({ ok: true, status: 200, json: async () => ({}) }));
    const onLoggedOut = renderSignedIn("/board");

    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => expect(onLoggedOut).toHaveBeenCalledTimes(1));
    expect(api.puts()).toHaveLength(0);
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

describe("NavBar and the theme button", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("has the Dark mode button in the signed-out bar", () => {
    renderAt("/signin");

    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("button", { name: "Dark mode" })).not.toBeNull();
  });

  it("has the Dark mode button in the signed-in bar, next to Sign out", () => {
    render(
      <MemoryRouter initialEntries={["/board"]}>
        <NavBar user={{ email: "user@example.com" }} />
      </MemoryRouter>,
    );

    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("button", { name: "Dark mode" })).not.toBeNull();
    expect(within(nav).getByRole("button", { name: "Sign out" })).not.toBeNull();
  });

  it("has the button inside the navigation that the phone menu opens", () => {
    renderAt("/signin");

    const panel = screen.getByRole("navigation", { name: "Main" });
    const menuButton = screen.getByRole("button", { name: "Toggle navigation" });
    expect(panel.id).toBe(menuButton.getAttribute("aria-controls"));
    expect(panel.contains(screen.getByRole("button", { name: "Dark mode" }))).toBe(true);
  });

  it("switches the theme from the bar", async () => {
    document.documentElement.setAttribute("data-theme", "light");
    renderAt("/signin");

    await userEvent.click(screen.getByRole("button", { name: "Dark mode" }));

    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    document.documentElement.removeAttribute("data-theme");
    localStorage.clear();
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
