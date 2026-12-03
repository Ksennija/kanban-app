import { render, screen } from "@testing-library/react";
import HomePage from "./HomePage";

describe("HomePage", () => {
  it("has the one h1, Home, and a card to start from", () => {
    render(<HomePage />);

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(
      screen.getByRole("heading", { level: 1, name: "Home" }),
    ).not.toBeNull();
    expect(screen.getByRole("region", { name: "Start here" })).not.toBeNull();
  });
});
