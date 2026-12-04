import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// The inline script in index.html sets the theme before the app loads, so the page never flashes the
// wrong one. It cannot import anything, so this test reads it from the file and runs it against
// stand-ins for the browser.
const page = readFileSync(join(process.cwd(), "index.html"), "utf8");
const inline = [...page.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);

type Setup = {
  saved?: string | null;
  device?: "dark" | "light" | "none";
  storageThrows?: boolean;
  matchMediaThrows?: boolean;
};

function run({ saved = null, device = "light", storageThrows = false, matchMediaThrows = false }: Setup) {
  const attributes: Record<string, string> = {};
  const document = {
    documentElement: { setAttribute: (name: string, value: string) => (attributes[name] = value) },
  };
  const localStorage = {
    getItem: (key: string) => {
      if (storageThrows) throw new Error("blocked");
      return key === "kanban-theme" ? saved : null;
    },
  };
  const window: Record<string, unknown> = {};
  if (device !== "none") {
    window.matchMedia = (query: string) => {
      if (matchMediaThrows) throw new Error("broken");
      return { matches: query === "(prefers-color-scheme: dark)" && device === "dark" };
    };
  }
  new Function("document", "localStorage", "window", inline[0])(document, localStorage, window);
  return attributes["data-theme"];
}

describe("the theme script in index.html", () => {
  it("is there, once, and runs before the app (it is not a module)", () => {
    expect(inline).toHaveLength(1);
    expect(page.indexOf(inline[0])).toBeLessThan(page.indexOf('src="/src/main.tsx"'));
    expect(page).not.toMatch(/<script type="module">/);
  });

  it("uses a saved dark choice on a light device", () => {
    expect(run({ saved: "dark", device: "light" })).toBe("dark");
  });

  it("uses a saved light choice on a dark device", () => {
    expect(run({ saved: "light", device: "dark" })).toBe("light");
  });

  it("follows a dark device when nothing is saved", () => {
    expect(run({ device: "dark" })).toBe("dark");
  });

  it("follows a light device when nothing is saved", () => {
    expect(run({ device: "light" })).toBe("light");
  });

  it.each(["", "Dark", "blue", "system"])("ignores the saved value %p and follows the device", (saved) => {
    expect(run({ saved, device: "dark" })).toBe("dark");
    expect(run({ saved, device: "light" })).toBe("light");
  });

  it("still follows the device when localStorage is blocked", () => {
    expect(run({ storageThrows: true, device: "dark" })).toBe("dark");
    expect(run({ storageThrows: true, device: "light" })).toBe("light");
  });

  it("is light in a browser without matchMedia", () => {
    expect(run({ device: "none" })).toBe("light");
  });

  it("is light when matchMedia fails, and still uses a saved choice", () => {
    expect(run({ matchMediaThrows: true })).toBe("light");
    expect(run({ matchMediaThrows: true, saved: "dark" })).toBe("dark");
  });
});
