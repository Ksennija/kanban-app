import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ErrorPage from "./ErrorPage";

function renderPage(signedIn: boolean) {
  return render(
    <MemoryRouter initialEntries={["/does-not-exist"]}>
      <Routes>
        <Route
          path="/does-not-exist"
          element={<ErrorPage signedIn={signedIn} />}
        />
        <Route path="/board" element={<p>The Board page</p>} />
        <Route path="/signin" element={<p>The sign in page</p>} />
      </Routes>
    </MemoryRouter>
  );
}

describe("ErrorPage", () => {
  it("has one h1, Page not found", () => {
    renderPage(true);

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(
      screen.getByRole("heading", { level: 1, name: "Page not found" })
    ).not.toBeNull();
  });

  it("shows the Error 404 label and says the page does not exist or has moved", () => {
    renderPage(true);

    expect(screen.getByText("Error 404")).not.toBeNull();
    expect(
      screen.getByText(
        "The page you are looking for does not exist or has moved."
      )
    ).not.toBeNull();
  });

  it("is the page's one main landmark, with the heading inside", () => {
    renderPage(true);

    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(
      screen
        .getByRole("main")
        .contains(screen.getByRole("heading", { name: "Page not found" }))
    ).toBe(true);
  });

  it("sends a signed-in user to the Board page", () => {
    renderPage(true);

    expect(
      screen.getByRole("link", { name: "Go to the board" }).getAttribute("href")
    ).toBe("/board");
    expect(
      screen.queryByRole("link", { name: "Go to sign in" })
    ).toBeNull();
  });

  it("sends a visitor who is not signed in to the sign in page", () => {
    renderPage(false);

    expect(
      screen
        .getByRole("link", { name: "Go to sign in" })
        .getAttribute("href")
    ).toBe("/signin");
    expect(screen.queryByRole("link", { name: "Go to the board" })).toBeNull();
  });

  it("goes to the Board page when a signed-in user presses the button", async () => {
    renderPage(true);

    await userEvent.click(screen.getByRole("link", { name: "Go to the board" }));

    expect(screen.getByText("The Board page")).not.toBeNull();
  });

  it("goes to the sign in page when a visitor presses the button", async () => {
    renderPage(false);

    await userEvent.click(
      screen.getByRole("link", { name: "Go to sign in" })
    );

    expect(screen.getByText("The sign in page")).not.toBeNull();
  });

  it("can be used with the keyboard: Tab reaches the button and Enter follows it", async () => {
    renderPage(true);

    await userEvent.tab();
    expect(document.activeElement).toBe(
      screen.getByRole("link", { name: "Go to the board" })
    );
    await userEvent.keyboard("{Enter}");

    expect(screen.getByText("The Board page")).not.toBeNull();
  });
});
