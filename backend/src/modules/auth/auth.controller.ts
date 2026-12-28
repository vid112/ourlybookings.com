import { Body, BadRequestException, Controller, Get, Post, Req, Res, UseGuards } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiTags } from "@nestjs/swagger";
import { Throttle, minutes } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { AuthService } from "./auth.service";
import { AdminLoginDto, LoginDto } from "./dto/login.dto";
import { GoogleLoginDto } from "./dto/google-login.dto";
import { RegisterDto } from "./dto/register.dto";
import { AdminAuthGuard, AuthGuard } from "./auth.guard";
import type { AuthenticatedRequest } from "./auth.types";
import {
  RequestPasswordResetDto,
  ResendOtpDto,
  ResetPasswordDto,
  VerifyOtpDto,
} from "./dto/otp.dto";
import { sessionCookies, type SessionScope } from "./session-scope";
import { IsString, Matches, MaxLength } from "class-validator";
import { TurnstileService } from "./turnstile.service";

class LoginChallengeDto {
  @IsString()
  @MaxLength(150)
  @Matches(/^login-[a-zA-Z0-9_-]+:[a-f0-9-]{36}$/)
  challenge!: string;
}

class LoginCodeDto extends LoginChallengeDto {
  @Matches(/^\d{6}$/)
  code!: string;
}

@ApiTags("authentication")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
    private readonly turnstile: TurnstileService,
  ) {}

  @Post("register")
  @Throttle({ default: { limit: 3, ttl: minutes(10) } })
  async register(@Body() dto: RegisterDto, @Req() request: Request) {
    await this.turnstile.verify(dto.turnstileToken, request.ip);
    return this.auth.register(
      dto.firstName,
      dto.lastName,
      dto.email,
      dto.password,
      dto.mobile,
      dto.termsAccepted,
      dto.cityId,
    );
  }

  @Post("verify-otp")
  @Throttle({ default: { limit: 5, ttl: minutes(10) } })
  async verifyOtp(@Body() dto: VerifyOtpDto) {
    if (dto.purpose !== "REGISTRATION") throw new BadRequestException("Unsupported verification purpose");
    const user = await this.auth.verifyRegistration(dto.email, dto.code);
    return { verified: true, user };
  }

  @Post("resend-otp")
  @Throttle({ default: { limit: 3, ttl: minutes(10) } })
  resendOtp(@Body() dto: ResendOtpDto) {
    return this.auth.resendOtp(dto.email, dto.purpose);
  }

  @Post("forgot-password")
  @Throttle({ default: { limit: 3, ttl: minutes(10) } })
  forgotPassword(@Body() dto: RequestPasswordResetDto) {
    return this.auth.requestPasswordReset(dto.email);
  }

  @Post("reset-password")
  @Throttle({ default: { limit: 5, ttl: minutes(10) } })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto.email, dto.code, dto.password);
  }

  @Get("me")
  @UseGuards(AuthGuard)
  me(@Req() request: AuthenticatedRequest) {
    return { user: request.user };
  }

  @Get("admin/me")
  @UseGuards(AdminAuthGuard)
  adminMe(@Req() request: AuthenticatedRequest) {
    return { user: request.user };
  }

  @Post("login")
  @Throttle({ default: { limit: 5, ttl: minutes(5) } })
  async login(@Body() dto: LoginDto, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    await this.turnstile.verify(dto.turnstileToken, request.ip);
    const session = await this.auth.login(dto.email, dto.password, "post-ad", request.get("user-agent"));
    return this.writeCookies("post-ad", response, session);
  }

  @Post("google")
  @Throttle({ default: { limit: 5, ttl: minutes(5) } })
  async googleLogin(@Body() dto: GoogleLoginDto, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const session = await this.auth.loginWithGoogle(dto.credential, dto.termsAccepted, request.get("user-agent"));
    return this.writeCookies("post-ad", response, session);
  }

  @Post("login/resend")
  @Throttle({ default: { limit: 5, ttl: minutes(5) } })
  resendLogin(@Body() dto: LoginChallengeDto) {
    return this.auth.resendLoginOtp(dto.challenge);
  }

  @Post("login/verify")
  @Throttle({ default: { limit: 15, ttl: minutes(5) } })
  async verifyLogin(@Body() dto: LoginCodeDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const session = await this.auth.verifyLoginOtp(dto.challenge, dto.code, req.get("user-agent"));
    return this.writeCookies("post-ad", res, session);
  }

  @Post("admin/login")
  @Throttle({ default: { limit: 5, ttl: minutes(5) } })
  async adminLogin(@Body() dto: AdminLoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const session = await this.auth.login(dto.username, dto.password, "admin", req.get("user-agent"));
    if (!("accessToken" in session)) throw new BadRequestException("Invalid admin session");
    return this.writeCookies("admin", res, session);
  }

  @Post("refresh")
  refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.refreshSession("post-ad", req, res);
  }

  @Post("admin/refresh")
  refreshAdmin(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.refreshSession("admin", req, res);
  }

  @Post("logout")
  logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.endSession("post-ad", req, res);
  }

  @Post("admin/logout")
  logoutAdmin(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.endSession("admin", req, res);
  }

  private async refreshSession(scope: SessionScope, req: Request, res: Response) {
    const session = await this.auth.refresh((req.cookies?.[sessionCookies(scope).refresh] as string | undefined) ?? "", scope, req.get("user-agent"));
    return this.writeCookies(scope, res, session);
  }

  private async endSession(scope: SessionScope, req: Request, res: Response) {
    const names = sessionCookies(scope);
    await this.auth.logout(scope, req.cookies?.[names.refresh] as string | undefined);
    res.clearCookie(names.access, { ...this.cookieOptions(), path: "/" });
    res.clearCookie(names.refresh, { ...this.cookieOptions(), path: this.refreshPath(scope) });
    return { ok: true };
  }

  private writeCookies(scope: SessionScope, res: Response, session: Awaited<ReturnType<AuthService["refresh"]>>) {
    const names = sessionCookies(scope);
    res.cookie(names.access, session.accessToken, { ...this.cookieOptions(), path: "/", maxAge: session.accessAge * 1000 });
    res.cookie(names.refresh, session.refreshToken, {
      ...this.cookieOptions(), path: this.refreshPath(scope), maxAge: session.refreshAge * 1000,
    });
    return { user: session.user };
  }

  private refreshPath(scope: SessionScope) {
    return scope === "admin" ? "/" : "/api/v1/auth";
  }

  private cookieOptions() {
    const isProduction = this.config.get("NODE_ENV") === "production";
    return {
      httpOnly: true, secure: isProduction,
      sameSite: "lax" as const, domain: isProduction ? this.config.get<string>("COOKIE_DOMAIN") || undefined : undefined,
    };
  }
}
