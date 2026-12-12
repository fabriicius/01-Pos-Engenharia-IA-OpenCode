import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ACCOUNT_CONFIRMATION_REQUIRED } from "../src/auth/application/registration-policy";
import { SignUpUseCase } from "../src/auth/application/sign-up.use-case";
import { DuplicateEmailError } from "../src/auth/domain/errors";
import { EmailService } from "../src/auth/domain/email";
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
} from "../src/auth/domain/ports";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/setup";

const VALID_SIGN_UP = {
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
  password: "a-long-enough-password",
  confirmPassword: "a-long-enough-password",
};

const SUCCESS_MESSAGE =
  "Account created. Check your email to confirm your account.";

describe("POST /api/v1/auth/sign-up HTTP contract", () => {
  let app: INestApplication;
  let execute: ReturnType<typeof vi.fn>;

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, { logger: false });
    configureApp(app);
    await app.init();

    execute = vi
      .spyOn(app.get(SignUpUseCase), "execute")
      .mockResolvedValue({ kind: "confirmation-required" });
  });

  afterAll(async () => {
    await app.close();
  });

  it("returns 201 with an en-US acknowledgement and no secrets", async () => {
    const response = await request(app.getHttpServer())
      .post("/api/v1/auth/sign-up")
      .send(VALID_SIGN_UP)
      .expect(201);

    expect(response.body).toEqual({ message: SUCCESS_MESSAGE });
    expect(JSON.stringify(response.body)).not.toContain(VALID_SIGN_UP.password);
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("returns only the session shape when registration yields a session", async () => {
    execute.mockResolvedValueOnce({
      kind: "session",
      accessToken: "issued.jwt.value",
      tokenType: "Bearer",
      expiresIn: 86400,
    });

    const response = await request(app.getHttpServer())
      .post("/api/v1/auth/sign-up")
      .send(VALID_SIGN_UP)
      .expect(201);

    expect(response.body).toEqual({
      accessToken: "issued.jwt.value",
      tokenType: "Bearer",
      expiresIn: 86400,
    });
  });

  it("rejects mismatched passwords with 400", async () => {
    execute.mockClear();

    await request(app.getHttpServer())
      .post("/api/v1/auth/sign-up")
      .send({ ...VALID_SIGN_UP, confirmPassword: "something-else" })
      .expect(400);

    expect(execute).not.toHaveBeenCalled();
  });

  it("rejects a password shorter than 8 characters with 400", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/auth/sign-up")
      .send({
        ...VALID_SIGN_UP,
        password: "short",
        confirmPassword: "short",
      })
      .expect(400);
  });

  it("rejects unknown fields with 400", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/auth/sign-up")
      .send({ ...VALID_SIGN_UP, isAdmin: true })
      .expect(400);
  });

  it("keeps the unprefixed GET / hello-world contract", async () => {
    await request(app.getHttpServer())
      .get("/")
      .expect(200, { message: "Hello World" });
  });
});

class RecordingAccountRepository extends AccountRepository {
  constructor(private readonly owner: RecordingUnitOfWork) {
    super();
  }

  async create(input: PendingAccountInput): Promise<void> {
    this.owner.accounts.push(input);
  }

  async remove(id: string): Promise<void> {
    this.owner.removedAccountIds.push(id);
  }

  async findByEmail(email: string): Promise<AccountRecord | null> {
    const row = this.owner.accounts.find(
      (entry) => entry.email === email.toLowerCase(),
    );
    return row === undefined ? null : { ...row, sessionVersion: 0 };
  }

  async findByEmailForUpdate(email: string): Promise<AccountRecord | null> {
    return this.findByEmail(email);
  }

