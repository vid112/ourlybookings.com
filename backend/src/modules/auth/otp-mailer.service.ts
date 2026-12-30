import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";

@Injectable()
export class OtpMailerService {
  constructor(private readonly config: ConfigService) {}

  private mailTransport() {
    const host = this.config.get<string>("SMTP_HOST")?.trim();
    const user = this.config.get<string>("SMTP_USER")?.trim();
    const pass = this.config.get<string>("SMTP_PASS") || this.config.get<string>("SMTP_PASSWORD");
    const port = this.config.get<number>("SMTP_PORT") ?? 465;
    const from = this.config.get<string>("SMTP_FROM_EMAIL") || this.config.get<string>("SMTP_FROM") || user;
    if (!host || !user || !pass || !from) {
      throw new ServiceUnavailableException("Email service is not configured");
    }
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: (this.config.get<string>("SMTP_SECURE") ?? String(port === 465)) === "true",
      connectionTimeout: 10000,
      socketTimeout: 15000,
      auth: { user, pass },
    });
    return { transporter, from };
  }

  async sendNotification(email: string, subject: string, text: string) {
    const { transporter, from } = this.mailTransport();
    const result = await transporter.sendMail({
      from: { name: this.config.get<string>("SMTP_FROM_NAME") || "Ourly Bookings", address: from },
      to: email,
      subject,
      text,
    });
    if (!result.accepted.length) throw new ServiceUnavailableException("Email delivery was refused");
  }

  async sendCode(email: string, code: string, purpose: "REGISTRATION" | "PASSWORD_RESET" | "LOGIN") {
    const { transporter, from } = this.mailTransport();
    let logo: Buffer;
    try {
      logo = await readFile(path.resolve(__dirname, "../../assets/email-logo.png"));
    } catch {
      throw new ServiceUnavailableException("Email branding asset is unavailable");
    }
    const attachments = [{ filename: "ourly-bookings.png", content: logo,
      contentType: "image/png", cid: "ourly-logo", contentDisposition: "inline" as const }];
    const header = `<div style="background:#fff;padding:12px 14px;border-radius:6px;border:1px solid #eee"><img src="cid:ourly-logo" alt="Ourly Bookings" width="200" height="52" style="display:block;width:200px;height:auto;max-width:100%"><div style="font-size:15px;font-weight:700;color:#be0015;margin-top:4px">Ourly Bookings</div></div>`;
    const isRegistration = purpose === "REGISTRATION";
    if (purpose === "LOGIN") {
      const expiry = this.config.getOrThrow<number>("OTP_EXPIRY_MINUTES");
      const text = `Hello,\n\nYour verification code to sign in to Ourly Bookings is:\n\n${code}\n\nThis code expires in ${expiry} minutes.\nDo not share this code with anyone.\nIf you did not request this code, please ignore this email.\n\nTeam Ourly Bookings`;
      try {
        await transporter.sendMail({
          from: { name: this.config.get<string>("SMTP_FROM_NAME") || "Ourly Bookings", address: from },
          to: email,
          subject: "Your Ourly Bookings Login OTP",
          text,
          attachments,
          html: `<div style="font-family:Arial,sans-serif;max-width:540px;margin:auto;border:1px solid #e5e5e7;padding:28px;color:#111">${header}<p>Hello,</p><p>Your verification code to sign in to Ourly Bookings is:</p><p style="background:#be0015;color:white;font-size:30px;letter-spacing:8px;padding:14px;text-align:center">${code}</p><p>This code expires in ${expiry} minutes.</p><p>Do not share this code with anyone.</p><p>If you did not request this code, please ignore this email.</p><p>Team Ourly Bookings</p></div>`,
        });
      } catch {
        throw new ServiceUnavailableException("The verification email could not be sent. Please try again.");
      }
      return;
    }
    await transporter.sendMail({
      from: `Ourly Bookings <${from}>`,
      attachments,
      to: email,
      subject: isRegistration ? "Verify your Ourly Bookings account" : "Reset your Ourly Bookings password",
      text: `Your Ourly Bookings verification code is ${code}. It expires in 10 minutes. Do not share this code.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:28px;background:#101624;color:#f8f8fa;border-radius:18px">${header}<p>${isRegistration ? "Complete your advertiser registration" : "Use this code to reset your password"}:</p><div style="font-size:34px;font-weight:700;letter-spacing:10px;margin:24px 0;color:#ffffff">${code}</div><p style="color:#a9b0c3">This code expires in 10 minutes. Never share it with anyone.</p></div>`,
    });
  }
}
