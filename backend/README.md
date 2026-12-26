# NestJS API

Versioned REST API for public content, leads, first-party analytics, content reports, authentication, admin CRUD and authorized R2 image uploads.

## Security defaults

- Strict DTO validation with unknown fields rejected.
- Helmet headers, CORS allowlist and global rate limiting.
- Short-lived JWT access token plus rotated refresh token in HttpOnly cookies.
- Argon2 password and refresh-token hashing.
- Private verification and consent records are never returned by public controllers.
- The API validates and optimizes uploads before sending them to a private R2 bucket. Existing Cloudinary references are retained for migration.

Run `pnpm prisma:generate`, `pnpm prisma:push`, `pnpm prisma:seed`, then `pnpm dev`.

## Run the three apps locally

Run dependency installation separately from each app directory using
`corepack pnpm install --no-frozen-lockfile`. Use Node.js 22 and a local
MongoDB replica set. Keep the environment files in their own app directories.

| Directory | Local command | Address |
| --- | --- | --- |
| Backend | `corepack pnpm prisma:generate`, then `corepack pnpm prisma:push` and `corepack pnpm dev` | http://localhost:4000/api/v1/health |
| Frontend | `corepack pnpm dev` | http://localhost:3000 |
| Admin | `corepack pnpm dev` | http://localhost:3001/login |

The previous workspace files are preserved in `workspace-support`.
Git metadata is in this backend directory and covers all three apps.
From the project directory, use `git -C backend status`.

## Authentication and image storage setup

Set the five independent session and OTP secrets from `.env.example` in the
backend environment. Use a randomly generated value of at least 32 characters
for each. Keep `COOKIE_DOMAIN` blank for localhost. For a split production
deployment, use the shared parent domain and HTTPS for the frontend, admin and
API. Set both allowed browser origins to their exact public origins.
Old sessions require a fresh login after switching to the new signing keys.

Advertiser password and Google sign-ins both send an email code before issuing
session cookies. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`,
`SMTP_USER`, `SMTP_PASS`, `SMTP_FROM_EMAIL` and `SMTP_FROM_NAME` with your
mail provider's SMTP host, port, account, password and authorized sender.
For Gmail, use an account app password where supported. Use implicit TLS on
port 465 or your provider's STARTTLS settings on port 587. Set `APP_URL` to the
public frontend origin so email clients can load the logo.

In Cloudflare Dashboard, open **Storage & databases → R2 → Overview**. Create
a private bucket and use **Manage R2 API Tokens** to create credentials with
**Object Read & Write** on that bucket only. Copy Account ID, Access Key ID,
Secret Access Key and Bucket Name into `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`,
`R2_SECRET_ACCESS_KEY` and `R2_BUCKET_NAME`. Keep the bucket private. Set
`R2_ENDPOINT` only when using a custom S3 endpoint. Set `MEDIA_API_URL` to the
browser-reachable API origin. Optionally route a public media hostname to the
same API and set `R2_PUBLIC_URL` to that origin for categories and banners.
Uploads are processed by the API and generate both WebP and thumbnail objects.
Append `?thumbnail=1` to the API media URL to request the thumbnail.

### Move existing Cloudinary images

Build the backend before running the migration. Supply an ignored env file for
the intended database and bucket, including `DATABASE_URL` and `MEDIA_API_URL`.
Use a new report filename for each dry run or apply. Back up the target database
and keep the report private because it contains original image references.

```powershell
node --env-file=.env.migration scripts/migrate-cloudinary-r2.cjs --dry-run .local/cloudinary-plan.jsonl
node --env-file=.env.migration scripts/migrate-cloudinary-r2.cjs --apply .local/cloudinary-applied.jsonl
node --env-file=.env.migration scripts/migrate-cloudinary-r2.cjs --rollback .local/cloudinary-applied.jsonl
```

Review the dry run before applying. The script migrates attached image assets,
payment proofs and category URLs. It verifies both R2 objects before changing
references and records the previous database values for rollback. Embedded
links, unlinked assets and videos appear as review items and keep their
existing URLs. Cloudinary originals stay available during migration and
rollback. Verify remaining review items before removing legacy Cloudinary
configuration and frontend image allowlists.
