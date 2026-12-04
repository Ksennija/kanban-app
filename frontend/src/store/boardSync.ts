import { create } from 'zustand';
import { getBoard, saveBoard } from '../api/board';
import type { ColumnType } from '../types/kanban';
import { boardStorageKey } from '../utils/boardStorage';
import { hasDraftText } from './boardDrafts';
import { initialColumns, useBoardStore } from './boardStore';

// Loads the signed-in user's board from the server and saves every change back, a moment after the
// last one. The page calls loadBoard, then startSync, and stopSync when it goes away.
//
// A save is sent with the session cookie, not with a name, so a save must never fire once another
// user could be signed in. stopSync cancels every timer and every answer still on its way.

export type SaveState =
  | 'idle' // nothing to save
  | 'saving' // a change waits to be sent, or is being sent
  | 'saved'
  | 'failed' // the last save failed; trying again
  | 'rejected' // the server refused this board; not trying again
  | 'conflict'; // the board was changed somewhere else; waiting for the user to choose

export const useBoardSaveState = create<{ state: SaveState }>(() => ({ state: 'idle' }));
const setStatus = (state: SaveState) => useBoardSaveState.setState({ state });

export type LoadOutcome = 'ready' | 'failed' | 'signed-out' | 'stale';

const SAVE_DELAY_MS = 800;
const RETRY_DELAYS_MS = [2000, 4000, 8000, 16000, 30000];

// The columns as last loaded from or saved to the server. A board is unsaved when the store holds
// another array: every real change in the store creates a new one, and loading sets this one.
let baseline: ColumnType[] | null = null;
// The version of the board on the server that `baseline` is. A save says it started from this
// version, and the server refuses it when the board has changed since (0: there is no board yet).
let version = 0;
// Set when a save was refused because the board was changed somewhere else: what the server has now.
// While it is set nothing is saved; the user chooses with resolveConflict.
let conflict: { columns: ColumnType[] | null; version: number } | null = null;
// Raised by stopSync and by every load. An answer that arrives for an older number is ignored.
let generation = 0;
let unsubscribe: (() => void) | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryCount = 0;
let inFlight: Promise<void> | null = null;

const isUnsaved = () => baseline !== null && useBoardStore.getState().columns !== baseline;

function clearTimers() {
  if (saveTimer !== null) clearTimeout(saveTimer);
  if (retryTimer !== null) clearTimeout(retryTimer);
  saveTimer = null;
  retryTimer = null;
}

function applyBoard(columns: ColumnType[], serverVersion: number) {
  baseline = columns;
  version = serverVersion;
  useBoardStore.setState({ columns });
}

// The board this browser kept for the user before boards moved to the server. It is only read.
function readLocalBoard(email: string): ColumnType[] | null {
  try {
    const raw = localStorage.getItem(boardStorageKey(email));
    if (raw === null) return null;
    const columns = JSON.parse(raw)?.state?.columns;
    return Array.isArray(columns) ? (columns as ColumnType[]) : null;
  } catch {
    return null;
  }
}

export async function loadBoard(email: string): Promise<LoadOutcome> {
  const mine = ++generation;
  const loaded = await getBoard();
  if (mine !== generation) return 'stale';
  if (loaded.kind === 'signed-out') return 'signed-out';
  if (loaded.kind === 'failed') return 'failed';
  if (loaded.kind === 'board') {
    applyBoard(loaded.columns, loaded.version);
    return 'ready';
  }

  // The server has no board for this user yet. Take over the one this browser kept, once.
  const local = readLocalBoard(email);
  if (local === null) {
    applyBoard(initialColumns, 0);
    return 'ready';
  }
  const uploaded = await saveBoard(local, 0);
  if (mine !== generation) return 'stale';
  if (uploaded.kind === 'signed-out') return 'signed-out';
  if (uploaded.kind === 'rejected') {
    applyBoard(initialColumns, 0);
    return 'ready';
  }
  if (uploaded.kind === 'conflict') {
    // Another tab created the board while this one was importing. Use theirs; do not overwrite it.
    applyBoard(uploaded.columns ?? initialColumns, uploaded.version);
    return 'ready';
  }
  if (uploaded.kind === 'saved') {
    applyBoard(local, uploaded.version);
    return 'ready';
  }
  // The server failed: show the local board and leave it unsaved, so the normal retry sends it.
  baseline = initialColumns;
  version = 0;
  useBoardStore.setState({ columns: local });
  return 'ready';
}

function scheduleSave() {
  clearTimers();
  setStatus('saving');
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void save();
  }, SAVE_DELAY_MS);
}

async function save(keepalive = false): Promise<void> {
  if (inFlight) await inFlight;
  // Nothing to send, or the board was changed elsewhere and the user has not chosen yet.
  if (!isUnsaved() || conflict !== null) return;
  const mine = generation;
  const columns = useBoardStore.getState().columns;
  setStatus('saving');
  inFlight = (async () => {
    const result = await saveBoard(columns, version, { keepalive });
    if (mine !== generation) return;
    if (result.kind === 'saved') {
      baseline = columns;
      version = result.version;
      retryCount = 0;
      // A change made while this was being sent has its own save waiting.
      if (!isUnsaved()) setStatus('saved');
    } else if (result.kind === 'conflict') {
      conflict = { columns: result.columns, version: result.version };
      clearTimers();
      retryCount = 0;
      setStatus('conflict');
    } else if (result.kind === 'rejected') {
      setStatus('rejected');
    } else if (result.kind === 'signed-out') {
      setStatus('idle');
    } else {
      setStatus('failed');
      if (retryTimer === null && saveTimer === null) {
        const delay = RETRY_DELAYS_MS[Math.min(retryCount, RETRY_DELAYS_MS.length - 1)];
        retryCount += 1;
        retryTimer = setTimeout(() => {
          retryTimer = null;
          void save();
        }, delay);
      }
    }
  })();
  try {
    await inFlight;
  } finally {
    inFlight = null;
  }
}

