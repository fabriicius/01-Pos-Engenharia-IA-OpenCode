import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AppHomePage } from "./AppHomePage";

afterEach(() => {
  cleanup();
});

describe("AppHomePage", () => {
  it("renders the private home inside the Expert Studio app shell", () => {
    render(<AppHomePage />);

    const header = screen.getByRole("banner");
    expect(within(header).getByText("Expert Studio")).toBeTruthy();

    const main = screen.getByRole("main");
    expect(
      within(main).getByRole("heading", { level: 1, name: "Hello World" }),
    ).toBeTruthy();
    expect(
      within(main).getByText("This page is a placeholder for protected pages."),
    ).toBeTruthy();
  });
});
