import type { NextConfig } from "next";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(projectRoot, "..");
const turbopackRoot = existsSync(path.join(workspaceRoot, "pnpm-workspace.yaml")) ? workspaceRoot : projectRoot;

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL ?? (
      process.env.NODE_ENV === "production"
        ? "https://api.ourlybookings.com/api/v1"
        : "http://localhost:4000/api/v1"
    ),
  },
  poweredByHeader: false,
  turbopack: { root: turbopackRoot },
};
export default nextConfig;
