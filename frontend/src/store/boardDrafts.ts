// Which columns have text typed into their "New task…" field that has not been added yet. That text
// lives only in the field, so leaving the page throws it away; the code that guards leaving (see
// confirmLeaveBoard in boardSync) asks this. Plain module state, no UI: each Column reports its own.

const columnsWithText = new Set<string>();

// Called as the text of a column's field changes. Text that is only spaces is not a draft.
export function reportDraft(columnId: string, text: string): void {
  if (text.trim() === '') columnsWithText.delete(columnId);
  else columnsWithText.add(columnId);
}

// Called when the task is added and when the column goes away.
export function clearDraft(columnId: string): void {
  columnsWithText.delete(columnId);
}

export function hasDraftText(): boolean {
  return columnsWithText.size > 0;
}
