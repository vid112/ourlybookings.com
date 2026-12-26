import { ServiceUnavailableException } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import type { JwtService } from "@nestjs/jwt";
import type { PrismaService } from "../../prisma/prisma.service";
import { AuthService } from "./auth.service";
import type { OtpMailerService } from "./otp-mailer.service";

describe("AuthService Google sign-in", () => {
  it("fails safely when the Google OAuth client is not configured", async () => {
    const config = { get: jest.fn().mockReturnValue(undefined) } as unknown as ConfigService;
    const service = new AuthService(
      {} as PrismaService,
      {} as JwtService,
      config,
      {} as OtpMailerService,
    );

    await expect(service.loginWithGoogle("credential", true)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});

describe("Advertiser login challenges", () => {
  const user = { id: "user-1", email: "test@example.test", displayName: "Test", isActive: true,
    accountStatus: "ACTIVE", roles: [{ role: { name: "Advertiser" } }] };
  const environment: Record<string, string | number> = {
    OTP_SECRET: "unit-test-otp-secret-with-32-characters",
    OTP_RESEND_SECONDS: 60, OTP_EXPIRY_MINUTES: 5, OTP_MAX_ATTEMPTS: 5,
    POST_AD_JWT_SECRET: "unit-test-access-secret-with-32-characters",
    POST_AD_REFRESH_SECRET: "unit-test-refresh-secret-with-32-characters",
    POST_AD_ACCESS_TOKEN_EXPIRY: 900, POST_AD_REFRESH_TOKEN_EXPIRY: 2592000,
  };

  type OtpRecord = { codeHash: string; consumedAt: Date | null; expiresAt: Date; createdAt: Date; attempts: number };
  type OtpUpdate = {
    where: { codeHash: string; expiresAt?: { gt: Date }; attempts?: { lt: number } };
    data: Partial<Omit<OtpRecord, "attempts">> & { attempts?: number | { increment: number } };
  };

  function fixture() {
    let record: OtpRecord | undefined;
    const sendCode = jest.fn<Promise<void>, [string, string, string]>().mockResolvedValue(undefined);
    const createRefresh = jest.fn().mockResolvedValue({});
    const service = new AuthService({
      verificationCode: {
        findUnique: jest.fn(() => Promise.resolve(record && { ...record, id: "login-user-1", purpose: "LOGIN", user })),
        create: jest.fn(({ data }: { data: OtpRecord }) => { record = { ...data }; return Promise.resolve(data); }),
        updateMany: jest.fn(({ where, data }: OtpUpdate) => {
          if (!record || where.codeHash !== record.codeHash) return Promise.resolve({ count: 0 });
          if (where.expiresAt && (record.expiresAt <= where.expiresAt.gt || record.consumedAt ||
            record.attempts >= (where.attempts?.lt ?? Number.POSITIVE_INFINITY))) return Promise.resolve({ count: 0 });
          record = { ...record, ...data, attempts: typeof data.attempts === "number"
            ? data.attempts : record.attempts + (data.attempts?.increment ?? 0) };
          return Promise.resolve({ count: 1 });
        }),
      },
      refreshToken: { create: createRefresh },
      user: { update: jest.fn().mockResolvedValue({}) },
    } as never, { signAsync: jest.fn().mockResolvedValue("jwt") } as never,
    { getOrThrow: (key: string) => environment[key] } as never, { sendCode } as never);
    const begin = () => (service as unknown as {
      issueLoginOtp(account: typeof user): Promise<{ challenge: string; expiresInSeconds: number }>;
    }).issueLoginOtp(user);
    return { service, begin, sendCode, createRefresh, record: () => record! };
  }

  it("issues no session until a six-digit code is verified and rejects reuse", async () => {
    const { service, begin, sendCode, createRefresh, record } = fixture();
    const challenge = await begin();
    const code = sendCode.mock.calls[0][1];
    expect(code).toMatch(/^\d{6}$/);
    expect(challenge).not.toHaveProperty("code");
    expect(challenge.expiresInSeconds).toBe(300);
    expect(record().codeHash).toMatch(/^[a-f0-9-]+:[a-f0-9]{64}$/);
    expect(createRefresh).not.toHaveBeenCalled();
    await expect(service.verifyLoginOtp(challenge.challenge, code)).resolves.toHaveProperty("accessToken");
    await expect(service.verifyLoginOtp(challenge.challenge, code)).rejects.toThrow();
    expect(createRefresh).toHaveBeenCalledTimes(1);
  });

  it("enforces cooldown, replaces an old challenge and rejects expired or locked codes", async () => {
    const { service, begin, sendCode, record } = fixture();
    const first = await begin();
    await expect(service.resendLoginOtp(first.challenge)).rejects.toThrow();
    record().createdAt = new Date(Date.now() - 61_000);
    const second = await service.resendLoginOtp(first.challenge);
    const correct = sendCode.mock.calls[1][1];
    const wrong = correct === "000000" ? "000001" : "000000";
    await expect(service.verifyLoginOtp(first.challenge, correct)).rejects.toThrow();
    for (let attempt = 0; attempt < 5; attempt++) {
      await expect(service.verifyLoginOtp(second.challenge, wrong)).rejects.toThrow();
    }
    await expect(service.verifyLoginOtp(second.challenge, correct)).rejects.toThrow();
    record().attempts = 0;
    record().expiresAt = new Date(0);
    await expect(service.verifyLoginOtp(second.challenge, correct)).rejects.toThrow();
  });
});
