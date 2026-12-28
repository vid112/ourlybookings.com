import "reflect-metadata";
import { PrismaService } from "./prisma/prisma.service";
import { purgeExpiredPosts } from "./prisma/post-trash";
import { ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { AppModule } from "./app.module";
import { NotificationsService } from "./modules/notifications/notifications.service";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { cors: false });
  const config = app.get(ConfigService);
  const isProduction = config.get("NODE_ENV") === "production";

  app.setGlobalPrefix("api/v1", { exclude: ["api/docs", "api/locations/states", "api/locations/cities/:stateCode"] });
  app.enableCors({
    origin: [config.getOrThrow<string>("FRONTEND_URL"), config.getOrThrow<string>("ADMIN_URL")],
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
  });
  app.use(
    helmet({
      contentSecurityPolicy: isProduction ? undefined : false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  app.use((request: import("express").Request, response: import("express").Response, next: import("express").NextFunction) => {
    if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return next();
    const admin = /^\/api\/v1\/(admin|auth\/admin)(\/|$)/.test(request.path);
    if (!request.path.startsWith("/api/v1/")) return next();
    const origin = request.get("origin");
    const allowed = config.getOrThrow<string>(admin ? "ADMIN_URL" : "FRONTEND_URL");
    if (origin === allowed) return next();
    response.status(403).json({ message: "Request origin is not allowed" });
  });
  app.use(cookieParser(config.getOrThrow<string>("COOKIE_SECRET")));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle("Ourly Bookings API")
    .setDescription("Versioned public, admin, analytics and media API")
    .setVersion("1.0")
    .addCookieAuth("ourly_admin_access").addCookieAuth("ourly_post_ad_access")
    .build();
  SwaggerModule.setup("api/docs", app, SwaggerModule.createDocument(app, swaggerConfig));

  app.get(NotificationsService).attach(app.getHttpServer());
  await app.listen(config.get<number>("PORT") ?? 4000, config.get<string>("HOST") ?? "0.0.0.0");
  let cleaning = false;
  const clean = async () => {
    if (cleaning) return;
    cleaning = true;
    try {
      await purgeExpiredPosts(app.get(PrismaService));
    } catch {
      console.error("Post trash cleanup failed; it will retry.");
    } finally {
      cleaning = false;
    }
  };
  setInterval(() => void clean(), 60_000).unref();
  void clean();
}

void bootstrap();