const saveWhenHidden = () => {
  if (!isUnsaved()) return;
  clearTimers();
  void save(true);
};

// A tab that comes back into view may be behind: another tab or device could have saved since. Fetch
// the board and show it if it is newer, but only when this tab has nothing of its own that is unsaved
// (a change waiting, being sent, failed, refused or in conflict). If the user changes something while
// the answer is on its way, the answer is dropped: the change is theirs now, and a conflict, if there
// is one, is found when it is saved. A failed fetch is ignored.
async function refreshWhenVisible(): Promise<void> {
  if (baseline === null || isUnsaved() || inFlight !== null || conflict !== null) return;
  const mine = generation;
  const before = useBoardStore.getState().columns;
  const loaded = await getBoard();
  if (mine !== generation || loaded.kind !== 'board') return;
  if (useBoardStore.getState().columns !== before || isUnsaved() || inFlight !== null || conflict !== null) return;
  if (loaded.version <= version) return;
  applyBoard(loaded.columns, loaded.version);
}

function onVisibilityChange() {
  if (document.visibilityState === 'hidden') saveWhenHidden();
  else void refreshWhenVisible();
}

// What the browser's own "Leave site?" message is for: closing or reloading the tab while the board
// has changes that could not be saved (the server fails, refuses the board, or it was changed
// elsewhere), or text typed in a New task field has not been added. While a change only waits or is
// being sent there is nothing to warn about: saveWhenHidden sends it as the tab goes away.
function warnBeforeClosing(event: BeforeUnloadEvent) {
  const state = useBoardSaveState.getState().state;
  const stuck = state === 'failed' || state === 'rejected' || state === 'conflict';
  if ((isUnsaved() && stuck) || hasDraftText()) {
    event.preventDefault();
    event.returnValue = '';
  }
}

export function startSync() {
  stopListening();
  unsubscribe = useBoardStore.subscribe((state) => {
    if (baseline !== null && state.columns !== baseline && conflict === null) scheduleSave();
  });
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('beforeunload', warnBeforeClosing);
  if (isUnsaved() && conflict === null) scheduleSave();
}

function stopListening() {
  unsubscribe?.();
  unsubscribe = null;
  document.removeEventListener('visibilitychange', onVisibilityChange);
  window.removeEventListener('beforeunload', warnBeforeClosing);
}

// True while a change waits to be sent, is being sent, or could not be saved.
export function hasUnsavedChanges(): boolean {
  return isUnsaved();
}

// True when leaving would lose something: a change that is not saved yet, or text typed in a New
// task field and not added. The links check this before they step in.
export function hasUnsavedWork(): boolean {
  return isUnsaved() || hasDraftText();
}

const UNSAVED_REASON = 'Your latest changes could not be saved.';
const CONFLICT_REASON = 'This board was changed somewhere else and your latest changes are not saved.';
const DRAFT_REASON = 'You have text in a new task that has not been added.';

// For leaving the board (a link, signing out). Tries to save what is waiting first. If it is saved
// there is nothing to ask about, so the user is not bothered in the normal case. If something would
// still be lost (the change cannot be saved because the server fails, refuses the board or the
// session ended, or text typed in a New task field was not added) the user is asked once, with the
// reasons in the question, and the answer says whether to leave. A browser that blocks the
// question answers "stay". `action` is "Leave" or "Sign out".
export async function confirmLeaveBoard(action: 'Leave' | 'Sign out'): Promise<boolean> {
  if (!hasUnsavedWork()) return true;
  if (isUnsaved()) await flushBoardSave();
  const reasons: string[] = [];
  if (isUnsaved()) reasons.push(conflict !== null ? CONFLICT_REASON : UNSAVED_REASON);
  if (hasDraftText()) reasons.push(DRAFT_REASON);
  if (reasons.length === 0) return true;
  return window.confirm(`${reasons.join(' ')} ${action} anyway?`);
}

// The user's choice after a conflict (the board was changed in another tab or on another device).
// "load" shows the server's board and drops this tab's unsaved changes. "keep" saves this tab's board
// over the server's: it starts from the server's version, so it works unless the board changed yet
// again, which is a new conflict. Does nothing when there is no conflict.
export async function resolveConflict(choice: 'load' | 'keep'): Promise<void> {
  const pending = conflict;
  if (pending === null) return;
  conflict = null;
  if (choice === 'load') {
    applyBoard(pending.columns ?? initialColumns, pending.version);
    setStatus('idle');
    return;
  }
  version = pending.version;
  clearTimers();
  await save();
}

// Saves a waiting change now and resolves when the server has answered. Called before signing out,
// because signing out ends the session the save needs.
export async function flushBoardSave(): Promise<void> {
  clearTimers();
  await save();
}

// Leaves the board page: saves a change that is still waiting, then stops. The page opened again
// before the save was answered has started a newer sync, which is left alone. Only for the same
// user's page going away: a save goes out with the current session, so it must never be used when
// another user could be signed in (then use stopSync).
export async function endSync(): Promise<void> {
  const mine = generation;
  await flushBoardSave();
  if (mine === generation) stopSync();
}

export function stopSync() {
  generation += 1;
  stopListening();
  clearTimers();
  baseline = null;
  version = 0;
  conflict = null;
  retryCount = 0;
  inFlight = null;
  setStatus('idle');
}
