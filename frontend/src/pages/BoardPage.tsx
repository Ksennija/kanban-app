import { useEffect, useState } from "react";
import type { CurrentUser } from "../api/session";
import { Board } from "../components/Board/Board";
import Loading from "../components/Loading/Loading";
import Message from "../components/Message/Message";
import PageHeader from "../components/PageHeader/PageHeader";
import {
  loadBoard,
  startSync,
  stopSync,
  useBoardSaveState,
  type SaveState,
} from "../store/boardSync";
import styles from "./BoardPage.module.scss";

type BoardPageProps = {
  user: CurrentUser; // whose board to show
};

// What the line above the board says about saving. Nothing while there is nothing to say.
const SAVE_STATUS: Record<SaveState, string> = {
  idle: "",
  saving: "Saving…",
  saved: "Saved",
  failed: "Could not save. Retrying…",
  rejected: "This board could not be saved.",
};

function SaveStatus() {
  const state = useBoardSaveState((s) => s.state);
  const problem = state === "failed" || state === "rejected";
  // The live region stays on the page, so a screen reader announces each change of its text.
  return (
    <p
      className={problem ? `${styles.status} ${styles.problem}` : styles.status}
      aria-live="polite"
    >
      {SAVE_STATUS[state]}
    </p>
  );
}

// The page behind the sign in: the kanban board of the signed-in user, kept on the server. The
// board is shown only after it has been loaded, so one user never sees another's. Changes are saved
// by boardSync while this page is on screen; leaving the page stops it.
export default function BoardPage({ user }: BoardPageProps) {
  // Which user the answer is for, so a different user shows "Loading…" again instead of the
  // previous user's board.
  const [loaded, setLoaded] = useState<{ email: string; failed: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    stopSync();
    loadBoard(user.email).then((outcome) => {
      if (cancelled || outcome === "stale") return;
      if (outcome === "ready") {
        startSync();
        setLoaded({ email: user.email, failed: false });
      } else if (outcome === "failed") {
        setLoaded({ email: user.email, failed: true });
      }
      // signed-out: the app takes the user to the sign in page; until then it keeps saying Loading.
    });
    return () => {
      cancelled = true;
      stopSync();
    };
  }, [user.email, attempt]);

  function tryAgain() {
    setLoaded(null);
    setAttempt((n) => n + 1);
  }

  const current = loaded?.email === user.email ? loaded : null;
  let content;
  if (current === null) {
    content = <Loading />;
  } else if (current.failed) {
    content = (
      <div className={styles.error}>
        <Message>The board could not be loaded.</Message>
        <button type="button" className={styles.retry} onClick={tryAgain}>
          Try again
        </button>
      </div>
    );
  } else {
    content = (
      <>
        <SaveStatus />
        <Board />
      </>
    );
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
