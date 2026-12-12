import { resolveDatabaseUrl } from "../../../../../scripts/database-config.cjs";
import { ConfigService } from "@nestjs/config";
import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SignUpUseCase } from "../application/sign-up.use-case";
import { AccessTokenService } from "../domain/access-token";
import { EmailMessage, EmailService } from "../domain/email";
import { DuplicateEmailError } from "../domain/errors";
import { PasswordHasher, PersistencePorts, UnitOfWork } from "../domain/ports";
import { DrizzleAccountRepository } from "./account.repository";
import { DrizzleConfirmationTokenRepository } from "./confirmation-token.repository";
import { Database } from "./database";
import { JwtAccessTokenService } from "./jwt-access-token.service";
import { DrizzlePasswordResetTokenRepository } from "./password-reset-token.repository";
import * as schema from "./schema";
import { accountConfirmationTokens, users } from "./schema";

const RUN_DB_PROBE = process.env.RUN_DB_PROBE === "1";

/** Same transaction shape as DrizzleUnitOfWork, without telemetry wiring. */
class ProbeUnitOfWork extends UnitOfWork {
  constructor(private readonly db: Database) {
    super();
  }

  run<T>(work: (repositories: PersistencePorts) => Promise<T>): Promise<T> {
    return this.db.transaction((transaction) =>
      work({
        accounts: new DrizzleAccountRepository(transaction),
        confirmationTokens: new DrizzleConfirmationTokenRepository(transaction),
        passwordResetTokens: new DrizzlePasswordResetTokenRepository(
          transaction,
        ),
      }),
    );
  }
}

class FastHasher extends PasswordHasher {
  async hash(plainPassword: string): Promise<string> {
    return `probe:${plainPassword}`;
  }

  async compare(): Promise<boolean> {
    return false;
  }
}

class UnavailableEmail extends EmailService {
  calls = 0;

  async send(_message: EmailMessage): Promise<void> {
    this.calls += 1;
    throw new Error("Email provider unavailable");
  }
}

describe.skipIf(!RUN_DB_PROBE)(
  "registration without confirmation against local Postgres",
  () => {
    let pool: Pool;
    let db: Database;
    let email: UnavailableEmail;
    let tokens: JwtAccessTokenService;
    const runId = randomUUID().slice(0, 8);
    const ownedEmails: string[] = [];

    function address(label: string): string {
      const value = `probe-${runId}-${label}@example.com`;
      ownedEmails.push(value);
      return value;
    }

    function useCase(accessTokens: AccessTokenService = tokens): SignUpUseCase {
      return new SignUpUseCase(
        new ProbeUnitOfWork(db),
        new FastHasher(),
        email,
        accessTokens,
        new ConfigService({ ACCOUNT_CONFIRMATION_REQUIRED: "false" }),
      );
    }

    function input(emailAddress: string) {
      return {
        firstName: "Probe",
        lastName: "User",
        email: emailAddress,
        password: "a-long-enough-password",
        confirmPassword: "a-long-enough-password",
      };
    }

    async function accountsFor(emailAddress: string) {
      return db
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${emailAddress.toLowerCase()}`);
    }

    beforeAll(() => {
      pool = new Pool({ connectionString: resolveDatabaseUrl() });
      db = drizzle(pool, { schema });
      email = new UnavailableEmail();
      tokens = new JwtAccessTokenService(
        new ConfigService({ JWT_SECRET: "probe-secret-not-for-production" }),
      );
    });

    afterAll(async () => {
      if (ownedEmails.length > 0) {
        await db
          .delete(users)
          .where(inArray(sql`lower(${users.email})`, ownedEmails));
      }
      await pool.end();
    });

    it("commits an active account at version 1 with no confirmation token", async () => {
      const emailAddress = address("happy");

      const result = await useCase().execute(input(emailAddress));

      expect(result.kind).toBe("session");
      const [row] = await accountsFor(emailAddress);
      expect(row?.status).toBe("active");
      expect(row?.sessionVersion).toBe(1);
      const tokenRows = await db
        .select()
        .from(accountConfirmationTokens)
        .where(eq(accountConfirmationTokens.userId, row!.id));
      expect(tokenRows).toHaveLength(0);
      expect(email.calls).toBe(0);
      if (result.kind === "session") {
        expect(tokens.verify(result.accessToken)).toMatchObject({
          sub: row?.id,
          ver: 1,
        });
      }
    });

    it("rolls back the account when signing fails inside the transaction", async () => {
      const emailAddress = address("rollback");
      const failingTokens = new (class extends AccessTokenService {
        sign(): string {
          throw new Error("signing unavailable");
        }
        verify() {
          return null;
        }
      })();

      await expect(
        useCase(failingTokens).execute(input(emailAddress)),
      ).rejects.toThrow("signing unavailable");
      expect(await accountsFor(emailAddress)).toHaveLength(0);
    });

    it("lets exactly one of two concurrent case-variant registrations succeed", async () => {
      const emailAddress = address("race");

      const results = await Promise.allSettled([
        useCase().execute(input(emailAddress)),
        useCase().execute(input(emailAddress.toUpperCase())),
      ]);

      const fulfilled = results.filter((r) => r.status === "fulfilled");
      const rejected = results.filter(
        (r): r is PromiseRejectedResult => r.status === "rejected",
      );
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect(rejected[0]?.reason).toBeInstanceOf(DuplicateEmailError);
      expect(await accountsFor(emailAddress)).toHaveLength(1);
    });

    it("leaves an older pending account and its link untouched", async () => {
      const emailAddress = address("older-pending");
      const userId = randomUUID();
      const tokenHash = randomUUID();
      await db.insert(users).values({
        id: userId,
        firstName: "Older",
        lastName: "Pending",
        email: emailAddress,
        passwordHash: "hash",
        status: "pending",
        sessionVersion: 0,
      });
      await db.insert(accountConfirmationTokens).values({
        id: randomUUID(),
        userId,
        tokenHash,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        usedAt: null,
      });

      await useCase().execute(input(address("newcomer")));

      const [older] = await accountsFor(emailAddress);
      expect(older?.status).toBe("pending");
      expect(older?.sessionVersion).toBe(0);
      const [link] = await db
        .select()
        .from(accountConfirmationTokens)
        .where(eq(accountConfirmationTokens.tokenHash, tokenHash));
      expect(link?.usedAt).toBeNull();
    });
  },
);