  async findById(id: string): Promise<AccountRecord | null> {
    const row = this.owner.accounts.find((entry) => entry.id === id);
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

class RecordingConfirmationTokenRepository extends ConfirmationTokenRepository {
  constructor(private readonly owner: RecordingUnitOfWork) {
    super();
  }

  async create(input: ConfirmationTokenInput): Promise<void> {
    this.owner.tokens.push(input);
  }

  async removeByUserId(userId: string): Promise<void> {
    this.owner.removedTokenUserIds.push(userId);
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

class RecordingUnitOfWork extends UnitOfWork {
  readonly accounts: PendingAccountInput[] = [];
  readonly tokens: ConfirmationTokenInput[] = [];
  readonly removedAccountIds: string[] = [];
  readonly removedTokenUserIds: string[] = [];
  errorToThrow?: Error;

  async run<T>(
    work: (repositories: PersistencePorts) => Promise<T>,
  ): Promise<T> {
    if (this.errorToThrow) {
      throw this.errorToThrow;
    }

    return work({
      accounts: new RecordingAccountRepository(this),
      confirmationTokens: new RecordingConfirmationTokenRepository(this),
      passwordResetTokens: new NoopPasswordResetTokenRepository(),
    });
  }
}

describe("POST /api/v1/auth/sign-up failure mapping (confirmation required)", () => {
  let app: INestApplication;
  let recorder: RecordingUnitOfWork;
  let emailSend: ReturnType<typeof vi.fn>;

  beforeAll(async () => {
    recorder = new RecordingUnitOfWork();
    process.env[ACCOUNT_CONFIRMATION_REQUIRED] = "true";

    app = await NestFactory.create(AppModule, { logger: false });
    configureApp(app);
    await app.init();

    vi.spyOn(app.get(UnitOfWork), "run").mockImplementation((work) =>
      recorder.run(work),
    );
    vi.spyOn(app.get(PasswordHasher), "hash").mockResolvedValue(
      "hashed-password",
    );
    emailSend = vi
      .spyOn(app.get(EmailService), "send")
      .mockResolvedValue(undefined);
  });

  afterAll(async () => {
    delete process.env[ACCOUNT_CONFIRMATION_REQUIRED];
    await app.close();
  });

  it("returns the original acknowledgement and no access token", async () => {
    recorder.errorToThrow = undefined;
    emailSend.mockClear();

    const response = await request(app.getHttpServer())
      .post("/api/v1/auth/sign-up")
      .send({ ...VALID_SIGN_UP, email: "grace@example.com" })
      .expect(201);

    expect(response.body).toEqual({ message: SUCCESS_MESSAGE });
    expect(emailSend).toHaveBeenCalledTimes(1);
    expect(recorder.tokens.length).toBeGreaterThan(0);
  });

  it("maps a duplicate email to 409 and does not send an email", async () => {
    recorder.errorToThrow = new DuplicateEmailError();
    emailSend.mockClear();

    const response = await request(app.getHttpServer())
      .post("/api/v1/auth/sign-up")
      .send({ ...VALID_SIGN_UP, email: "ADA@EXAMPLE.COM" })
      .expect(409);

    expect(response.body.message).toBe(
      "Unable to create account with this email address.",
    );
    expect(emailSend).not.toHaveBeenCalled();
  });

  it("maps an adapter failure to 502 and compensates persistence", async () => {
    recorder.errorToThrow = undefined;
    recorder.accounts.length = 0;
    recorder.tokens.length = 0;
    recorder.removedAccountIds.length = 0;
    recorder.removedTokenUserIds.length = 0;
    emailSend.mockRejectedValueOnce(new Error("SMTP down"));

    const response = await request(app.getHttpServer())
      .post("/api/v1/auth/sign-up")
      .send(VALID_SIGN_UP)
      .expect(502);

    expect(response.body.message).toBe(
      "Unable to create account. Please try again.",
    );
    expect(JSON.stringify(response.body)).not.toContain(VALID_SIGN_UP.password);
    expect(recorder.accounts).toHaveLength(1);
    expect(recorder.tokens).toHaveLength(1);
    expect(recorder.removedAccountIds).toEqual([recorder.accounts[0]?.id]);
    expect(recorder.removedTokenUserIds).toEqual([recorder.accounts[0]?.id]);
  });
});

interface StoredAccount extends AccountRecord {
  createdAt: Date;
}

/** Stateful in-memory persistence: enough for create → activate → /auth/me. */
class InMemoryUnitOfWork extends UnitOfWork {
  readonly accounts = new Map<string, StoredAccount>();
  readonly tokens: ConfirmationTokenInput[] = [];

  async run<T>(
    work: (repositories: PersistencePorts) => Promise<T>,
  ): Promise<T> {
    const snapshot = new Map(
      [...this.accounts].map(([id, row]) => [id, { ...row }]),
    );
    const tokenCount = this.tokens.length;
    try {
      return await work({
        accounts: new InMemoryAccountRepository(this),
        confirmationTokens: new InMemoryConfirmationTokenRepository(this),
        passwordResetTokens: new NoopPasswordResetTokenRepository(),
      });
    } catch (error) {
      this.accounts.clear();
      for (const [id, row] of snapshot) this.accounts.set(id, row);
      this.tokens.length = tokenCount;
      throw error;
    }
  }
}

class InMemoryAccountRepository extends RecordingAccountRepository {
  constructor(private readonly store: InMemoryUnitOfWork) {
    super(new RecordingUnitOfWork());
  }

  override async create(input: PendingAccountInput): Promise<void> {
    for (const row of this.store.accounts.values()) {
      if (row.email === input.email.toLowerCase()) {
        throw new DuplicateEmailError();
      }
    }
    this.store.accounts.set(input.id, { ...input, sessionVersion: 0 });
  }

  override async findById(id: string): Promise<AccountRecord | null> {
    return this.store.accounts.get(id) ?? null;
  }

  override async activateIfPending(id: string): Promise<number | null> {
    const row = this.store.accounts.get(id);
    if (row === undefined || row.status !== "pending") {
      return null;
    }
    row.status = "active";
    row.sessionVersion += 1;
    return row.sessionVersion;
  }
}

class InMemoryConfirmationTokenRepository extends RecordingConfirmationTokenRepository {
  constructor(private readonly store: InMemoryUnitOfWork) {
    super(new RecordingUnitOfWork());
  }

  override async create(input: ConfirmationTokenInput): Promise<void> {
    this.store.tokens.push(input);
  }
}

describe("POST /api/v1/auth/sign-up without confirmation (default)", () => {
  let app: INestApplication;
  let store: InMemoryUnitOfWork;
  let emailSend: ReturnType<typeof vi.fn>;

  beforeAll(async () => {
    delete process.env[ACCOUNT_CONFIRMATION_REQUIRED];
    store = new InMemoryUnitOfWork();

    app = await NestFactory.create(AppModule, { logger: false });
    configureApp(app);
    await app.init();

    vi.spyOn(app.get(UnitOfWork), "run").mockImplementation((work) =>
      store.run(work),
    );
    vi.spyOn(app.get(PasswordHasher), "hash").mockResolvedValue(
      "hashed-password",
    );
    emailSend = vi
      .spyOn(app.get(EmailService), "send")
      .mockRejectedValue(new Error("Email provider unavailable"));
  });

  afterAll(async () => {
    await app.close();
  });

  it("returns a usable 24-hour session even though email delivery is down", async () => {
    const response = await request(app.getHttpServer())
      .post("/api/v1/auth/sign-up")
      .send({ ...VALID_SIGN_UP, email: "New.User@Example.com" })
      .expect(201);

    expect(Object.keys(response.body).sort()).toEqual([
      "accessToken",
      "expiresIn",
      "tokenType",
    ]);
    expect(response.body.tokenType).toBe("Bearer");
    expect(response.body.expiresIn).toBe(86400);
    expect(JSON.stringify(response.body)).not.toContain(VALID_SIGN_UP.password);
    expect(emailSend).not.toHaveBeenCalled();
    expect(store.tokens).toHaveLength(0);

    const [account] = [...store.accounts.values()];
    expect(account?.status).toBe("active");
    expect(account?.sessionVersion).toBe(1);

    const me = await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${String(response.body.accessToken)}`)
      .expect(200);
    expect(me.body.email).toBe("new.user@example.com");
    expect(me.body.firstName).toBe("Ada");
  });

  it("returns 409 for the same email in another letter case without a session", async () => {
    const response = await request(app.getHttpServer())
      .post("/api/v1/auth/sign-up")
      .send({ ...VALID_SIGN_UP, email: "NEW.USER@EXAMPLE.COM" })
      .expect(409);

    expect(response.body.message).toBe(
      "Unable to create account with this email address.",
    );
    expect(response.body.accessToken).toBeUndefined();
    expect(store.accounts.size).toBe(1);
    expect(emailSend).not.toHaveBeenCalled();
  });

  it("rejects a tampered registration token at /auth/me", async () => {
    const response = await request(app.getHttpServer())
      .post("/api/v1/auth/sign-up")
      .send({ ...VALID_SIGN_UP, email: "tamper@example.com" })
      .expect(201);

    await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${String(response.body.accessToken)}x`)
      .expect(401);
  });
});
