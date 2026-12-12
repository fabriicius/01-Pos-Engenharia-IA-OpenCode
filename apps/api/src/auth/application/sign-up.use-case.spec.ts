import { ConfigService } from "@nestjs/config";
import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { AccessTokenClaims, AccessTokenService } from "../domain/access-token";
import { EmailService, EmailMessage } from "../domain/email";
import {
  AccountRecord,
  AccountRepository,
  ConfirmationTokenInput,
  ConfirmationTokenRepository,
  LatestPasswordResetToken,
  PasswordHasher,
  PasswordResetTokenInput,
  PasswordResetTokenRepository,
  PendingAccountInput,
  PersistencePorts,
  TokenClaim,
  UnitOfWork,
} from "../domain/ports";
import { SignUpRequestDto } from "../interface/dto/sign-up-request.dto";
import { SignUpUseCase } from "./sign-up.use-case";

const REQUIRED: UseCaseOptions = { confirmationRequired: "true" };

const INPUT: SignUpRequestDto = {
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ADA@Example.COM",
  password: "a-long-enough-password",
  confirmPassword: "a-long-enough-password",
};

class FakeAccountRepository implements AccountRepository {
  rows: PendingAccountInput[] = [];

  async create(input: PendingAccountInput): Promise<void> {
    this.rows.push(input);
  }

  async remove(id: string): Promise<void> {
    this.rows = this.rows.filter((row) => row.id !== id);
  }

  async findByEmail(email: string): Promise<AccountRecord | null> {
    const row = this.rows.find((entry) => entry.email === email.toLowerCase());
    return row === undefined ? null : { ...row, sessionVersion: 0 };
  }

  async findByEmailForUpdate(email: string): Promise<AccountRecord | null> {
    return this.findByEmail(email);
  }

  async findById(id: string): Promise<AccountRecord | null> {
    const row = this.rows.find((entry) => entry.id === id);
    return row === undefined ? null : { ...row, sessionVersion: 0 };
  }

  async incrementSessionVersion(_id: string): Promise<number> {
    return 1;
  }

  async setSessionVersionIfVersion(
    _id: string,
    _expectedVersion: number,
    _newVersion: number,
  ): Promise<void> {
    return undefined;
  }

  async activateIfPending(_id: string): Promise<number | null> {
    return 1;
  }

  async restorePendingSession(
    _id: string,
    _issuedVersion: number,
  ): Promise<void> {
    return undefined;
  }

  async setPasswordAndIncrementVersionIfVersion(
    _id: string,
    _passwordHash: string,
    _expectedVersion: number,
    _newVersion: number,
  ): Promise<number | null> {
    return null;
  }

  async restorePasswordAndVersion(
    _id: string,
    _oldPasswordHash: string,
    _issuedVersion: number,
  ): Promise<void> {
    return undefined;
  }
}

class FakeConfirmationTokenRepository implements ConfirmationTokenRepository {
  rows: ConfirmationTokenInput[] = [];

  async create(input: ConfirmationTokenInput): Promise<void> {
    this.rows.push(input);
  }

  async removeByUserId(userId: string): Promise<void> {
    this.rows = this.rows.filter((row) => row.userId !== userId);
  }

  async claimByHash(
    _tokenHash: string,
    _now: Date,
  ): Promise<TokenClaim | null> {
    return null;
  }

  async releaseClaim(_tokenHash: string, _claimedUsedAt: Date): Promise<void> {
    return undefined;
  }
}

class NoopPasswordResetTokenRepository extends PasswordResetTokenRepository {
  async create(_input: PasswordResetTokenInput): Promise<void> {
    return undefined;
  }

  async findNewestUnconsumedByUserId(
    _userId: string,
  ): Promise<LatestPasswordResetToken | null> {
    return null;
  }

  async invalidateUnconsumedByUserId(
    _userId: string,
    _now: Date,
  ): Promise<void> {
    return undefined;
  }

  async removeById(_id: string): Promise<void> {
    return undefined;
  }

  async claimByHash(
    _tokenHash: string,
    _now: Date,
  ): Promise<TokenClaim | null> {
    return null;
  }

  async releaseClaim(_tokenHash: string, _claimedUsedAt: Date): Promise<void> {
    return undefined;
  }
}

class FakeUnitOfWork extends UnitOfWork {
  readonly accounts = new FakeAccountRepository();
  readonly confirmationTokens = new FakeConfirmationTokenRepository();
  readonly repositories: PersistencePorts = {
    accounts: this.accounts,
    confirmationTokens: this.confirmationTokens,
    passwordResetTokens: new NoopPasswordResetTokenRepository(),
  };

