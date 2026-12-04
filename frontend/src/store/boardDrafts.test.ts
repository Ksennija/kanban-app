import { beforeEach, describe, expect, it } from "@jest/globals";
import { clearDraft, hasDraftText, reportDraft } from "./boardDrafts";

describe("boardDrafts", () => {
  beforeEach(() => {
    clearDraft("c1");
    clearDraft("c2");
  });

  it("has no draft to begin with", () => {
    expect(hasDraftText()).toBe(false);
  });

  it("has a draft once a column reports text", () => {
    reportDraft("c1", "Write tests");

    expect(hasDraftText()).toBe(true);
  });

  it("does not count text that is only spaces", () => {
    reportDraft("c1", "   ");

    expect(hasDraftText()).toBe(false);
  });

  it("has no draft again when the text is emptied", () => {
    reportDraft("c1", "Write tests");

    reportDraft("c1", "");

    expect(hasDraftText()).toBe(false);
  });

  it("has no draft after the column clears it", () => {
    reportDraft("c1", "Write tests");

    clearDraft("c1");

    expect(hasDraftText()).toBe(false);
  });

  it("keeps a draft while any column still has text", () => {
    reportDraft("c1", "One");
    reportDraft("c2", "Two");

    clearDraft("c1");
    expect(hasDraftText()).toBe(true);

    clearDraft("c2");
    expect(hasDraftText()).toBe(false);
  });

  it("clearing a column that never had text does nothing", () => {
    expect(() => clearDraft("unknown")).not.toThrow();
    expect(hasDraftText()).toBe(false);
  });
});
