import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { hash, verify } from "argon2";
import { createHash, createHmac, randomInt, randomUUID, timingSafeEqual } from "crypto";
import { OAuth2Client, type TokenPayload } from "google-auth-library";
import { requireActiveIndiaCity } from "../locations/location-catalog";
import { PrismaService } from "../../prisma/prisma.service";
import type { AccessPayload, RefreshPayload } from "./auth.types";
import { hasScopeRole, issuer, sessionKey, type SessionScope } from "./session-scope";
import { OtpMailerService } from "./otp-mailer.service";

const refreshTokenDigest = (token: string) => createHash("sha256").update(token).digest("hex");

const verifyRefreshToken = async (storedHash: string, token: string) => {
  // Tokens issued before the SHA-256 migration used Argon2. Keep them valid
  // until their normal seven-day expiry, while avoiding Argon2 for new tokens.
  if (storedHash.startsWith("$argon2")) return verify(storedHash, token);

  const actual = Buffer.from(refreshTokenDigest(token), "hex");
  const expected = Buffer.from(storedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};

@Injectable()
export class AuthService {
  private readonly google = new OAuth2Client();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly mailer: OtpMailerService,
  ) {}

  async register(
    firstName: string,
    lastName: string,
    email: string,
    password: string,
    mobile: string | undefined,
    termsAccepted: boolean,
    cityId?: string,
  ) {
    if (!termsAccepted) throw new BadRequestException("Terms and privacy consent are required");
    const normalizedEmail = email.trim().toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email: normalizedEmail } })) {
      throw new ConflictException("An account already exists for this email");
    }
    if (cityId) await requireActiveIndiaCity(this.prisma, cityId);
    const advertiserRole = await this.prisma.role.upsert({
      where: { name: "Advertiser" },
      update: {},
      create: { name: "Advertiser", description: "Can create and manage own advertisements" },
    });
    const user = await this.prisma.user.create({
      data: {
        email: normalizedEmail,
        displayName: `${firstName.trim()} ${lastName.trim()}`.trim(),
        mobile: mobile?.trim(),
        ...(cityId ? { city: { connect: { id: cityId } } } : {}),
        passwordHash: await hash(password),
        accountStatus: "UNVERIFIED",
        termsAcceptedAt: new Date(),
        roles: { create: { roleId: advertiserRole.id } },
      },
    });
    try {
      await this.issueOtp(user.id, user.email, "REGISTRATION", true);
    } catch (error) {
      await this.prisma.user.delete({ where: { id: user.id } });
      throw error;
    }
    return {
      verificationRequired: true,
      email: user.email,
      expiresInSeconds: 600,
      resendAfterSeconds: 60,
    };
  }

  async verifyRegistration(email: string, code: string) {
    const user = await this.verifyOtp(email, code, "REGISTRATION");
    const activated = await this.prisma.user.update({
      where: { id: user.id },
      data: { emailVerifiedAt: new Date(), accountStatus: "ACTIVE" },
      include: { roles: { include: { role: true } } },
    });
    return {
      id: activated.id,
      email: activated.email,
      displayName: activated.displayName,
      roles: activated.roles.map(({ role }) => role.name),
    };
  }

  async resendOtp(email: string, purpose: "REGISTRATION" | "PASSWORD_RESET") {
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
    if (!user || user.accountStatus === "BLOCKED") return { sent: true, resendAfterSeconds: 60 };
    if (purpose === "REGISTRATION" && user.accountStatus === "ACTIVE") {
      throw new BadRequestException("Account is already verified");
    }
    await this.issueOtp(user.id, user.email, purpose);
    return { sent: true, resendAfterSeconds: 60 };
  }

  async requestPasswordReset(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
    if (user && user.accountStatus === "ACTIVE" && user.isActive) {
      await this.issueOtp(user.id, user.email, "PASSWORD_RESET", true);
    }
    return { sent: true, resendAfterSeconds: 60 };
  }

  async resetPassword(email: string, code: string, password: string) {
    const user = await this.verifyOtp(email, code, "PASSWORD_RESET");
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await hash(password) },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: user.id, AND: [{ OR: [{ revokedAt: null }, { revokedAt: { isSet: false } }] }] },
        data: { revokedAt: new Date() },
      }),
    ]);
    return { reset: true };
  }

  async login(email: string, password: string, scope: SessionScope, userAgent?: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.prisma.user.findFirst({
      where: scope === "admin" ? { OR: [{ email: normalizedEmail }, { username: normalizedEmail }] } : { email: normalizedEmail },
      include: { roles: { include: { role: true } } },
    });
    if (
      !user ||
      !user.isActive ||
      user.accountStatus === "BLOCKED" ||
      !(await verify(user.passwordHash, password))
    ) {
      throw new UnauthorizedException("Email or password is incorrect");
    }
    if (user.accountStatus === "UNVERIFIED") {
      throw new ForbiddenException("Email verification is required before login");
    }
    const roles = user.roles.map(({ role }) => role.name);
    if (!hasScopeRole(scope, roles)) throw new UnauthorizedException("Account cannot access this portal");
    return this.createSession(user, roles, scope, userAgent, true);
  }

  async loginWithGoogle(credential: string, termsAccepted: boolean, userAgent?: string) {
    const clientId = this.config.get<string>("GOOGLE_CLIENT_ID");
    if (!clientId) {
      throw new ServiceUnavailableException("Google sign-in is not configured");
    }

    let payload: TokenPayload | undefined;
    try {
      const ticket = await this.google.verifyIdToken({ idToken: credential, audience: clientId });
      payload = ticket.getPayload();
    } catch {
      throw new UnauthorizedException("Google sign-in could not be verified");
    }
    if (!payload?.sub || !payload.email || !payload.email_verified) {
      throw new UnauthorizedException("Google account email is not verified");
    }

    const normalizedEmail = payload.email.trim().toLowerCase();
    let user = await this.prisma.user.findFirst({
      where: { googleSubject: payload.sub },
      include: { roles: { include: { role: true } } },
    });
    if (!user) {
      user = await this.prisma.user.findUnique({
        where: { email: normalizedEmail },
        include: { roles: { include: { role: true } } },
      });
    }

    if (!user) {
      if (!termsAccepted) {
        throw new BadRequestException(
          "Confirm that you are 18+ and accept the terms before continuing with Google",
        );
      }
      const advertiserRole = await this.prisma.role.upsert({
        where: { name: "Advertiser" },
        update: {},
        create: { name: "Advertiser", description: "Can create and manage own advertisements" },
      });
      user = await this.prisma.user.create({
        data: {
          email: normalizedEmail,
          googleSubject: payload.sub,
          displayName: payload.name?.trim() || normalizedEmail.split("@")[0] || "Advertiser",
          passwordHash: await hash(`${randomUUID()}${randomUUID()}`),
          emailVerifiedAt: new Date(),
          termsAcceptedAt: new Date(),
          accountStatus: "ACTIVE",
          roles: { create: { roleId: advertiserRole.id } },
        },
        include: { roles: { include: { role: true } } },
      });
    } else {
      if (!user.isActive || user.accountStatus === "BLOCKED") {
        throw new UnauthorizedException("Account is unavailable");
      }
      if (user.googleSubject && user.googleSubject !== payload.sub) {
        throw new UnauthorizedException("Google account does not match this user");
      }
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          googleSubject: payload.sub,
          emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
          accountStatus: "ACTIVE",
          ...(!user.termsAcceptedAt && termsAccepted ? { termsAcceptedAt: new Date() } : {}),
        },
        include: { roles: { include: { role: true } } },
      });
    }

    if (!hasScopeRole("post-ad", user.roles.map(({ role }) => role.name)))
      throw new UnauthorizedException("Account cannot access this portal");
    return this.createSession(user, user.roles.map(({ role }) => role.name), "post-ad", userAgent, true);
  }

  async readAccess(scope: SessionScope, token?: string) {
    if (!token) return undefined;
    try {
      const payload = await this.jwt.verifyAsync<AccessPayload>(token, {
        secret: this.config.getOrThrow<string>(sessionKey(scope, "JWT_SECRET")),
        issuer, audience: scope, algorithms: ["HS256"],
      });
      if (payload.type === "access" && hasScopeRole(scope, payload.roles)) return payload;
    } catch {
      return undefined;
    }
  }

  async refresh(refreshToken: string, scope: SessionScope, userAgent?: string) {
    let payload: RefreshPayload;
    try {
      payload = await this.jwt.verifyAsync<RefreshPayload>(refreshToken, {
        secret: this.config.getOrThrow<string>(sessionKey(scope, "REFRESH_SECRET")),
        issuer, audience: scope, algorithms: ["HS256"],
      });
    } catch {
      throw new UnauthorizedException("Refresh token is invalid or expired");
    }
    if (payload.type !== "refresh") throw new UnauthorizedException("Invalid refresh token");
    const stored = await this.prisma.refreshToken.findUnique({ where: { id: payload.jti } });
    if (
      !stored || stored.userId !== payload.sub || stored.familyId !== payload.familyId ||
      stored.revokedAt ||
      stored.expiresAt <= new Date() ||
      !(await verifyRefreshToken(stored.tokenHash, refreshToken))
    ) {
      throw new UnauthorizedException("Refresh token cannot be reused");
    }
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: { roles: { include: { role: true } } },
    });
    if (!user || !user.isActive || user.accountStatus !== "ACTIVE")
      throw new UnauthorizedException("Account is unavailable");

    const roles = user.roles.map(({ role }) => role.name);
    if (!hasScopeRole(scope, roles)) throw new UnauthorizedException("Account cannot access this portal");
    const nextId = randomUUID();
    return this.prisma.$transaction(async (db) => {
      const claimed = await db.refreshToken.updateMany({
        where: { id: stored.id, OR: [{ revokedAt: null }, { revokedAt: { isSet: false } }] },
        data: { revokedAt: new Date(), replacedBy: nextId },
      });
      if (!claimed.count) throw new UnauthorizedException("Refresh token cannot be reused");
      return this.createSession(user, roles, scope, userAgent, false, payload.familyId, nextId, db);
    });
  }

  async logout(scope: SessionScope, refreshToken?: string) {
    if (!refreshToken) return;
    try {
      const payload = await this.jwt.verifyAsync<RefreshPayload>(refreshToken, {
        secret: this.config.getOrThrow<string>(sessionKey(scope, "REFRESH_SECRET")),
        issuer, audience: scope, algorithms: ["HS256"],
        ignoreExpiration: true,
      });
      await this.prisma.refreshToken.updateMany({
        where: { familyId: payload.familyId, userId: payload.sub, AND: [{ OR: [{ revokedAt: null }, { revokedAt: { isSet: false } }] }] },
        data: { revokedAt: new Date() },
      });
    } catch {
      return;
    }
  }

  private loginOtpDigest(nonce: string, code: string) {
    return createHmac("sha256", this.config.getOrThrow<string>("OTP_SECRET"))
      .update(nonce).update(":").update(code).digest("hex");
  }

  private async issueLoginOtp(user: { id: string; email: string }, reuseChallenge = true) {
    const id = `login-${user.id}`;
    const now = new Date();
    const resend = this.config.getOrThrow<number>("OTP_RESEND_SECONDS");
    const expiry = this.config.getOrThrow<number>("OTP_EXPIRY_MINUTES") * 60;
    const previous = await this.prisma.verificationCode.findUnique({ where: { id } });
    if (previous && now.getTime() - previous.createdAt.getTime() < resend * 1000) {
      if (reuseChallenge && !previous.consumedAt && previous.expiresAt > now &&
          previous.attempts < this.config.getOrThrow<number>("OTP_MAX_ATTEMPTS")) {
        return {
          email: user.email,
          challenge: `${id}:${previous.codeHash.split(":")[0]}`,
          expiresInSeconds: Math.ceil((previous.expiresAt.getTime() - now.getTime()) / 1000),
          resendAfterSeconds: Math.ceil(resend - (now.getTime() - previous.createdAt.getTime()) / 1000),
        };
      }
      throw new HttpException("Please wait 60 seconds before requesting another code", HttpStatus.TOO_MANY_REQUESTS);
    }

    const nonce = randomUUID();
    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
    const data = {
      createdAt: now, expiresAt: new Date(now.getTime() + expiry * 1000),
      consumedAt: null, attempts: 0, codeHash: `${nonce}:${this.loginOtpDigest(nonce, code)}`,
    };
    try {
      if (previous) {
        const result = await this.prisma.verificationCode.updateMany({
          where: { id, codeHash: previous.codeHash }, data,
        });
        if (!result.count) throw new HttpException("Please wait before requesting another code", 429);
      } else {
        await this.prisma.verificationCode.create({
          data: { ...data, id, userId: user.id, purpose: "LOGIN" },
        });
      }
    } catch (error) {
      if (typeof error === "object" && error && "code" in error && error.code === "P2002")
        throw new HttpException("Please wait before requesting another code", 429);
      throw error;
    }
    try {
      await this.mailer.sendCode(user.email, code, "LOGIN");
    } catch (error) {
      await this.prisma.verificationCode.updateMany({
        where: { id, codeHash: data.codeHash }, data: { consumedAt: new Date() },
      });
      throw error;
    }
    return { email: user.email, challenge: `${id}:${nonce}`, expiresInSeconds: expiry, resendAfterSeconds: resend };
  }

  private async readLoginChallenge(challenge: string) {
    const [id, nonce] = challenge.split(":");
    const record = await this.prisma.verificationCode.findUnique({
      where: { id }, include: { user: { include: { roles: { include: { role: true } } } } },
    });
    if (!nonce || !record || record.purpose !== "LOGIN" || record.consumedAt ||
        !record.codeHash.startsWith(`${nonce}:`) || !record.user.isActive ||
        record.user.accountStatus !== "ACTIVE" ||
        !hasScopeRole("post-ad", record.user.roles.map(({ role }) => role.name))) {
      throw new BadRequestException("Verification challenge is invalid. Sign in again.");
    }
    return { record, nonce };
  }

  async resendLoginOtp(challenge: string) {
    const { record } = await this.readLoginChallenge(challenge);
    return this.issueLoginOtp(record.user, false);
  }

  async verifyLoginOtp(challenge: string, code: string, userAgent?: string) {
    const { record, nonce } = await this.readLoginChallenge(challenge);
    const maxAttempts = this.config.getOrThrow<number>("OTP_MAX_ATTEMPTS");
    const now = new Date();
    const expected = Buffer.from(record.codeHash.split(":")[1], "hex");
    const actual = Buffer.from(this.loginOtpDigest(nonce, code), "hex");
    const valid = expected.length === actual.length && timingSafeEqual(expected, actual);
    const result = await this.prisma.verificationCode.updateMany({
      where: {
        id: record.id, codeHash: record.codeHash, consumedAt: null,
        expiresAt: { gt: now }, attempts: { lt: maxAttempts },
      },
      data: { attempts: { increment: 1 }, ...(valid ? { consumedAt: now } : {}) },
    });
    if (!result.count || !valid) throw new BadRequestException("Verification code is invalid or expired");
    return this.createSession(record.user, record.user.roles.map(({ role }) => role.name), "post-ad", userAgent, true);
  }

  private async issueOtp(
    userId: string,
    email: string,
    purpose: "REGISTRATION" | "PASSWORD_RESET",
    skipCooldown = false,
  ) {
    const latest = await this.prisma.verificationCode.findFirst({
      where: { userId, purpose },
      orderBy: { createdAt: "desc" },
    });
    if (!skipCooldown && latest && latest.createdAt > new Date(Date.now() - 60_000)) {
      throw new HttpException(
        "Please wait 60 seconds before requesting another code",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const code = randomInt(100000, 1000000).toString();
    await this.prisma.$transaction([
      this.prisma.verificationCode.updateMany({
        where: { userId, purpose, AND: [{ OR: [{ consumedAt: null }, { consumedAt: { isSet: false } }] }] },
        data: { consumedAt: new Date() },
      }),
      this.prisma.verificationCode.create({
        data: {
          userId,
          purpose,
          codeHash: await hash(code),
          expiresAt: new Date(Date.now() + 10 * 60_000),
        },
      }),
    ]);
    await this.mailer.sendCode(email, code, purpose);
  }

  private async verifyOtp(email: string, code: string, purpose: "REGISTRATION" | "PASSWORD_RESET") {
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
    if (!user || user.accountStatus === "BLOCKED")
      throw new BadRequestException("Verification code is invalid or expired");
    const record = await this.prisma.verificationCode.findFirst({
      where: { userId: user.id, purpose, AND: [{ OR: [{ consumedAt: null }, { consumedAt: { isSet: false } }] }] },
      orderBy: { createdAt: "desc" },
    });
    if (!record || record.expiresAt <= new Date() || record.attempts >= 5) {
      throw new BadRequestException("Verification code is invalid or expired");
    }
    const valid = await verify(record.codeHash, code);
    await this.prisma.verificationCode.update({
      where: { id: record.id },
      data: {
        attempts: { increment: 1 },
        ...(!valid && record.attempts + 1 >= 5 ? { consumedAt: new Date() } : {}),
      },
    });
    if (!valid) throw new BadRequestException("Verification code is invalid or expired");
    await this.prisma.verificationCode.update({
      where: { id: record.id },
      data: { consumedAt: new Date() },
    });
    return user;
  }

  private async createSession(
    user: { id: string; email: string; displayName: string },
    roles: string[],
    scope: SessionScope,
    userAgent?: string,
    recordLogin = false,
    familyId: string = randomUUID(),
    tokenId: string = randomUUID(),
    db: Pick<PrismaService, "refreshToken" | "user"> = this.prisma,
  ) {
    const accessAge = this.config.getOrThrow<number>(sessionKey(scope, "ACCESS_TOKEN_EXPIRY"));
    const refreshAge = this.config.getOrThrow<number>(sessionKey(scope, "REFRESH_TOKEN_EXPIRY"));
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, email: user.email, roles, type: "access" },
      { secret: this.config.getOrThrow<string>(sessionKey(scope, "JWT_SECRET")), expiresIn: accessAge, issuer, audience: scope },
    );
    const refreshToken = await this.jwt.signAsync(
      { sub: user.id, jti: tokenId, familyId, type: "refresh" },
      { secret: this.config.getOrThrow<string>(sessionKey(scope, "REFRESH_SECRET")),
        issuer, audience: scope, expiresIn: refreshAge },
    );
    const createRefreshToken = db.refreshToken.create({
      data: {
        id: tokenId,
        userId: user.id,
        tokenHash: refreshTokenDigest(refreshToken),
        familyId,
        expiresAt: new Date(Date.now() + refreshAge * 1000),
        userAgent: userAgent?.slice(0, 500),
      },
    });
    if (recordLogin) {
      await Promise.all([
        createRefreshToken,
        db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }),
      ]);
    } else {
      await createRefreshToken;
    }
    return {
      accessToken,
      refreshToken,
      accessAge,
      refreshAge,
      user: { id: user.id, email: user.email, displayName: user.displayName, roles },
    };
  }
}