  async run<T>(
    work: (repositories: PersistencePorts) => Promise<T>,
  ): Promise<T> {
    return work(this.repositories);
  }
}

class FakePasswordHasher extends PasswordHasher {
  async hash(plainPassword: string): Promise<string> {
    return `hashed:${plainPassword}`;
  }

  async compare(plainPassword: string, passwordHash: string): Promise<boolean> {
    return passwordHash === `hashed:${plainPassword}`;
  }
}

class CapturingEmailService extends EmailService {
  messages: EmailMessage[] = [];

  async send(message: EmailMessage): Promise<void> {
    this.messages.push(message);
  }
}

class FakeAccessTokenService extends AccessTokenService {
  signed: Array<{ accountId: string; version: number }> = [];

  sign(accountId: string, version: number): string {
    this.signed.push({ accountId, version });
    return `token-for:${accountId}:v${version}`;
  }

  verify(_token: string): AccessTokenClaims | null {
    return null;
  }
}

class ThrowingEmailService extends EmailService {
  calls = 0;

  async send(_message: EmailMessage): Promise<void> {
    this.calls += 1;
    throw new Error("Email provider unavailable");
  }
}

interface UseCaseOptions {
  appUrl?: string;
  confirmationRequired?: string;
  emailService?: EmailService;
  accessTokens?: AccessTokenService;
}

function createUseCase(options: UseCaseOptions = {}): {
  useCase: SignUpUseCase;
  unitOfWork: FakeUnitOfWork;
  emailService: CapturingEmailService;
  accessTokens: FakeAccessTokenService;
} {
  const unitOfWork = new FakeUnitOfWork();
  const emailService = new CapturingEmailService();
  const accessTokens = new FakeAccessTokenService();
  const settings: Record<string, string> = {
    APP_URL: options.appUrl ?? "http://localhost:5173",
  };
  if (options.confirmationRequired !== undefined) {
    settings.ACCOUNT_CONFIRMATION_REQUIRED = options.confirmationRequired;
  }

  return {
    useCase: new SignUpUseCase(
      unitOfWork,
      new FakePasswordHasher(),
      options.emailService ?? emailService,
      options.accessTokens ?? accessTokens,
      new ConfigService(settings),
    ),
    unitOfWork,
    emailService,
    accessTokens,
  };
}

