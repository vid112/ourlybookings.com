import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { AuthController } from "./auth.controller";
import { AdminAuthGuard, AuthGuard } from "./auth.guard";
import { AuthService } from "./auth.service";
import { RolesGuard } from "./roles.guard";
import { OtpMailerService } from "./otp-mailer.service";
import { TurnstileService } from "./turnstile.service";

@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController],
  providers: [AuthService, AdminAuthGuard, AuthGuard, RolesGuard, OtpMailerService, TurnstileService],
  exports: [OtpMailerService, AuthService, AdminAuthGuard, AuthGuard, RolesGuard, JwtModule, TurnstileService],
})
export class AuthModule {}
