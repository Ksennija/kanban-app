import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { boardStorageKey } from "../utils/boardStorage";
import BoardPage from "./BoardPage";

const ann = { email: "ann@example.com" };
const bob = { email: "bob@example.com" };

async function renderBoard(user = ann) {
  const view = render(<BoardPage user={user} />);
  await screen.findByRole("heading", { level: 2, name: "Todo" });
  return view;
}

const column = (name: string) =>
  screen.getByRole("heading", { level: 2, name }).closest("div") as HTMLElement;

async function addTask(columnName: string, title: string) {
  await userEvent.type(
    within(column(columnName)).getByPlaceholderText("New task..."),
    `${title}{Enter}`,
  );
}

describe("BoardPage", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("has the one h1, Board", async () => {
    await renderBoard();

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(
      screen.getByRole("heading", { level: 1, name: "Board" }),
    ).not.toBeNull();
  });

  it("does not show the board before it has switched to the user's board", async () => {
    render(<BoardPage user={ann} />);

    expect(screen.getByRole("status").textContent).toBe("Loading…");
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    expect(
      await screen.findByRole("heading", { level: 2, name: "Todo" }),
    ).not.toBeNull();
    expect(screen.queryByText("Loading…")).toBeNull();
  });

  it("shows the three columns with their starting tasks", async () => {
    await renderBoard();

    for (const title of ["Todo", "In Progress", "Done"]) {
      expect(
        screen.getByRole("heading", { level: 2, name: title }),
      ).not.toBeNull();
    }
    expect(screen.getByText("Create layout")).not.toBeNull();
    expect(screen.getByText("Build board state")).not.toBeNull();
    expect(screen.getByText("Create React app")).not.toBeNull();
  });

  it("lets the user add a task, and saves it under the user's own key", async () => {
    await renderBoard();

    await addTask("Todo", "Write tests");

    expect(screen.getByText("Write tests")).not.toBeNull();
    expect(localStorage.getItem(boardStorageKey(ann.email))).toContain(
      "Write tests",
    );
    expect(localStorage.getItem("kanban-board")).toBeNull();
  });

  it("lets the user edit a task", async () => {
    await renderBoard();

    await userEvent.click(
      within(column("Todo")).getAllByRole("button", { name: "Edit task" })[0],
    );
    const input = screen.getByDisplayValue("Create layout");
    await userEvent.clear(input);
    await userEvent.type(input, "Create the layout{Enter}");

    expect(screen.getByText("Create the layout")).not.toBeNull();
    expect(screen.queryByText("Create layout")).toBeNull();
  });

  it("lets the user delete a task", async () => {
    await renderBoard();

    await userEvent.click(
      within(column("Todo")).getAllByRole("button", { name: "Delete task" })[0],
    );

    expect(screen.queryByText("Create layout")).toBeNull();
    expect(screen.getByText("Setup drag and drop")).not.toBeNull();
  });

  it("gives each user their own board in the same browser", async () => {
    const view = await renderBoard(ann);
    await addTask("Todo", "Ann task");

    view.rerender(<BoardPage user={bob} />);
    await screen.findByText("Create layout");
    expect(screen.queryByText("Ann task")).toBeNull();

    view.rerender(<BoardPage user={ann} />);
    expect(await screen.findByText("Ann task")).not.toBeNull();
  });

  it("keeps a user's board after the page is opened again", async () => {
    const first = await renderBoard(ann);
    await addTask("Todo", "Ann task");
    first.unmount();

    await renderBoard(ann);

    expect(screen.getByText("Ann task")).not.toBeNull();
  });

  it("leaves data under the old fixed key alone and does not show it", async () => {
    localStorage.setItem("kanban-board", "old data");

    await renderBoard();
    await addTask("Todo", "Ann task");

    expect(localStorage.getItem("kanban-board")).toBe("old data");
  });

  it("says the board could not be loaded, and shows no board, when the user has no email", async () => {
    render(<BoardPage user={{ email: "  " }} />);

    expect(
      await screen.findByText("The board could not be loaded."),
    ).not.toBeNull();
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
  });
});
