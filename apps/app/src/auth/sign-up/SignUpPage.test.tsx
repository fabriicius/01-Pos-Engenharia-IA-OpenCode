import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SignUpPage } from "./SignUpPage";

function renderSignUp(): void {
  render(
    <MemoryRouter>
      <SignUpPage />
    </MemoryRouter>,
  );
}

function renderSignUpWithHome(): void {
  render(
    <MemoryRouter initialEntries={["/auth/sign-up"]}>
      <Routes>
        <Route path="/auth/sign-up" element={<SignUpPage />} />
        <Route path="/app/home" element={<h1>Private home</h1>} />
      </Routes>
    </MemoryRouter>,
  );
}

const CONFIRMATION_BODY = {
  message: "Account created. Check your email to confirm your account.",
};

const SESSION_BODY = {
  accessToken: "header.payload.signature",
  tokenType: "Bearer",
  expiresIn: 86400,
};

function respondWith(body: unknown): ReturnType<typeof vi.fn> {
  const fetchMock = vi
    .fn()
    .mockResolvedValue({ ok: true, status: 201, json: async () => body });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const API_URL = "http://localhost:3000/api/v1/auth/sign-up";

const VALID_VALUES = {
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
  password: "a-long-enough-password",
  confirmPassword: "a-long-enough-password",
};

function fillForm(values: Record<string, string>): void {
  for (const [name, value] of Object.entries(values)) {
    fireEvent.change(screen.getByLabelText(labelFor(name)), {
      target: { value },
    });
  }
}

function labelFor(name: string): string {
  return {
    firstName: "First name",
    lastName: "Last name",
    email: "Email",
    password: "Password",
    confirmPassword: "Confirm password",
  }[name] as string;
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("SignUpPage", () => {
  it("shows five labelled inputs in keyboard order with a minimum-length hint", () => {
    renderSignUp();

    expect(screen.getByLabelText("First name")).toBeTruthy();
    expect(screen.getByLabelText("Last name")).toBeTruthy();
    expect(screen.getByLabelText("Email")).toBeTruthy();
    expect(screen.getByLabelText("Password")).toBeTruthy();
    expect(screen.getByLabelText("Confirm password")).toBeTruthy();
    expect(screen.getByText("Use at least 8 characters.")).toBeTruthy();

    const names = Array.from(document.querySelectorAll("input")).map((input) =>
      input.getAttribute("name"),
    );
    expect(names).toEqual([
      "firstName",
      "lastName",
      "email",
      "password",
      "confirmPassword",
    ]);
  });

  it("blocks the request when the passwords do not match", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderSignUp();

    fillForm({ ...VALID_VALUES, confirmPassword: "different-password" });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(screen.getByRole("alert").textContent).toContain(
      "Passwords do not match.",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows a submitting state and then a success message on the same page", async () => {
    let finishRequest: (value: unknown) => void = () => undefined;
    const fetchMock = vi.fn(
      () =>
        new Promise((resolve) => {
          finishRequest = resolve;
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderSignUp();

    fillForm(VALID_VALUES);
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    const submittingButton = screen.getByRole("button", {
      name: "Creating account…",
    });
    expect(submittingButton.hasAttribute("disabled")).toBe(true);

    finishRequest({ ok: true, json: async () => CONFIRMATION_BODY });

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain(
        "Check your email to confirm your account.",
      );
    });
    expect(fetchMock).toHaveBeenCalledWith(
      API_URL,
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("shows a generic error when the network is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    renderSignUp();

    fillForm(VALID_VALUES);
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(
        "Unable to create account. Please try again.",
      );
    });
  });

  it("shows the API error message for a rejected request", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({
          message: "Unable to create account with this email address.",
        }),
      }),
    );
    renderSignUp();

    fillForm(VALID_VALUES);
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(
        "Unable to create account with this email address.",
      );
    });
  });

  it("stores the session and opens the private home when registration returns a session", async () => {
    respondWith(SESSION_BODY);
    renderSignUpWithHome();

    fillForm(VALID_VALUES);
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(
      await screen.findByRole("heading", { name: "Private home" }),
    ).toBeTruthy();
    expect(localStorage.getItem("auth_token")).toBe("header.payload.signature");
    expect(screen.queryByText(/Check your email/)).toBeNull();
  });

  it("never flashes the check-email message before navigating with a session", async () => {
    respondWith(SESSION_BODY);
    renderSignUpWithHome();
    const seen: string[] = [];
    const observer = new MutationObserver(() => {
      seen.push(document.body.textContent ?? "");
    });
    observer.observe(document.body, { childList: true, subtree: true });

    fillForm(VALID_VALUES);
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    await screen.findByRole("heading", { name: "Private home" });
    observer.disconnect();

    expect(seen.some((text) => text.includes("Check your email"))).toBe(false);
  });

  for (const [label, body] of [
    ["an empty body", {}],
    ["an empty access token", { ...SESSION_BODY, accessToken: "" }],
    ["a non-Bearer token type", { ...SESSION_BODY, tokenType: "Basic" }],
    ["a different message", { message: "Something else." }],
  ] as const) {
    it(`treats ${label} as an error without storing or navigating`, async () => {
      respondWith(body);
      renderSignUpWithHome();

      fillForm(VALID_VALUES);
      fireEvent.click(screen.getByRole("button", { name: "Create account" }));

      await waitFor(() => {
        expect(screen.getByRole("alert").textContent).toContain(
          "Unable to create account. Please try again.",
        );
      });
      expect(localStorage.getItem("auth_token")).toBeNull();
      expect(
        screen.queryByRole("heading", { name: "Private home" }),
      ).toBeNull();
      expect(screen.queryByRole("status")).toBeNull();
      expect(
        screen.getByRole("button", { name: "Create account" }),
      ).toBeTruthy();
    });
  }

  it("shows an error and stays on the form when the session cannot be stored", async () => {
    respondWith(SESSION_BODY);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    renderSignUpWithHome();

    fillForm(VALID_VALUES);
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(
        "Unable to create account. Please try again.",
      );
    });
    expect(screen.queryByRole("heading", { name: "Private home" })).toBeNull();
  });
});