describe("SignUpUseCase with confirmation required", () => {
  it("persists a pending account with a lowercased email and a bcrypt-style hash", async () => {
    const { useCase, unitOfWork } = createUseCase(REQUIRED);

    const result = await useCase.execute(INPUT);

    expect(result).toEqual({ kind: "confirmation-required" });
    expect(unitOfWork.accounts.rows).toHaveLength(1);
    const account = unitOfWork.accounts.rows[0];
    expect(account?.email).toBe("ada@example.com");
    expect(account?.firstName).toBe("Ada");
    expect(account?.lastName).toBe("Lovelace");
    expect(account?.passwordHash).not.toBe(INPUT.password);
    expect(account?.passwordHash).toBe(`hashed:${INPUT.password}`);
    expect(account?.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it("stores only the hash of the token sent in the email link", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-24T12:00:00.000Z"));

    try {
      const { useCase, unitOfWork, emailService } = createUseCase(REQUIRED);

      await useCase.execute(INPUT);

      const link = emailService.messages[0]?.text.match(
        /\/auth\/confirm-account\?token=([^\s]+)/,
      );
      const rawToken = link?.[1];
      expect(rawToken).toBeTruthy();
      expect(rawToken).not.toContain("hashed:");

      const tokenRow = unitOfWork.confirmationTokens.rows[0];
      expect(tokenRow?.tokenHash).toBe(
        createHash("sha256")
          .update(rawToken ?? "")
          .digest("hex"),
      );
      expect(tokenRow?.tokenHash).not.toBe(rawToken);
      expect(tokenRow?.userId).toBe(unitOfWork.accounts.rows[0]?.id);
      expect(tokenRow?.expiresAt.getTime()).toBe(
        (tokenRow?.createdAt.getTime() ?? 0) + 24 * 60 * 60 * 1000,
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("sends an en-US message to the submitted address using APP_URL", async () => {
    const { useCase, emailService } = createUseCase({
      ...REQUIRED,
      appUrl: "https://app.example.com/",
    });

    await useCase.execute(INPUT);

    const message = emailService.messages[0];
    expect(message?.to).toBe("ada@example.com");
    expect(message?.subject).toBe("Confirm your account");
    expect(message?.text).toContain(
      "https://app.example.com/auth/confirm-account?token=",
    );
    expect(message?.text).toContain("Welcome!");
    expect(message?.text).toContain("This link expires in 24 hours.");
  });

  it("removes the account and token when the email adapter fails", async () => {
    const { unitOfWork } = createUseCase(REQUIRED);
    const failingEmail = new CapturingEmailService();
    vi.spyOn(failingEmail, "send").mockRejectedValue(new Error("SMTP down"));
    const failingUseCase = new SignUpUseCase(
      unitOfWork,
      new FakePasswordHasher(),
      failingEmail,
      new FakeAccessTokenService(),
      new ConfigService({
        APP_URL: "http://localhost:5173",
        ACCOUNT_CONFIRMATION_REQUIRED: "true",
      }),
    );

    await expect(failingUseCase.execute(INPUT)).rejects.toThrow(
      "Confirmation email could not be delivered.",
    );
    expect(unitOfWork.accounts.rows).toHaveLength(0);
    expect(unitOfWork.confirmationTokens.rows).toHaveLength(0);
  });

  it("does not persist the raw token anywhere in the captured inputs", async () => {
    const { useCase, unitOfWork, emailService } = createUseCase(REQUIRED);

    await useCase.execute(INPUT);

    const rawToken =
      emailService.messages[0]?.text.match(/token=([^\s]+)/)?.[1];
    const persisted = JSON.stringify({
      account: unitOfWork.accounts.rows,
      token: unitOfWork.confirmationTokens.rows,
    });

    expect(rawToken).toBeTruthy();
    expect(persisted).not.toContain(rawToken ?? "unreachable-token");
  });
});

describe("SignUpUseCase without confirmation (temporary default)", () => {
  for (const [label, confirmationRequired] of [
    ["the setting is absent", undefined],
    ["the setting is false", "false"],
  ] as const) {
    it(`returns a 24-hour session for the first session version when ${label}`, async () => {
      const { useCase, unitOfWork, accessTokens } = createUseCase({
        confirmationRequired,
      });

      const result = await useCase.execute(INPUT);

      const account = unitOfWork.accounts.rows[0];
      expect(account?.email).toBe("ada@example.com");
      expect(account?.passwordHash).toBe(`hashed:${INPUT.password}`);
      expect(accessTokens.signed).toEqual([
        { accountId: account?.id, version: 1 },
      ]);
      expect(result).toEqual({
        kind: "session",
        accessToken: `token-for:${account?.id}:v1`,
        tokenType: "Bearer",
        expiresIn: 86400,
      });
    });
  }

  it("never calls the email service or persists a confirmation token", async () => {
    const throwingEmail = new ThrowingEmailService();
    const { useCase, unitOfWork } = createUseCase({
      confirmationRequired: "false",
      emailService: throwingEmail,
    });

    const result = await useCase.execute(INPUT);

    expect(result.kind).toBe("session");
    expect(throwingEmail.calls).toBe(0);
    expect(unitOfWork.confirmationTokens.rows).toHaveLength(0);
  });

  it("activates the account inside the same unit of work that creates it", async () => {
    const { useCase, unitOfWork } = createUseCase();
    const activate = vi.spyOn(unitOfWork.accounts, "activateIfPending");
    const run = vi.spyOn(unitOfWork, "run");

    await useCase.execute(INPUT);

    expect(run).toHaveBeenCalledTimes(1);
    expect(activate).toHaveBeenCalledWith(unitOfWork.accounts.rows[0]?.id);
  });

  it("fails without a session when activation does not return a version", async () => {
    const { useCase, unitOfWork, accessTokens } = createUseCase();
    vi.spyOn(unitOfWork.accounts, "activateIfPending").mockResolvedValue(null);

    await expect(useCase.execute(INPUT)).rejects.toThrow();
    expect(accessTokens.signed).toHaveLength(0);
  });

  it("propagates a signing failure from inside the unit of work", async () => {
    const failingTokens = new FakeAccessTokenService();
    vi.spyOn(failingTokens, "sign").mockImplementation(() => {
      throw new Error("signing unavailable");
    });
    const { useCase, unitOfWork } = createUseCase({
      accessTokens: failingTokens,
    });
    let signedInsideWork = false;
    vi.spyOn(unitOfWork, "run").mockImplementation(async (work) => {
      try {
        return await work(unitOfWork.repositories);
      } catch (error) {
        signedInsideWork = true;
        throw error;
      }
    });

    await expect(useCase.execute(INPUT)).rejects.toThrow("signing unavailable");
    expect(signedInsideWork).toBe(true);
  });

  it("refuses to start with an invalid explicit setting", () => {
    expect(() => createUseCase({ confirmationRequired: "yes" })).toThrow(
      'ACCOUNT_CONFIRMATION_REQUIRED must be "true" or "false".',
    );
  });
});
