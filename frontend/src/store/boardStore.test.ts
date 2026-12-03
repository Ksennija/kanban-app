import { beforeEach, describe, expect, it } from '@jest/globals';
import { boardStorageKey } from '../utils/boardStorage';
import {
  initialColumns,
  switchBoardUser,
  useBoardStore,
} from './boardStore';

const ANN = 'ann@example.com';
const BOB = 'bob@example.com';

const titles = () =>
  useBoardStore.getState().columns.flatMap((c) => c.tasks.map((t) => t.title));
const saved = (email: string) => localStorage.getItem(boardStorageKey(email));

describe('switchBoardUser', () => {
  beforeEach(async () => {
    localStorage.clear();
    await switchBoardUser('reset@example.com');
    localStorage.clear();
  });

  it('shows the starting board to a user with nothing saved', async () => {
    await switchBoardUser(ANN);

    expect(useBoardStore.getState().columns).toEqual(initialColumns);
  });

  it('keeps one user\'s tasks away from another user', async () => {
    await switchBoardUser(ANN);
    useBoardStore.getState().addTask('1', 'Ann task');

    await switchBoardUser(BOB);

    expect(titles()).not.toContain('Ann task');
    expect(useBoardStore.getState().columns).toEqual(initialColumns);
  });

  it('brings a user\'s own board back when they return', async () => {
    await switchBoardUser(ANN);
    useBoardStore.getState().addTask('1', 'Ann task');
    await switchBoardUser(BOB);

    await switchBoardUser(ANN);

    expect(titles()).toContain('Ann task');
  });

  it('does not change a user\'s saved data when switching away', async () => {
    await switchBoardUser(ANN);
    useBoardStore.getState().addTask('1', 'Ann task');
    const before = saved(ANN);

    await switchBoardUser(BOB);

    expect(saved(ANN)).toBe(before);
  });

  it('does not overwrite the saved board of the user it switches to', async () => {
    const bobsBoard = [{ id: 'x', title: 'Bob column', tasks: [] }];
    localStorage.setItem(
      boardStorageKey(BOB),
      JSON.stringify({ state: { columns: bobsBoard }, version: 0 })
    );
    await switchBoardUser(ANN);

    await switchBoardUser(BOB);

    expect(useBoardStore.getState().columns).toEqual(bobsBoard);
  });

  it('falls back to the starting board when the saved data is corrupt', async () => {
    localStorage.setItem(boardStorageKey(BOB), '{not json');
    await switchBoardUser(ANN);
    useBoardStore.getState().addTask('1', 'Ann task');

    await switchBoardUser(BOB);

    expect(useBoardStore.getState().columns).toEqual(initialColumns);
  });

  it('falls back to the starting board when the saved data has the wrong shape', async () => {
    localStorage.setItem(
      boardStorageKey(BOB),
      JSON.stringify({ state: { columns: 'x' }, version: 0 })
    );
    await switchBoardUser(ANN);
    useBoardStore.getState().addTask('1', 'Ann task');

    await switchBoardUser(BOB);

    expect(useBoardStore.getState().columns).toEqual(initialColumns);
  });

  it('gives the same board for the same email in another case or with spaces', async () => {
    await switchBoardUser(ANN);
    useBoardStore.getState().addTask('1', 'Ann task');
    await switchBoardUser(BOB);

    await switchBoardUser('  Ann@Example.COM ');

    expect(titles()).toContain('Ann task');
  });

  it('saves a change under the signed-in user\'s key', async () => {
    await switchBoardUser(ANN);

    useBoardStore.getState().addTask('1', 'Ann task');

    expect(saved(ANN)).toContain('Ann task');
    expect(saved(BOB)).toBeNull();
  });

  it('leaves data under the old fixed key alone', async () => {
    localStorage.setItem('kanban-board', 'old data');

    await switchBoardUser(ANN);
    useBoardStore.getState().addTask('1', 'Ann task');

    expect(localStorage.getItem('kanban-board')).toBe('old data');
    expect(titles()).not.toContain('old data');
  });

  it('rejects an empty email and keeps the current board', async () => {
    await switchBoardUser(ANN);
    useBoardStore.getState().addTask('1', 'Ann task');

    await expect(switchBoardUser('  ')).rejects.toThrow();

    expect(titles()).toContain('Ann task');
  });
});
