import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { randomUUID } from "node:crypto";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  AccessTokenService,
} from "../domain/access-token";
import { EmailDispatchError } from "../domain/errors";
import { EmailService } from "../domain/email";
import {
  ConfirmationTokenInput,
  PasswordHasher,
  PendingAccountInput,
  UnitOfWork,
} from "../domain/ports";
import {
  CONFIRMATION_TOKEN_TTL_MS,
  generateOpaqueToken,
  hashToken,
} from "../domain/tokens";
import {
  ACCOUNT_CONFIRMATION_REQUIRED,
  parseConfirmationRequired,
} from "./registration-policy";

export interface SignUpInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export const DEFAULT_APP_URL = "http://localhost:5173";

/** Successful registration: an immediate session, or the emailed-confirmation path. */
export type SignUpResult =
  | {
      kind: "session";
      accessToken: string;
      tokenType: "Bearer";
      expiresIn: number;
    }
  | { kind: "confirmation-required" };

export class AccountActivationError extends Error {
  constructor() {
    super("New account could not be activated.");
    this.name = "AccountActivationError";
  }
}

@Injectable()
export class SignUpUseCase {
  private readonly confirmationRequired: boolean;

  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly passwordHasher: PasswordHasher,
    private readonly emailService: EmailService,
    private readonly accessTokens: AccessTokenService,
    private readonly config: ConfigService,
  ) {
    // Parsed at construction so an invalid value fails API startup.
    this.confirmationRequired = parseConfirmationRequired(
      this.config.get<string>(ACCOUNT_CONFIRMATION_REQUIRED),
    );
  }

  async execute(input: SignUpInput): Promise<SignUpResult> {
    const now = new Date();
    const accountId = randomUUID();
    const email = input.email.toLowerCase();

    const account: PendingAccountInput = {
      id: accountId,
      firstName: input.firstName,
      lastName: input.lastName,
      email,
      passwordHash: await this.passwordHasher.hash(input.password),
      status: "pending",
      createdAt: now,
    };

    if (!this.confirmationRequired) {
      return this.registerActive(account);
    }

    await this.registerPending(account, now);
    return { kind: "confirmation-required" };
  }

  /**
   * Temporary mode: create, activate and sign in one transaction, so a failure
   * at any step commits nothing and returns no session. No email is sent and
   * no confirmation token is stored.
   */
  private async registerActive(
    account: PendingAccountInput,
  ): Promise<SignUpResult> {
    const accessToken = await this.unitOfWork.run(async (repositories) => {
      await repositories.accounts.create(account);
      const version = await repositories.accounts.activateIfPending(account.id);
      if (version === null) {
        throw new AccountActivationError();
      }
      return this.accessTokens.sign(account.id, version);
    });

    return {
      kind: "session",
      accessToken,
      tokenType: "Bearer",
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    };
  }

  /** Original flow: pending account, hashed 24-hour token, confirmation email. */
  private async registerPending(
    account: PendingAccountInput,
    now: Date,
  ): Promise<void> {
    const accountId = account.id;
    const email = account.email;
    const rawToken = generateOpaqueToken();

    const token: ConfirmationTokenInput = {
      id: randomUUID(),
      userId: accountId,
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(now.getTime() + CONFIRMATION_TOKEN_TTL_MS),
      usedAt: null,
      createdAt: now,
    };

    await this.unitOfWork.run(async (repositories) => {
      await repositories.accounts.create(account);
      await repositories.confirmationTokens.create(token);
    });

    try {
      await this.emailService.send({
        to: email,
        subject: "Confirm your account",
        text: this.confirmationEmailText(rawToken),
      });
    } catch {
      await this.unitOfWork.run(async (repositories) => {
        await repositories.confirmationTokens.removeByUserId(accountId);
        await repositories.accounts.remove(accountId);
      });
      throw new EmailDispatchError();
    }
  }

  private confirmationEmailText(rawToken: string): string {
    const appUrl = this.config.get<string>("APP_URL") ?? DEFAULT_APP_URL;
    const link = `${appUrl.replace(/\/$/, "")}/auth/confirm-account?token=${rawToken}`;

    return [
      "Hello,",
      "",
      "Welcome! Please confirm your account by opening the link below.",
      "",
      link,
      "",
      "This link expires in 24 hours.",
      "",
      "If you did not create this account, you can ignore this message.",
    ].join("\n");
  }
}
