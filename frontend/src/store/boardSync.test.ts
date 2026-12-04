import { jest } from "@jest/globals";
import { installFakeBoardApi } from "../test/fakeBoardApi";
import { boardStorageKey } from "../utils/boardStorage";
import {
  confirmLeaveBoard,
  endSync,
  flushBoardSave,
  hasUnsavedChanges,
  hasUnsavedWork,
  loadBoard,
  resolveConflict,
  startSync,
  stopSync,
  useBoardSaveState,
} from "./boardSync";
import { clearDraft, reportDraft } from "./boardDrafts";
import { initialColumns, useBoardStore } from "./boardStore";

const EMAIL = "ann@example.com";
const saved = [
  { id: "c1", title: "Saved", tasks: [{ id: "t1", title: "From the server" }] },
];
const localBoard = [
  { id: "l1", title: "Local", tasks: [{ id: "lt1", title: "From this browser" }] },
];

const titles = () =>
  useBoardStore.getState().columns.flatMap((c) => c.tasks.map((t) => t.title));
const add = (title: string) => useBoardStore.getState().addTask(useBoardStore.getState().columns[0].id, title);
const status = () => useBoardSaveState.getState().state;
const later = (ms: number) => jest.advanceTimersByTimeAsync(ms);
const seedLocal = (columns: unknown) =>
  localStorage.setItem(boardStorageKey(EMAIL), JSON.stringify({ state: { columns }, version: 0 }));

