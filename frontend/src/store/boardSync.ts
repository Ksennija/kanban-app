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
  | 'rejected'; // the server refused this board; not trying again

export const useBoardSaveState = create<{ state: SaveState }>(() => ({ state: 'idle' }));
const setStatus = (state: SaveState) => useBoardSaveState.setState({ state });

export type LoadOutcome = 'ready' | 'failed' | 'signed-out' | 'stale';

const SAVE_DELAY_MS = 800;
const RETRY_DELAYS_MS = [2000, 4000, 8000, 16000, 30000];

// The columns as last loaded from or saved to the server. A board is unsaved when the store holds
// another array: every real change in the store creates a new one, and loading sets this one.
let baseline: ColumnType[] | null = null;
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

function applyBoard(columns: ColumnType[]) {
  baseline = columns;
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
    applyBoard(loaded.columns);
    return 'ready';
  }

  // The server has no board for this user yet. Take over the one this browser kept, once.
  const local = readLocalBoard(email);
  if (local === null) {
    applyBoard(initialColumns);
    return 'ready';
  }
  const uploaded = await saveBoard(local);
  if (mine !== generation) return 'stale';
  if (uploaded.kind === 'signed-out') return 'signed-out';
  if (uploaded.kind === 'rejected') {
    applyBoard(initialColumns);
    return 'ready';
  }
  if (uploaded.kind === 'saved') {
    applyBoard(local);
    return 'ready';
  }
  // The server failed: show the local board and leave it unsaved, so the normal retry sends it.
  baseline = initialColumns;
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
  if (!isUnsaved()) return;
  const mine = generation;
  const columns = useBoardStore.getState().columns;
  setStatus('saving');
  inFlight = (async () => {
    const result = await saveBoard(columns, { keepalive });
    if (mine !== generation) return;
    if (result.kind === 'saved') {
      baseline = columns;
      retryCount = 0;
      // A change made while this was being sent has its own save waiting.
      if (!isUnsaved()) setStatus('saved');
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
  if (document.visibilityState !== 'hidden' || !isUnsaved()) return;
  clearTimers();
  void save(true);
};

// What the browser's own "Leave site?" message is for: closing or reloading the tab while the board
// has changes that could not be saved, or text typed in a New task field has not been added. While a change only waits or is being sent there is nothing
// to warn about: saveWhenHidden sends it as the tab goes away.
function warnBeforeClosing(event: BeforeUnloadEvent) {
  const state = useBoardSaveState.getState().state;
  if ((isUnsaved() && (state === 'failed' || state === 'rejected')) || hasDraftText()) {
    event.preventDefault();
    event.returnValue = '';
  }
}

export function startSync() {
  stopListening();
  unsubscribe = useBoardStore.subscribe((state) => {
    if (baseline !== null && state.columns !== baseline) scheduleSave();
  });
  document.addEventListener('visibilitychange', saveWhenHidden);
  window.addEventListener('beforeunload', warnBeforeClosing);
  if (isUnsaved()) scheduleSave();
}

function stopListening() {
  unsubscribe?.();
  unsubscribe = null;
  document.removeEventListener('visibilitychange', saveWhenHidden);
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
  if (isUnsaved()) reasons.push(UNSAVED_REASON);
  if (hasDraftText()) reasons.push(DRAFT_REASON);
  if (reasons.length === 0) return true;
  return window.confirm(`${reasons.join(' ')} ${action} anyway?`);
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
  retryCount = 0;
  inFlight = null;
  setStatus('idle');
}
