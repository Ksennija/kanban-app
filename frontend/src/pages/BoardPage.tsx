import { useEffect, useState } from "react";
import type { CurrentUser } from "../api/session";
import { Board } from "../components/Board/Board";
import Loading from "../components/Loading/Loading";
import Message from "../components/Message/Message";
import PageHeader from "../components/PageHeader/PageHeader";
import { switchBoardUser } from "../store/boardStore";

type BoardPageProps = {
  user: CurrentUser; // whose board to show
};

// The page behind the sign in: the kanban board of the signed-in user. The board is shown only
// after the store has switched to that user's saved board, so one user never sees another's.
export default function BoardPage({ user }: BoardPageProps) {
  // The email the store was switched to. Comparing it with the current user means a different
  // user shows "Loading…" again instead of the previous user's board.
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [failedFor, setFailedFor] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    switchBoardUser(user.email).then(
      () => {
        if (!cancelled) setLoadedFor(user.email);
      },
      () => {
        if (!cancelled) setFailedFor(user.email);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [user.email]);

  let content;
  if (failedFor === user.email) {
    content = <Message>The board could not be loaded.</Message>;
  } else if (loadedFor === user.email) {
    content = <Board />;
  } else {
    content = <Loading />;
  }

  return (
    <div>
      <PageHeader
        title="Board"
        subtitle="Drag cards and columns to organise your work."
      />
      {content}
    </div>
  );
}
