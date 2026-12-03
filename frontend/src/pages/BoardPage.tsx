import { Board } from "../components/Board/Board";
import PageHeader from "../components/PageHeader/PageHeader";

// The page behind the sign in: the kanban board.
export default function BoardPage() {
  return (
    <div>
      <PageHeader
        title="Board"
        subtitle="Drag cards and columns to organise your work."
      />
      <Board />
    </div>
  );
}
