import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import type { Request } from "express";
import type { AccessPayload, AuthenticatedRequest } from "./auth.types";
import { hasScopeRole, issuer, sessionCookies, sessionKey, type SessionScope } from "./session-scope";

@Injectable()
export class AuthGuard implements CanActivate {
  protected readonly scope: SessionScope = "post-ad";

  constructor(private readonly jwt: JwtService, private readonly config: ConfigService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request>();
    const token = request.cookies?.[sessionCookies(this.scope).access] as string | undefined;
    if (!token) throw new UnauthorizedException("Authentication required");
    try {
      const payload = await this.jwt.verifyAsync<AccessPayload>(token, {
        secret: this.config.getOrThrow<string>(sessionKey(this.scope, "JWT_SECRET")),
        algorithms: ["HS256"],
        issuer,
        audience: this.scope,
      });
      if (payload.type !== "access" || !hasScopeRole(this.scope, payload.roles))
        throw new Error("Invalid session");
      (request as AuthenticatedRequest).user = {
        id: payload.sub, email: payload.email, roles: payload.roles,
      };
      return true;
    } catch {
      throw new UnauthorizedException("Access token is invalid or expired");
    }
  }
}

@Injectable()
export class AdminAuthGuard extends AuthGuard {
  protected readonly scope = "admin" as const;
}
