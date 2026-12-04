import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { clearDraft, hasDraftText } from "../../store/boardDrafts";
import { initialColumns, useBoardStore } from "../../store/boardStore";
import { Column } from "./Column";

const columns = [{ id: "c1", title: "Todo", tasks: [] }];

function renderColumn() {
  useBoardStore.setState({ columns });
  return render(<Column columnId="c1" index={0} />);
}

const field = () => screen.getByPlaceholderText("New task...");

describe("Column: the New task field", () => {
  afterEach(() => {
    clearDraft("c1");
    useBoardStore.setState({ columns: initialColumns });
  });

  it("reports text typed in the field as a draft", async () => {
    renderColumn();
    expect(hasDraftText()).toBe(false);

    await userEvent.type(field(), "Write tests");

    expect(hasDraftText()).toBe(true);
  });

  it("does not report text that is only spaces", async () => {
    renderColumn();

    await userEvent.type(field(), "   ");

    expect(hasDraftText()).toBe(false);
  });

  it("stops reporting when the text is deleted", async () => {
    renderColumn();
    await userEvent.type(field(), "ab");

    await userEvent.clear(field());

    expect(hasDraftText()).toBe(false);
  });

  it("stops reporting when the task is added with Enter", async () => {
    renderColumn();

    await userEvent.type(field(), "Write tests{Enter}");

    expect(screen.getByText("Write tests")).not.toBeNull();
    expect(hasDraftText()).toBe(false);
  });

  it("stops reporting when the task is added with the + button", async () => {
    renderColumn();
    await userEvent.type(field(), "Write tests");

    await userEvent.click(screen.getByRole("button", { name: "+" }));

    expect(screen.getByText("Write tests")).not.toBeNull();
    expect(hasDraftText()).toBe(false);
  });

  it("stops reporting when the column goes away", async () => {
    const { unmount } = renderColumn();
    await userEvent.type(field(), "Write tests");
    expect(hasDraftText()).toBe(true);

    unmount();

    expect(hasDraftText()).toBe(false);
  });
});
