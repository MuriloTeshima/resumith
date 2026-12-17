import type { NextConfig } from "next";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");
// The same .env file serves the web app and the command line.
const env = resolve(root, ".env");
if (existsSync(env)) process.loadEnvFile(env);

const dev = process.env.NODE_ENV !== "production";
const csp = [
  "default-src 'self'",
  // Next.js adds inline scripts to its pages.
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "frame-src blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

export default {
  turbopack: { root },
  transpilePackages: ["@resumith/core", "@resumith/documents", "@resumith/llm", "@resumith/templates"],
  serverExternalPackages: ["@anthropic-ai/sdk", "@react-pdf/renderer", "unpdf", "mammoth"],
  poweredByHeader: false,
  devIndicators: false,
  // `pnpm typecheck` covers the whole workspace.
  typescript: { ignoreBuildErrors: true },
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: csp },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "no-referrer" },
      ],
    },
  ],
} satisfies NextConfig;