describe("boardSync", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    localStorage.clear();
    stopSync();
    useBoardStore.setState({ columns: initialColumns });
  });
  afterEach(() => {
    stopSync();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe("loadBoard", () => {
    it("shows the board saved on the server", async () => {
      installFakeBoardApi(saved);

      expect(await loadBoard(EMAIL)).toBe("ready");

      expect(useBoardStore.getState().columns).toEqual(saved);
    });

    it("gives the starting board to a user without a board, and saves nothing", async () => {
      const api = installFakeBoardApi(null);

      expect(await loadBoard(EMAIL)).toBe("ready");
      startSync();
      await later(5000);

      expect(useBoardStore.getState().columns).toEqual(initialColumns);
      expect(api.puts()).toHaveLength(0);
    });

    it("does not treat the loaded board as a change to save", async () => {
      const api = installFakeBoardApi(saved);

      await loadBoard(EMAIL);
      startSync();
      await later(5000);

      expect(api.puts()).toHaveLength(0);
      expect(status()).toBe("idle");
    });

    it("answers failed and keeps the current board when the server fails", async () => {
      const api = installFakeBoardApi(saved);
      api.answerNext(500);

      expect(await loadBoard(EMAIL)).toBe("failed");

      expect(useBoardStore.getState().columns).toEqual(initialColumns);
    });

    it("answers signed-out when the session ended", async () => {
      const api = installFakeBoardApi(saved);
      api.answerNext(401);

      expect(await loadBoard(EMAIL)).toBe("signed-out");
    });

    it("ignores the answer of a load that was cancelled in the meantime", async () => {
      const api = installFakeBoardApi(saved);
      api.hold();
      const first = loadBoard(EMAIL);

      stopSync(); // the page went away, or another user's load started
      api.release();

      expect(await first).toBe("stale");
      expect(useBoardStore.getState().columns).toEqual(initialColumns);
    });
  });

  describe("importing the old local board", () => {
    it("uploads a valid local board once, uses it, and leaves the local data untouched", async () => {
      const api = installFakeBoardApi(null);
      seedLocal(localBoard);
      const before = localStorage.getItem(boardStorageKey(EMAIL));

      expect(await loadBoard(EMAIL)).toBe("ready");

      expect(useBoardStore.getState().columns).toEqual(localBoard);
      expect(api.puts()).toHaveLength(1);
      expect(api.getBoard()).toEqual(localBoard);
      expect(localStorage.getItem(boardStorageKey(EMAIL))).toBe(before);
    });

    it("does not import when the server already has a board", async () => {
      const api = installFakeBoardApi(saved);
      seedLocal(localBoard);

      await loadBoard(EMAIL);

      expect(useBoardStore.getState().columns).toEqual(saved);
      expect(api.puts()).toHaveLength(0);
    });

    it("uses the starting board when the server rejects the local board", async () => {
      const api = installFakeBoardApi(null);
      seedLocal(localBoard);
      api.answerNext(404, 400); // GET: no board; PUT: invalid

      expect(await loadBoard(EMAIL)).toBe("ready");

      expect(useBoardStore.getState().columns).toEqual(initialColumns);
    });

    it.each([
      ["missing", undefined],
      ["not json", "{nope"],
      ["not a board", JSON.stringify({ state: { columns: "x" } })],
      ["another shape", JSON.stringify([1, 2])],
    ])("uses the starting board when the local data is %s", async (_name, raw) => {
      const api = installFakeBoardApi(null);
      if (raw !== undefined) localStorage.setItem(boardStorageKey(EMAIL), raw);

      expect(await loadBoard(EMAIL)).toBe("ready");

      expect(useBoardStore.getState().columns).toEqual(initialColumns);
      expect(api.puts()).toHaveLength(0);
    });

    it("keeps the local board and keeps trying to save it when the server fails", async () => {
      const api = installFakeBoardApi(null);
      seedLocal(localBoard);
      api.answerNext(404, 500); // GET: no board; PUT: server error

      expect(await loadBoard(EMAIL)).toBe("ready");
      startSync();
      expect(useBoardStore.getState().columns).toEqual(localBoard);
      await later(5000);

      expect(api.getBoard()).toEqual(localBoard);
    });
  });

  describe("saving", () => {
    it("sends one request, with the latest board, after several quick changes", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();

      add("one");
      await later(300);
      add("two");
      await later(300);
      add("three");
      expect(api.puts()).toHaveLength(0);
      await later(800);

      expect(api.puts()).toHaveLength(1);
      expect(titles()).toEqual(["From the server", "one", "two", "three"]);
      expect(api.getBoard()).toEqual(useBoardStore.getState().columns);
    });

    it("waits 800 ms after the last change", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();

      add("one");
      await later(799);
      expect(api.puts()).toHaveLength(0);
      await later(1);

      expect(api.puts()).toHaveLength(1);
    });

    it("goes from saving to saved", async () => {
      installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();

      add("one");
      expect(status()).toBe("saving");
      await later(800);

      expect(status()).toBe("saved");
    });

    it("does not save again when nothing changed after a save", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      add("one");
      await later(800);

      await later(10_000);

      expect(api.puts()).toHaveLength(1);
    });

    it("saves a change made while a save is running, afterwards", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      add("one");
      api.hold();
      await later(800);
      add("two");
      api.release();
      await later(800);
      await later(800);

      expect(api.puts().length).toBeGreaterThanOrEqual(2);
      expect(api.getBoard()).toEqual(useBoardStore.getState().columns);
      expect(status()).toBe("saved");
    });

    it("retries after a server error with growing delays, then succeeds", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      api.answerNext(500, "network");
      add("one");

      await later(800); // first try fails
      expect(api.puts()).toHaveLength(1);
      expect(status()).toBe("failed");
      await later(1999);
      expect(api.puts()).toHaveLength(1);
      await later(1); // retry after 2 s: fails
      expect(api.puts()).toHaveLength(2);
      await later(3999);
      expect(api.puts()).toHaveLength(2);
      await later(1); // retry after 4 s: succeeds
      expect(api.puts()).toHaveLength(3);

      expect(status()).toBe("saved");
      expect(api.getBoard()).toEqual(useBoardStore.getState().columns);
    });

    it("sends the latest board when it retries", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      api.answerNext(500);
      add("one");
      await later(800);

      add("two");
      await later(800);

      expect(titles()).toContain("two");
      expect(api.getBoard()).toEqual(useBoardStore.getState().columns);
    });

    it("does not retry a board the server rejected", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      api.answerNext(400);
      add("one");

      await later(800);
      await later(60_000);

      expect(api.puts()).toHaveLength(1);
      expect(status()).toBe("rejected");
    });

    it("does not retry when the session ended", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      api.answerNext(401);
      add("one");

      await later(800);
      await later(60_000);

      expect(api.puts()).toHaveLength(1);
      expect(status()).toBe("idle");
    });
  });

  describe("flushBoardSave", () => {
    it("saves a pending change at once and waits for the answer", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      add("one");
      expect(api.puts()).toHaveLength(0);

      await flushBoardSave();

      expect(api.puts()).toHaveLength(1);
      expect(api.getBoard()).toEqual(useBoardStore.getState().columns);
    });

    it("does nothing when there is nothing to save", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();

      await flushBoardSave();

      expect(api.puts()).toHaveLength(0);
    });

    it("leaves no second save behind", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      add("one");
      await flushBoardSave();

      await later(10_000);

      expect(api.puts()).toHaveLength(1);
    });
  });

  describe("stopSync", () => {
    it("cancels a pending save: nothing is sent afterwards", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      add("one");

      stopSync();
      await later(60_000);

      expect(api.puts()).toHaveLength(0);
    });

    it("cancels a retry", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      api.answerNext(500);
      add("one");
      await later(800);
      expect(api.puts()).toHaveLength(1);

      stopSync();
      await later(60_000);

      expect(api.puts()).toHaveLength(1);
    });

    it("stops listening: a change after it is not saved", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      stopSync();

      add("one");
      await later(60_000);

      expect(api.puts()).toHaveLength(0);
    });

    it("never saves one user's pending change into the next user's account", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard("ann@example.com");
      startSync();
      add("ann's change");

      stopSync(); // ann leaves
      api.setBoard([{ id: "b1", title: "Bob", tasks: [] }]);
      await loadBoard("bob@example.com");
      startSync();
      await later(60_000);

      expect(api.puts()).toHaveLength(0);
      expect(api.getBoard()).toEqual([{ id: "b1", title: "Bob", tasks: [] }]);
    });
  });

  describe("endSync", () => {
    it("saves a waiting change, then stops", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      add("one");

      await endSync();

      expect(api.puts()).toHaveLength(1);
      expect(api.getBoard()).toEqual(useBoardStore.getState().columns);
      add("after");
      await later(60_000);
      expect(api.puts()).toHaveLength(1);
      expect(status()).toBe("idle");
    });

    it("does nothing when nothing is waiting", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();

      await endSync();

      expect(api.puts()).toHaveLength(0);
    });

    it("leaves a newer sync alone when one started while it was saving", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      add("one");
      api.hold();
      const ending = endSync();

      // The page was opened again before the save was answered.
      stopSync();
      api.release();
      await loadBoard(EMAIL);
      startSync();
      await ending;
      add("two");
      await later(800);

      expect(api.puts().length).toBeGreaterThanOrEqual(2); // the new sync still saves
      expect(JSON.stringify(api.getBoard())).toContain("two");
    });
  });

  describe("hasUnsavedChanges", () => {
    it("is false after a load, true after a change, and false once it is saved", async () => {
      installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      expect(hasUnsavedChanges()).toBe(false);

      add("one");
      expect(hasUnsavedChanges()).toBe(true);
      await later(800);

      expect(hasUnsavedChanges()).toBe(false);
    });

    it("is false when no board has been loaded", () => {
      expect(hasUnsavedChanges()).toBe(false);
    });
  });

  describe("confirmLeaveBoard", () => {
    const QUESTION = "Your latest changes could not be saved. Leave anyway?";
    let confirmSpy: ReturnType<typeof jest.spyOn>;
    beforeEach(() => {
      confirmSpy = jest.spyOn(window, "confirm").mockReturnValue(true);
    });

    it("says yes without asking when nothing is unsaved", async () => {
      installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();

      expect(await confirmLeaveBoard("Leave")).toBe(true);
      expect(confirmSpy).not.toHaveBeenCalled();
    });

    it("saves a waiting change first and does not ask when that works", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      add("one");

      expect(await confirmLeaveBoard("Leave")).toBe(true);

      expect(api.puts()).toHaveLength(1);
      expect(confirmSpy).not.toHaveBeenCalled();
    });

    it.each([
      ["the server fails", 500],
      ["the server refuses the board", 400],
      ["the session has ended", 401],
    ])("asks when the change still cannot be saved because %s", async (_why, status) => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      add("one");
      api.answerNext(status);

      await confirmLeaveBoard("Leave");

      expect(confirmSpy).toHaveBeenCalledTimes(1);
      expect(confirmSpy).toHaveBeenCalledWith(QUESTION);
    });

    it("returns the answer: leave, or stay", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      add("one");
      api.answerNext(500);
      confirmSpy.mockReturnValue(false);
      expect(await confirmLeaveBoard("Leave")).toBe(false);

      api.answerNext(500);
      confirmSpy.mockReturnValue(true);
      expect(await confirmLeaveBoard("Leave")).toBe(true);
    });

    it("leaves the board and the retry as they were when the user stays", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      add("one");
      api.answerNext(500);
      confirmSpy.mockReturnValue(false);
      await confirmLeaveBoard("Leave");

      await later(2000);

      // Staying leaves the retry running, and it saves the change.
      expect(api.getBoard()).toEqual(useBoardStore.getState().columns);
      expect(hasUnsavedChanges()).toBe(false);
    });
  });

  describe("confirmLeaveBoard and text typed in a New task field", () => {
    const DRAFT = "You have text in a new task that has not been added.";
    const UNSAVED = "Your latest changes could not be saved.";
    let confirmSpy: ReturnType<typeof jest.spyOn>;
    beforeEach(() => {
      confirmSpy = jest.spyOn(window, "confirm").mockReturnValue(false);
    });
    afterEach(() => {
      clearDraft("c1");
    });

    it("asks about the text when everything else is saved, and does not try to save", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      reportDraft("c1", "Not added yet");

      expect(await confirmLeaveBoard("Leave")).toBe(false);

      expect(confirmSpy).toHaveBeenCalledWith(`${DRAFT} Leave anyway?`);
      expect(api.puts()).toHaveLength(0);
    });

    it("uses the action in the question", async () => {
      installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      reportDraft("c1", "Not added yet");

      await confirmLeaveBoard("Sign out");

      expect(confirmSpy).toHaveBeenCalledWith(`${DRAFT} Sign out anyway?`);
    });

    it("says both in one question when saving has failed too", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      add("one");
      api.answerNext(500);
      reportDraft("c1", "Not added yet");

      await confirmLeaveBoard("Leave");

      expect(confirmSpy).toHaveBeenCalledTimes(1);
      expect(confirmSpy).toHaveBeenCalledWith(`${UNSAVED} ${DRAFT} Leave anyway?`);
    });

    it("saves what is waiting and asks only about the text when that works", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      add("one");
      reportDraft("c1", "Not added yet");

      await confirmLeaveBoard("Leave");

      expect(api.puts()).toHaveLength(1);
      expect(confirmSpy).toHaveBeenCalledWith(`${DRAFT} Leave anyway?`);
    });

    it("does not ask once the text is gone", async () => {
      installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      reportDraft("c1", "Not added yet");
      reportDraft("c1", "");

      expect(await confirmLeaveBoard("Leave")).toBe(true);
      expect(confirmSpy).not.toHaveBeenCalled();
    });

    it("counts as unsaved work, but not as an unsaved board change", async () => {
      installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      expect(hasUnsavedWork()).toBe(false);

      reportDraft("c1", "Not added yet");

      expect(hasUnsavedWork()).toBe(true);
      expect(hasUnsavedChanges()).toBe(false);
    });
  });

  describe("closing the tab (beforeunload)", () => {
    const closeTab = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };

    it("does not ask when nothing is unsaved", async () => {
      installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();

      expect(closeTab()).toBe(false);
    });

    it("does not ask while a change only waits to be sent", async () => {
      installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      add("one");

      expect(closeTab()).toBe(false);
    });

    it("does not ask while a change is being sent", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      api.hold();
      add("one");
      await later(800);

      expect(closeTab()).toBe(false);
      api.release();
    });

    it("asks when saving has failed", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      api.answerNext(500);
      add("one");
      await later(800);
      expect(status()).toBe("failed");

      expect(closeTab()).toBe(true);
    });

    it("asks when the server refused the board", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      api.answerNext(400);
      add("one");
      await later(800);
      expect(status()).toBe("rejected");

      expect(closeTab()).toBe(true);
    });

    it("stops asking once the failed change has been saved", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      api.answerNext(500);
      add("one");
      await later(800);
      await later(2000); // the retry works

      expect(status()).toBe("saved");
      expect(closeTab()).toBe(false);
    });

    it("asks while text typed in a New task field has not been added, even when everything is saved", async () => {
      installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      reportDraft("c1", "Not added yet");

      expect(closeTab()).toBe(true);

      clearDraft("c1");
      expect(closeTab()).toBe(false);
    });

    it("does not ask after the sync has stopped", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      api.answerNext(500);
      add("one");
      await later(800);

      stopSync();

      expect(closeTab()).toBe(false);
    });
  });

  describe("two tabs", () => {
    const theirs = [{ id: "x1", title: "Theirs", tasks: [{ id: "xt1", title: "From the other tab" }] }];
    const third = [{ id: "y1", title: "Third", tasks: [] }];
    const setVisibility = (state: "visible" | "hidden") =>
      Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
    const becomeVisible = () => {
      setVisibility("visible");
      document.dispatchEvent(new Event("visibilitychange"));
    };
    afterEach(() => setVisibility("visible"));

    describe("the version a save starts from", () => {
      it("is the version that was loaded", async () => {
        const api = installFakeBoardApi(saved);
        await loadBoard(EMAIL);
        startSync();

        add("one");
        await later(800);

        expect(api.puts()[0].body).toMatchObject({ baseVersion: 1 });
      });

      it("is the version the last save returned, so a tab never conflicts with itself", async () => {
        const api = installFakeBoardApi(saved);
        await loadBoard(EMAIL);
        startSync();

        add("one");
        await later(800);
        add("two");
        await later(800);
        add("three");
        await later(800);

        expect(api.puts().map((c) => (c.body as { baseVersion: number }).baseVersion)).toEqual([1, 2, 3]);
        expect(status()).toBe("saved");
        expect(api.getVersion()).toBe(4);
      });

      it("is 0 for the first save of a user with no board, then the version that came back", async () => {
        const api = installFakeBoardApi(null);
        await loadBoard(EMAIL);
        startSync();

        add("one");
        await later(800);
        add("two");
        await later(800);

        expect(api.puts().map((c) => (c.body as { baseVersion: number }).baseVersion)).toEqual([0, 1]);
        expect(status()).toBe("saved");
      });

      it("is 0 for the import of the old local board", async () => {
        const api = installFakeBoardApi(null);
        seedLocal(localBoard);

        await loadBoard(EMAIL);

        expect(api.puts()[0].body).toMatchObject({ baseVersion: 0 });
      });

      it("uses the server's board, and does not overwrite it, when the board was created while importing", async () => {
        const api = installFakeBoardApi(null);
        seedLocal(localBoard);
        api.beforeNextPut(() => api.setBoard(theirs)); // another tab created the board meanwhile

        expect(await loadBoard(EMAIL)).toBe("ready");
        startSync();

        expect(useBoardStore.getState().columns).toEqual(theirs);
        expect(api.getBoard()).toEqual(theirs);
        expect(hasUnsavedChanges()).toBe(false);
        expect(status()).toBe("idle");
        add("next");
        await later(800);
        expect(api.puts()[1].body).toMatchObject({ baseVersion: 1 });
      });
    });

    describe("when the board was changed elsewhere", () => {
      async function conflict() {
        const api = installFakeBoardApi(saved);
        await loadBoard(EMAIL);
        startSync();
        api.setBoard(theirs); // the other tab saved: version 2
        add("mine");
        await later(800);
        return api;
      }

      it("goes to the conflict state and stops saving and retrying", async () => {
        const api = await conflict();

        expect(status()).toBe("conflict");
        await later(60_000);
        add("more");
        await later(60_000);

        expect(api.puts()).toHaveLength(1);
        expect(api.getBoard()).toEqual(theirs);
        expect(hasUnsavedChanges()).toBe(true);
      });

      it("does not re-send the board when a save is forced (flush)", async () => {
        const api = await conflict();

        await flushBoardSave();

        expect(api.puts()).toHaveLength(1);
        expect(status()).toBe("conflict");
      });

      it("Load the latest: shows the server's board, drops the local changes and saves from the new version", async () => {
        const api = await conflict();

        await resolveConflict("load");

        expect(useBoardStore.getState().columns).toEqual(theirs);
        expect(status()).toBe("idle");
        expect(hasUnsavedChanges()).toBe(false);
        add("after");
        await later(800);
        expect(api.puts()[1].body).toMatchObject({ baseVersion: 2 });
        expect(status()).toBe("saved");
      });

      it("Keep my version: saves the local board over the server's, from the server's version", async () => {
        const api = await conflict();
        const mine = useBoardStore.getState().columns;

        await resolveConflict("keep");

        expect(api.puts()).toHaveLength(2);
        expect(api.puts()[1].body).toMatchObject({ baseVersion: 2 });
        expect(api.getBoard()).toEqual(mine);
        expect(api.getVersion()).toBe(3);
        expect(status()).toBe("saved");
        expect(hasUnsavedChanges()).toBe(false);
      });

      it("Keep my version can conflict again when the board changed once more", async () => {
        const api = await conflict();
        api.beforeNextPut(() => api.setBoard(third));

        await resolveConflict("keep");

        expect(status()).toBe("conflict");
        expect(api.getBoard()).toEqual(third);
        await resolveConflict("load");
        expect(useBoardStore.getState().columns).toEqual(third);
        expect(status()).toBe("idle");
      });

      it("turns a missing server board into the starting board when loading the latest", async () => {
        const api = await conflict();
        api.setBoard(null);
        api.beforeNextPut(() => undefined);
        await resolveConflict("keep"); // base 2 but there is no board: conflict with no board

        expect(status()).toBe("conflict");
        await resolveConflict("load");

        expect(useBoardStore.getState().columns).toEqual(initialColumns);
        expect(status()).toBe("idle");
      });

      it("does nothing when there is no conflict to resolve", async () => {
        const api = installFakeBoardApi(saved);
        await loadBoard(EMAIL);
        startSync();

        await resolveConflict("load");
        await resolveConflict("keep");

        expect(api.puts()).toHaveLength(0);
        expect(useBoardStore.getState().columns).toEqual(saved);
      });

      it("makes leaving ask, with its own reason, and does not re-send the board", async () => {
        const api = await conflict();
        const confirmSpy = jest.spyOn(window, "confirm").mockReturnValue(false);

        expect(await confirmLeaveBoard("Leave")).toBe(false);

        expect(confirmSpy).toHaveBeenCalledWith(
          "This board was changed somewhere else and your latest changes are not saved. Leave anyway?",
        );
        expect(api.puts()).toHaveLength(1);
      });

      it("makes closing the tab ask", async () => {
        await conflict();
        const event = new Event("beforeunload", { cancelable: true });

        window.dispatchEvent(event);

        expect(event.defaultPrevented).toBe(true);
      });

      it("stops asking once the user has chosen to load the latest", async () => {
        await conflict();
        await resolveConflict("load");
        const event = new Event("beforeunload", { cancelable: true });

        window.dispatchEvent(event);

        expect(event.defaultPrevented).toBe(false);
      });

      it("forgets the conflict when the sync stops", async () => {
        const api = await conflict();

        stopSync();
        await loadBoard(EMAIL);
        startSync();

        expect(status()).toBe("idle");
        add("fresh");
        await later(800);
        expect(api.puts().length).toBeGreaterThanOrEqual(2);
      });
    });

    describe("when the tab becomes visible", () => {
      it("shows a newer board when nothing is unsaved", async () => {
        const api = installFakeBoardApi(saved);
        await loadBoard(EMAIL);
        startSync();
        api.setBoard(theirs);

        becomeVisible();
        await later(0);

        expect(useBoardStore.getState().columns).toEqual(theirs);
        expect(api.puts()).toHaveLength(0);
        expect(hasUnsavedChanges()).toBe(false);
        add("mine");
        await later(800);
        expect(api.puts()[0].body).toMatchObject({ baseVersion: 2 });
        expect(status()).toBe("saved");
      });

      it("leaves the board alone when the version is the same", async () => {
        const api = installFakeBoardApi(saved);
        await loadBoard(EMAIL);
        startSync();
        const before = useBoardStore.getState().columns;

        becomeVisible();
        await later(0);

        expect(api.gets()).toHaveLength(2);
        expect(useBoardStore.getState().columns).toBe(before);
      });

      it("does not fetch while a change waits to be saved, and keeps it", async () => {
        const api = installFakeBoardApi(saved);
        await loadBoard(EMAIL);
        startSync();
        add("mine");
        api.setBoard(theirs);

        becomeVisible();
        await later(0);

        expect(api.gets()).toHaveLength(1);
        expect(titles()).toContain("mine");
      });

      it("does not fetch while a save is being sent", async () => {
        const api = installFakeBoardApi(saved);
        await loadBoard(EMAIL);
        startSync();
        add("mine");
        api.hold();
        await later(800);

        becomeVisible();
        await later(0);

        expect(api.gets()).toHaveLength(1);
        api.release();
      });

      it("does not fetch after a save has failed", async () => {
        const api = installFakeBoardApi(saved);
        await loadBoard(EMAIL);
        startSync();
        api.answerNext(500);
        add("mine");
        await later(800);
        expect(status()).toBe("failed");

        becomeVisible();
        await later(0);

        expect(api.gets()).toHaveLength(1);
        expect(titles()).toContain("mine");
      });

      it("does not fetch while a conflict waits for the user", async () => {
        const api = installFakeBoardApi(saved);
        await loadBoard(EMAIL);
        startSync();
        api.setBoard(theirs);
        add("mine");
        await later(800);
        expect(status()).toBe("conflict");

        becomeVisible();
        await later(0);

        expect(api.gets()).toHaveLength(1);
        expect(titles()).toContain("mine");
      });

      it("drops the answer when the user changed something while it was on its way", async () => {
        const api = installFakeBoardApi(saved);
        await loadBoard(EMAIL);
        startSync();
        api.setBoard(theirs);
        api.hold();

        becomeVisible();
        await later(0);
        add("mine");
        api.release();
        await later(0);

        expect(titles()).toContain("mine");
        expect(titles()).not.toContain("From the other tab");
      });

      it("ignores a fetch that fails", async () => {
        const api = installFakeBoardApi(saved);
        await loadBoard(EMAIL);
        startSync();
        const before = useBoardStore.getState().columns;
        api.answerNext(500);

        becomeVisible();
        await later(0);

        expect(useBoardStore.getState().columns).toBe(before);
        expect(status()).toBe("idle");
      });

      it("does nothing once the sync has stopped", async () => {
        const api = installFakeBoardApi(saved);
        await loadBoard(EMAIL);
        startSync();
        stopSync();
        api.setBoard(theirs);

        becomeVisible();
        await later(0);

        expect(api.gets()).toHaveLength(1);
        expect(useBoardStore.getState().columns).toEqual(saved);
      });

      it("does not fetch when the tab is hidden", async () => {
        const api = installFakeBoardApi(saved);
        await loadBoard(EMAIL);
        startSync();

        setVisibility("hidden");
        document.dispatchEvent(new Event("visibilitychange"));
        await later(0);

        expect(api.gets()).toHaveLength(1);
      });
    });
  });

  describe("when the tab is hidden", () => {
    const hide = () => {
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    };
    afterEach(() => {
      Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    });

    it("saves a pending change at once, asking the browser to finish the request", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      add("one");

      hide();
      await later(0);

      expect(api.puts()).toHaveLength(1);
      expect(api.puts()[0].keepalive).toBe(true);
    });

    it("does nothing once the sync is stopped", async () => {
      const api = installFakeBoardApi(saved);
      await loadBoard(EMAIL);
      startSync();
      add("one");
      stopSync();

      hide();
      await later(0);

      expect(api.puts()).toHaveLength(0);
    });
  });
});
