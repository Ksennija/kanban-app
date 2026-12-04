import { useEffect, useRef, useState } from "react";
import type { CurrentUser } from "../api/session";
import { Board } from "../components/Board/Board";
import Loading from "../components/Loading/Loading";
import Message from "../components/Message/Message";
import PageHeader from "../components/PageHeader/PageHeader";
import {
  endSync,
  loadBoard,
  resolveConflict,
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
  conflict: "", // shown as its own notice, see ConflictNotice
};

// The board was changed in another tab or on another device since this tab loaded it, so saving
// would overwrite that change. Nothing is saved until the user chooses.
function ConflictNotice() {
  return (
    <div role="alert" className={styles.conflict}>
      <p className={styles.conflictText}>
        This board was changed in another tab or device. Your latest changes are not saved.
      </p>
      <div className={styles.conflictActions}>
        <button type="button" className={styles.retry} onClick={() => void resolveConflict("load")}>
          Load the latest
        </button>
        <button type="button" className={styles.secondary} onClick={() => void resolveConflict("keep")}>
          Keep my version
        </button>
      </div>
    </div>
  );
}

function SaveStatus() {
  const state = useBoardSaveState((s) => s.state);
  if (state === "conflict") return <ConflictNotice />;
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

  // True once the page is being taken off the screen, as opposed to being given another user or
  // trying again. Declared before the effect below, so on removal it is set first.
  const leaving = useRef(false);
  useEffect(() => {
    leaving.current = false;
    return () => {
      leaving.current = true;
    };
  }, []);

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
      // Leaving the page (the logo leads to the landing page) keeps a change that is still waiting.
      // A different user or a new attempt only stops, so one user's change is never sent as another's.
      if (leaving.current) void endSync();
      else stopSync();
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
