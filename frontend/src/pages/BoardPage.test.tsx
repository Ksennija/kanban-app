import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BoardPage from "./BoardPage";

describe("BoardPage", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("has the one h1, Board", () => {
    render(<BoardPage />);

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(
      screen.getByRole("heading", { level: 1, name: "Board" }),
    ).not.toBeNull();
  });

  it("shows the three columns with their starting tasks", () => {
    render(<BoardPage />);

    for (const title of ["Todo", "In Progress", "Done"]) {
      expect(
        screen.getByRole("heading", { level: 2, name: title }),
      ).not.toBeNull();
    }
    expect(screen.getByText("Create layout")).not.toBeNull();
    expect(screen.getByText("Build board state")).not.toBeNull();
    expect(screen.getByText("Create React app")).not.toBeNull();
  });

  it("lets the user add a task to a column", async () => {
    render(<BoardPage />);

    const todo = screen
      .getByRole("heading", { level: 2, name: "Todo" })
      .closest("div") as HTMLElement;
    await userEvent.type(
      within(todo).getByPlaceholderText("New task..."),
      "Write tests{Enter}",
    );

    expect(screen.getByText("Write tests")).not.toBeNull();
  });
});
