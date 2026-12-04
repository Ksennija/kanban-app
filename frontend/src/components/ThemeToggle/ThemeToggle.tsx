import { useEffect, useRef, useState } from "react";
import {
  THEME_STORAGE_KEY,
  otherTheme,
  resolveTheme,
  type Theme,
} from "../../utils/theme";
import styles from "./ThemeToggle.module.scss";

// The page's theme is the data-theme attribute on <html>: the script in index.html sets it before
// the app loads, and this button changes it.
const currentTheme = (): Theme =>
  document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";

function savedChoice(): string | null {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null; // blocked: the choice is simply not remembered
  }
}

function show(theme: Theme) {
  document.documentElement.setAttribute("data-theme", theme);
}

// A button that switches between the light and the dark theme and remembers the choice. Until the
// user has chosen, the theme follows the device's setting, also when that changes while the page
// is open.
export default function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(currentTheme);
  const chosen = useRef(false);

  useEffect(() => {
    const query = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!query) return;
    const onChange = (event: { matches: boolean }) => {
      if (chosen.current || savedChoice() !== null) return;
      const next = resolveTheme(null, event.matches);
      show(next);
      setTheme(next);
    };
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  function toggle() {
    const next = otherTheme(theme);
    chosen.current = true;
    show(next);
    setTheme(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // blocked or full: the theme still changed for this visit
    }
  }

  return (
    <button
      type="button"
      className={styles.toggle}
      aria-label="Dark mode"
      aria-pressed={theme === "dark"}
      onClick={toggle}
    >
      <span aria-hidden="true">{theme === "dark" ? "☀" : "☾"}</span>
      <span className={styles.label}>Dark mode</span>
    </button>
  );
}
