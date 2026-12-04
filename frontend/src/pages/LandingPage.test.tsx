import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import LandingPage from "./LandingPage";

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/signup" element={<p>The sign up page</p>} />
        <Route path="/signin" element={<p>The sign in page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("LandingPage", () => {
  it("has one h1, the headline", () => {
    renderPage();

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Organise your work, one card at a time.",
      }),
    ).not.toBeNull();
  });

  it("is the page's one main landmark, with the headline inside", () => {
    renderPage();

    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(
      screen
        .getByRole("main")
        .contains(screen.getByRole("heading", { level: 1 })),
    ).toBe(true);
  });

  it("says what the app is for", () => {
    renderPage();

    expect(screen.getByText("A board for your tasks")).not.toBeNull();
    expect(
      screen.getByText(/Plan your tasks in columns, drag them from one step to the next/),
    ).not.toBeNull();
  });

  it("shows the three features and the closing call to action as headings", () => {
    renderPage();

    const names = screen
      .getAllByRole("heading", { level: 2 })
      .map((h) => h.textContent);
    expect(names).toEqual([
      "Drag and drop",
      "Saved to your account",
      "Works on your phone",
      "Ready to get organised?",
    ]);
  });

  it("hides the feature icons from assistive technology", () => {
    renderPage();

    for (const icon of ["↕", "☁", "▢"]) {
      expect(screen.getByText(icon).closest('[aria-hidden="true"]')).not.toBeNull();
    }
  });

  describe("the picture of a board", () => {
    it("is one image with a text description", () => {
      renderPage();

      expect(
        screen.getByRole("img", {
          name: /board with three columns: Todo, In Progress and Done/i,
        }),
      ).not.toBeNull();
    });

    it("shows the three columns with a few cards, but no headings of its own", () => {
      renderPage();
      const picture = screen.getByRole("img");

      for (const title of ["Todo", "In Progress", "Done"]) {
        expect(within(picture).getByText(title)).not.toBeNull();
      }
      expect(within(picture).getByText("Plan the week")).not.toBeNull();
      expect(within(picture).queryByRole("heading")).toBeNull();
    });
  });

  describe("links", () => {
    it("leads to sign up from Get started and Create an account", () => {
      renderPage();

      expect(
        screen.getByRole("link", { name: "Get started" }).getAttribute("href"),
      ).toBe("/signup");
      expect(
        screen.getByRole("link", { name: "Create an account" }).getAttribute("href"),
      ).toBe("/signup");
    });

    it("leads to sign in from I already have an account", () => {
      renderPage();

      expect(
        screen
          .getByRole("link", { name: "I already have an account" })
          .getAttribute("href"),
      ).toBe("/signin");
    });

    it("gives no two links the same name, so none is mistaken for the navigation bar's", () => {
      renderPage();

      const names = screen.getAllByRole("link").map((l) => l.textContent);
      expect(new Set(names).size).toBe(names.length);
      expect(names).not.toContain("Sign up");
      expect(names).not.toContain("Sign in");
    });

    it("opens the sign up page from Get started", async () => {
      renderPage();

      await userEvent.click(screen.getByRole("link", { name: "Get started" }));

      expect(screen.getByText("The sign up page")).not.toBeNull();
    });

    it("opens the sign in page from I already have an account", async () => {
      renderPage();

      await userEvent.click(
        screen.getByRole("link", { name: "I already have an account" }),
      );

      expect(screen.getByText("The sign in page")).not.toBeNull();
    });

    it("can be reached with the keyboard: Tab reaches the first button and Enter follows it", async () => {
      renderPage();

      await userEvent.tab();
      expect(document.activeElement).toBe(
        screen.getByRole("link", { name: "Get started" }),
      );
      await userEvent.keyboard("{Enter}");

      expect(screen.getByText("The sign up page")).not.toBeNull();
    });
  });

  it("uses no inline styles", () => {
    const { container } = renderPage();

    expect(container.querySelectorAll("[style]")).toHaveLength(0);
  });
});
