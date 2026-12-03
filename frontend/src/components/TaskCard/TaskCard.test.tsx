import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { initialColumns, useBoardStore } from "../../store/boardStore";
import { TaskCard } from "./TaskCard";

const columns = [
  { id: "c1", title: "Todo", tasks: [{ id: "t1", title: "Write tests" }] },
];

function renderCard() {
  useBoardStore.setState({ columns });
  return render(<TaskCard taskId="t1" columnId="c1" index={0} />);
}

const storedTitle = () => useBoardStore.getState().columns[0].tasks[0].title;
const editor = () => screen.queryByDisplayValue(/.+/);

async function startEditing() {
  await userEvent.click(screen.getByRole("button", { name: "Edit task" }));
  return screen.getByDisplayValue("Write tests");
}

describe("TaskCard editing", () => {
  afterEach(() => {
    useBoardStore.setState({ columns: initialColumns });
  });

  it("saves with the Save button and goes back to showing the title", async () => {
    renderCard();
    const input = await startEditing();
    await userEvent.clear(input);
    await userEvent.type(input, "Write more tests");

    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(storedTitle()).toBe("Write more tests");
    expect(screen.getByText("Write more tests")).not.toBeNull();
    expect(editor()).toBeNull();
  });

  it("does not open the editor again after pressing Save", async () => {
    renderCard();
    await startEditing();

    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(editor()).toBeNull();
    expect(screen.getByRole("button", { name: "Edit task" })).not.toBeNull();
  });

  it("drops the change with the Cancel button, even though the field loses focus", async () => {
    renderCard();
    const input = await startEditing();
    await userEvent.clear(input);
    await userEvent.type(input, "Never saved");

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(storedTitle()).toBe("Write tests");
    expect(screen.getByText("Write tests")).not.toBeNull();
    expect(editor()).toBeNull();
  });

  it("saves with Enter", async () => {
    renderCard();
    const input = await startEditing();
    await userEvent.clear(input);
    await userEvent.type(input, "Via Enter{Enter}");

    expect(storedTitle()).toBe("Via Enter");
    expect(editor()).toBeNull();
  });

  it("drops the change with Escape", async () => {
    renderCard();
    const input = await startEditing();
    await userEvent.clear(input);
    await userEvent.type(input, "Never saved{Escape}");

    expect(storedTitle()).toBe("Write tests");
    expect(editor()).toBeNull();
  });

  it("saves when the field loses focus", async () => {
    renderCard();
    const input = await startEditing();
    await userEvent.clear(input);
    await userEvent.type(input, "On blur");

    await userEvent.tab();

    expect(storedTitle()).toBe("On blur");
    expect(editor()).toBeNull();
  });

  it("keeps the old title when the new one is empty", async () => {
    renderCard();
    const input = await startEditing();
    await userEvent.clear(input);

    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(storedTitle()).toBe("Write tests");
    expect(editor()).toBeNull();
  });
});
