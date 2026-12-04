import { jest } from "@jest/globals";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ThemeToggle from "./ThemeToggle";

const html = document.documentElement;
const button = () => screen.getByRole("button", { name: "Dark mode" });

// A stand-in for window.matchMedia whose answer the test can change.
function mockMatchMedia(startsDark: boolean) {
  let dark = startsDark;
  const listeners = new Set<(event: { matches: boolean }) => void>();
  const removeEventListener = jest.fn((_type: string, listener: (e: { matches: boolean }) => void) => {
    listeners.delete(listener);
  });
  window.matchMedia = jest.fn((query: string) => ({
    media: query,
    get matches() {
      return dark;
    },
    addEventListener: (_type: string, listener: (e: { matches: boolean }) => void) => {
      listeners.add(listener);
    },
    removeEventListener,
  })) as unknown as typeof window.matchMedia;
  return {
    removeEventListener,
    listenerCount: () => listeners.size,
    deviceNowPrefers(isDark: boolean) {
      dark = isDark;
      listeners.forEach((listener) => listener({ matches: isDark }));
    },
  };
}

describe("ThemeToggle", () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    localStorage.clear();
    html.setAttribute("data-theme", "light");
  });
  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    html.removeAttribute("data-theme");
    jest.restoreAllMocks();
  });

  it("is a button named Dark mode that is not pressed in the light theme", () => {
    render(<ThemeToggle />);

    expect(button().getAttribute("aria-pressed")).toBe("false");
  });

  it("is pressed when the page is already dark", () => {
    html.setAttribute("data-theme", "dark");
    render(<ThemeToggle />);

    expect(button().getAttribute("aria-pressed")).toBe("true");
  });

  it("switches to dark and back, and saves each choice", async () => {
    render(<ThemeToggle />);

    await userEvent.click(button());
    expect(html.getAttribute("data-theme")).toBe("dark");
    expect(button().getAttribute("aria-pressed")).toBe("true");
    expect(localStorage.getItem("kanban-theme")).toBe("dark");

    await userEvent.click(button());
    expect(html.getAttribute("data-theme")).toBe("light");
    expect(button().getAttribute("aria-pressed")).toBe("false");
    expect(localStorage.getItem("kanban-theme")).toBe("light");
  });

  it("shows the right theme again when it is mounted again", async () => {
    const first = render(<ThemeToggle />);
    await userEvent.click(button());
    first.unmount();

    render(<ThemeToggle />);

    expect(button().getAttribute("aria-pressed")).toBe("true");
  });

  it("can be used with the keyboard: Tab reaches it and Enter switches the theme", async () => {
    render(<ThemeToggle />);

    await userEvent.tab();
    expect(document.activeElement).toBe(button());
    await userEvent.keyboard("{Enter}");

    expect(html.getAttribute("data-theme")).toBe("dark");
  });

  it("hides its moon or sun from assistive technology", () => {
    render(<ThemeToggle />);

    const icon = button().querySelector('[aria-hidden="true"]');
    expect(icon).not.toBeNull();
    expect((icon?.textContent ?? "").length).toBeGreaterThan(0);
  });

  it("still switches the theme when the choice cannot be saved", async () => {
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    render(<ThemeToggle />);

    await userEvent.click(button());

    expect(html.getAttribute("data-theme")).toBe("dark");
    expect(button().getAttribute("aria-pressed")).toBe("true");
  });

  it("works in a browser without matchMedia", async () => {
    // @ts-expect-error simulating a browser that does not have it
    window.matchMedia = undefined;
    render(<ThemeToggle />);

    await userEvent.click(button());

    expect(html.getAttribute("data-theme")).toBe("dark");
  });

  describe("following the device", () => {
    it("follows a change of the device setting while nothing is saved", () => {
      const device = mockMatchMedia(false);
      render(<ThemeToggle />);

      act(() => device.deviceNowPrefers(true));
      expect(html.getAttribute("data-theme")).toBe("dark");
      expect(button().getAttribute("aria-pressed")).toBe("true");

      act(() => device.deviceNowPrefers(false));
      expect(html.getAttribute("data-theme")).toBe("light");
    });

    it("stops following once the user has chosen", async () => {
      const device = mockMatchMedia(false);
      render(<ThemeToggle />);
      await userEvent.click(button()); // chooses dark

      act(() => {
        device.deviceNowPrefers(false);
        device.deviceNowPrefers(true);
        device.deviceNowPrefers(false);
      });

      expect(html.getAttribute("data-theme")).toBe("dark");
    });

    it("does not follow when a choice was saved before the page opened", () => {
      localStorage.setItem("kanban-theme", "dark");
      html.setAttribute("data-theme", "dark");
      const device = mockMatchMedia(true);
      render(<ThemeToggle />);

      act(() => device.deviceNowPrefers(false));

      expect(html.getAttribute("data-theme")).toBe("dark");
    });

    it("stops listening when it goes away", () => {
      const device = mockMatchMedia(false);
      const view = render(<ThemeToggle />);
      expect(device.listenerCount()).toBe(1);

      view.unmount();

      expect(device.listenerCount()).toBe(0);
    });
  });
});
