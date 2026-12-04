import { StrictMode } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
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
});
