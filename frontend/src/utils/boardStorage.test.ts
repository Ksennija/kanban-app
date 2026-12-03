import { describe, expect, it } from '@jest/globals';
import { boardStorageKey } from './boardStorage';

describe('boardStorageKey', () => {
  it('puts the email after the kanban-board prefix', () => {
    expect(boardStorageKey('ann@example.com')).toBe(
      'kanban-board:ann@example.com'
    );
  });

  it('lower-cases the email, so Ann@Example.com and ann@example.com share a board', () => {
    expect(boardStorageKey('Ann@Example.COM')).toBe(
      boardStorageKey('ann@example.com')
    );
  });

  it('ignores spaces around the email', () => {
    expect(boardStorageKey('  ann@example.com \n')).toBe(
      'kanban-board:ann@example.com'
    );
  });

  it('gives different users different keys', () => {
    expect(boardStorageKey('ann@example.com')).not.toBe(
      boardStorageKey('bob@example.com')
    );
  });

  it('never equals the old fixed key, so the old board is left alone', () => {
    expect(boardStorageKey('ann@example.com')).not.toBe('kanban-board');
  });

  it('throws for an empty email instead of sharing one board between users', () => {
    expect(() => boardStorageKey('')).toThrow();
    expect(() => boardStorageKey('   ')).toThrow();
  });
});
