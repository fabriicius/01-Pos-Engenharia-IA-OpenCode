import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AuthLayout } from "./AuthLayout";

afterEach(() => {
  cleanup();
});

describe("AuthLayout", () => {
  it("frames the page content with the Expert Studio brand and the three experts", () => {
    render(
      <AuthLayout>
        <h1>Sign in</h1>
      </AuthLayout>,
    );

    const main = screen.getByRole("main");
    expect(
      within(main).getByRole("heading", { level: 1, name: "Sign in" }),
    ).toBeTruthy();
    expect(screen.getAllByText("Expert Studio").length).toBeGreaterThan(0);
    for (const expert of ["CEO Expert", "CMO Expert", "CTO Expert"]) {
      expect(screen.getByText(expert)).toBeTruthy();
    }
  });

  it("keeps the page heading as the only level-one heading", () => {
    render(
      <AuthLayout>
        <h1>Create your account</h1>
      </AuthLayout>,
    );

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getAllByRole("main")).toHaveLength(1);
  });
});
