import { StrictMode } from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { installFakeBoardApi } from "../test/fakeBoardApi";
import { initialColumns, useBoardStore } from "../store/boardStore";
import { boardStorageKey } from "../utils/boardStorage";
import BoardPage from "./BoardPage";

const ann = { email: "ann@example.com" };
const bob = { email: "bob@example.com" };

const annsBoard = [
  { id: "a1", title: "Ann column", tasks: [{ id: "at1", title: "Ann task" }] },
];
const bobsBoard = [
  { id: "b1", title: "Bob column", tasks: [{ id: "bt1", title: "Bob task" }] },
];

const column = (name: string) =>
  screen.getByRole("heading", { level: 2, name }).closest("div") as HTMLElement;

async function renderBoard(user = ann) {
  const view = render(<BoardPage user={user} />);
  await screen.findAllByRole("heading", { level: 2 });
  return view;
}

async function addTask(columnName: string, title: string) {
  await userEvent.type(
    within(column(columnName)).getByPlaceholderText("New task..."),
    `${title}{Enter}`,
  );
}

describe("BoardPage", () => {
  beforeEach(() => {
    localStorage.clear();
    useBoardStore.setState({ columns: initialColumns });
  });

  it("has the one h1, Board", async () => {
    installFakeBoardApi(null);
    await renderBoard();

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "Board" })).not.toBeNull();
  });

  it("does not show the board before it is loaded", async () => {
    installFakeBoardApi(annsBoard);
    render(<BoardPage user={ann} />);

    expect(screen.getByRole("status").textContent).toBe("Loading…");
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    expect(await screen.findByRole("heading", { level: 2, name: "Ann column" })).not.toBeNull();
    expect(screen.queryByText("Loading…")).toBeNull();
  });

  it("shows the starting board to a user who has none, and saves nothing", async () => {
    const api = installFakeBoardApi(null);
    await renderBoard();

    for (const title of ["Todo", "In Progress", "Done"]) {
      expect(screen.getByRole("heading", { level: 2, name: title })).not.toBeNull();
    }
    expect(screen.getByText("Create layout")).not.toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect(api.puts()).toHaveLength(0);
  });

  it("shows the board saved on the server", async () => {
    installFakeBoardApi(annsBoard);
    await renderBoard();

    expect(screen.getByText("Ann task")).not.toBeNull();
    expect(screen.queryByText("Create layout")).toBeNull();
  });

  it("works when React runs the effects twice (StrictMode)", async () => {
    installFakeBoardApi(annsBoard);
    render(
      <StrictMode>
        <BoardPage user={ann} />
      </StrictMode>,
    );

    expect(await screen.findByText("Ann task")).not.toBeNull();
    expect(screen.queryByText("Loading…")).toBeNull();
  });

  it("lets the user add a task and saves it on the server, showing Saving… and then Saved", async () => {
    const api = installFakeBoardApi(annsBoard);
    await renderBoard();

    await addTask("Ann column", "New one");

    expect(screen.getByText("New one")).not.toBeNull();
    expect(screen.getByText("Saving…")).not.toBeNull();
    expect(await screen.findByText("Saved", {}, { timeout: 3000 })).not.toBeNull();
    expect(api.puts()).toHaveLength(1);
    expect(JSON.stringify(api.getBoard())).toContain("New one");
  });

  it("lets the user edit a task", async () => {
    installFakeBoardApi(annsBoard);
    await renderBoard();

    await userEvent.click(within(column("Ann column")).getByRole("button", { name: "Edit task" }));
    const input = screen.getByDisplayValue("Ann task");
    await userEvent.clear(input);
    await userEvent.type(input, "Renamed{Enter}");

    expect(screen.getByText("Renamed")).not.toBeNull();
    expect(screen.queryByText("Ann task")).toBeNull();
  });

  it("lets the user delete a task", async () => {
    installFakeBoardApi(annsBoard);
    await renderBoard();

    await userEvent.click(within(column("Ann column")).getByRole("button", { name: "Delete task" }));

    expect(screen.queryByText("Ann task")).toBeNull();
  });

  it("says the board could not be loaded, with a Try again button that loads it", async () => {
    const api = installFakeBoardApi(annsBoard);
    api.answerNext(500);
    render(<BoardPage user={ann} />);

    expect(await screen.findByText("The board could not be loaded.")).not.toBeNull();
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Ann task")).not.toBeNull();
    expect(screen.queryByText("The board could not be loaded.")).toBeNull();
  });

  it("shows Loading, then the user's own board, when the user changes", async () => {
    const api = installFakeBoardApi(annsBoard);
    const view = await renderBoard(ann);
    api.setBoard(bobsBoard);

    view.rerender(<BoardPage user={bob} />);

    expect(screen.queryByText("Ann task")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("Loading…");
    expect(await screen.findByText("Bob task")).not.toBeNull();
    expect(screen.queryByText("Ann task")).toBeNull();
  });

  it("saves a change that is still waiting when the user leaves the page", async () => {
    const api = installFakeBoardApi(annsBoard);
    const view = await renderBoard(ann);
    await addTask("Ann column", "Just before leaving");
    expect(api.puts()).toHaveLength(0);

    view.unmount();

    await waitFor(() => expect(api.puts()).toHaveLength(1));
    expect(JSON.stringify(api.getBoard())).toContain("Just before leaving");
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(api.puts()).toHaveLength(1);
  });

  it("never sends one user's waiting change when the page is given another user", async () => {
    const api = installFakeBoardApi(annsBoard);
    const view = await renderBoard(ann);
    await addTask("Ann column", "Ann's unsaved change");
    api.setBoard(bobsBoard);

    view.rerender(<BoardPage user={bob} />);
    await screen.findByText("Bob task");
    await new Promise((resolve) => setTimeout(resolve, 1200));

    expect(api.puts()).toHaveLength(0);
    expect(api.getBoard()).toEqual(bobsBoard);
  });

  it("says Could not save and keeps the board when saving fails", async () => {
    const api = installFakeBoardApi(annsBoard);
    await renderBoard();
    api.answerNext(500);

    await addTask("Ann column", "New one");

    expect(await screen.findByText("Could not save. Retrying…", {}, { timeout: 3000 })).not.toBeNull();
    expect(screen.getByText("New one")).not.toBeNull();
  });

  it("says the board could not be saved, and does not retry, when the server refuses it", async () => {
    const api = installFakeBoardApi(annsBoard);
    await renderBoard();
    api.answerNext(400);

    await addTask("Ann column", "New one");

    expect(await screen.findByText("This board could not be saved.", {}, { timeout: 3000 })).not.toBeNull();
    expect(api.puts()).toHaveLength(1);
  });

  it("takes over the board this browser kept before, once, and leaves it as it was", async () => {
    const api = installFakeBoardApi(null);
    const raw = JSON.stringify({ state: { columns: bobsBoard }, version: 0 });
    localStorage.setItem(boardStorageKey(ann.email), raw);

    await renderBoard(ann);

    expect(screen.getByText("Bob task")).not.toBeNull();
    expect(api.puts()).toHaveLength(1);
    expect(localStorage.getItem(boardStorageKey(ann.email))).toBe(raw);
  });

  it("does not write the board to localStorage any more", async () => {
    installFakeBoardApi(annsBoard);
    await renderBoard();

    await addTask("Ann column", "New one");

    expect(localStorage.getItem(boardStorageKey(ann.email))).toBeNull();
    expect(localStorage.getItem("kanban-board")).toBeNull();
  });
  describe("when the board was changed in another tab or device", () => {
    const theirs = [{ id: "x1", title: "Their column", tasks: [{ id: "xt1", title: "Their task" }] }];
    const MESSAGE = "This board was changed in another tab or device. Your latest changes are not saved.";

    // Another tab saved (the server's version went up), then this tab changes the board and tries to save.
    async function makeConflict() {
      const api = installFakeBoardApi(annsBoard);
      await renderBoard(ann);
      api.setBoard(theirs);
      await addTask("Ann column", "My change");
      await screen.findByRole("alert", {}, { timeout: 3000 });
      return api;
    }

    it("shows the message with the two buttons, announced, and no Saving or Saved line", async () => {
      await makeConflict();

      const alert = screen.getByRole("alert");
      expect(alert.textContent).toContain(MESSAGE);
      expect(within(alert).getByRole("button", { name: "Load the latest" })).not.toBeNull();
      expect(within(alert).getByRole("button", { name: "Keep my version" })).not.toBeNull();
      expect(screen.queryByText("Saved")).toBeNull();
      expect(screen.queryByText("Saving…")).toBeNull();
    });

    it("keeps this tab's change on the screen and stops saving", async () => {
      const api = await makeConflict();

      await new Promise((resolve) => setTimeout(resolve, 1200));

      expect(screen.getByText("My change")).not.toBeNull();
      expect(api.puts()).toHaveLength(1);
    });

    it("Load the latest shows the other tab's board, drops this tab's change and clears the message", async () => {
      await makeConflict();

      await userEvent.click(screen.getByRole("button", { name: "Load the latest" }));

      expect(await screen.findByText("Their task")).not.toBeNull();
      expect(screen.queryByText("My change")).toBeNull();
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("Keep my version saves this tab's board over the other one and shows Saved", async () => {
      const api = await makeConflict();

      await userEvent.click(screen.getByRole("button", { name: "Keep my version" }));

      expect(await screen.findByText("Saved", {}, { timeout: 3000 })).not.toBeNull();
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.getByText("My change")).not.toBeNull();
      expect(JSON.stringify(api.getBoard())).toContain("My change");
      expect(JSON.stringify(api.getBoard())).not.toContain("Their task");
    });

    it("shows the message again when the board changed once more before Keep my version", async () => {
      const api = await makeConflict();
      api.beforeNextPut(() => api.setBoard([{ id: "z1", title: "Newest", tasks: [] }]));

      await userEvent.click(screen.getByRole("button", { name: "Keep my version" }));

      expect((await screen.findByRole("alert", {}, { timeout: 3000 })).textContent).toContain(MESSAGE);
      expect(screen.getByText("My change")).not.toBeNull();
    });

    it("has no message when nothing is wrong", async () => {
      installFakeBoardApi(annsBoard);
      await renderBoard(ann);
      await addTask("Ann column", "Fine");
      await screen.findByText("Saved", {}, { timeout: 3000 });

      expect(screen.queryByRole("alert")).toBeNull();
    });
  });

  it("shows a newer board when the tab comes back into view and has nothing unsaved", async () => {
    const api = installFakeBoardApi(annsBoard);
    await renderBoard(ann);
    api.setBoard(bobsBoard); // another tab saved a different board

    await act(async () => {
      Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });

    expect(await screen.findByText("Bob task")).not.toBeNull();
    expect(screen.queryByText("Ann task")).toBeNull();
    expect(api.puts()).toHaveLength(0);
  });
});
