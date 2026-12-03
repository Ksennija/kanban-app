const PREFIX = 'kanban-board:';

/**
 * The localStorage key of one user's board: `kanban-board:<email>`, trimmed and lower-cased so the
 * same person always gets the same key. The old fixed key `kanban-board` has no colon, so it is
 * never produced here. An empty email throws: a signed-in user always has one, and an empty key
 * would put everyone on the same board.
 */
export const boardStorageKey = (email: string): string => {
  const normalised = email.trim().toLowerCase();
  if (normalised === '') {
    throw new Error('boardStorageKey needs an email');
  }
  return PREFIX + normalised;
};
