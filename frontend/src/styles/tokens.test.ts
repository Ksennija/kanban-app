import { describe, expect, it } from "@jest/globals";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// Reads the colours straight from _tokens.scss and checks them, so a later change to a colour
// cannot quietly make text unreadable in either theme.
const source = readFileSync(join(process.cwd(), "src/styles/_tokens.scss"), "utf8");

function block(start: string): string {
  const from = source.indexOf(start);
  if (from === -1) return "";
  const open = source.indexOf("{", from);
  const close = source.indexOf("\n}", open);
  return source.slice(open + 1, close);
}

function colours(text: string): Record<string, string> {
  return Object.fromEntries(
    [...text.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6,8})/g)].map((m) => [m[1], m[2]])
  );
}

const lightBlock = block(":root {");
const darkBlock = block(':root[data-theme="dark"]');
const light = colours(lightBlock);
const dark = { ...light, ...colours(darkBlock) };

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// [text or icon colour, what it sits on]: every pair the app uses, at least 4.5:1.
const PAIRS: Array<[string, string]> = [
  ["--ink", "--bg"], ["--ink", "--surface"], ["--ink", "--column-bg"], ["--ink", "--soft"],
  ["--muted-strong", "--bg"], ["--muted-strong", "--surface"], ["--muted-strong", "--column-bg"], ["--muted-strong", "--soft"],
  ["--brand", "--bg"], ["--brand", "--surface"], ["--brand", "--soft"],
  ["--on-accent", "--brand"], ["--on-accent", "--brand-hover"], ["--on-accent", "--brand-mid"],
  ["--on-brand", "--brand"], ["--on-brand", "--brand-mid"], // the banner's second line, over both ends of its gradient
  ["--red-text", "--red-soft"], ["--red-text", "--surface"],
  ["--positive", "--surface"],
];

const THEMES: Array<[string, Record<string, string>]> = [
  ["light", light],
  ["dark", dark],
];

describe.each(THEMES)("the %s theme", (_name, theme) => {
  it.each(PAIRS)("%s on %s is at least 4.5:1", (text, background) => {
    expect(theme[text]).toBeDefined();
    expect(theme[background]).toBeDefined();
    expect(contrast(theme[text], theme[background])).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps a card visibly lighter than its column", () => {
    expect(luminance(theme["--surface"])).toBeGreaterThan(luminance(theme["--column-bg"]));
    expect(contrast(theme["--surface"], theme["--column-bg"])).toBeGreaterThanOrEqual(1.08);
  });
});

describe("the dark theme", () => {
  it("exists, and sets the colour scheme so native controls follow", () => {
    expect(darkBlock).not.toBe("");
    expect(darkBlock).toMatch(/color-scheme:\s*dark/);
  });

  it("sets every colour token that the light theme sets", () => {
    const missing = Object.keys(light).filter((name) => !(name in colours(darkBlock)));
    expect(missing).toEqual([]);
  });

  it("sets the four shadows", () => {
    for (const name of ["--shadow-card", "--shadow-task", "--shadow-popover", "--shadow-button"]) {
      expect(darkBlock).toContain(`${name}:`);
    }
  });

  it("layers the page, the column and the card from darkest to lightest", () => {
    expect(luminance(dark["--bg"])).toBeLessThan(luminance(dark["--column-bg"]));
    expect(luminance(dark["--column-bg"])).toBeLessThan(luminance(dark["--surface"]));
  });

  it("is dark: the page is darker than the text on it", () => {
    expect(luminance(dark["--bg"])).toBeLessThan(0.05);
    expect(luminance(dark["--ink"])).toBeGreaterThan(0.5);
  });
});

describe("--on-accent", () => {
  it("is defined for both themes", () => {
    expect(lightBlock).toMatch(/--on-accent:/);
    expect(darkBlock).toMatch(/--on-accent:/);
  });

  it("is what text on a brand background uses: no `color: var(--surface)` is left in the styles", () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const path = join(dir, entry);
        if (statSync(path).isDirectory()) walk(path);
        else if (path.endsWith(".scss")) files.push(path);
      }
    };
    walk(join(process.cwd(), "src"));
    const offenders = files.flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .map((line, i) => ({ file: file.replace(process.cwd() + "/", ""), line: i + 1, text: line.trim() }))
        .filter((l) => /^color:\s*var\(--surface\)/.test(l.text))
    );
    expect(offenders).toEqual([]);
  });
});
