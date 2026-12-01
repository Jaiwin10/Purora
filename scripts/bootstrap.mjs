#!/usr/bin/env node
// One-command local setup: install, run tests, start emulators, seed demo data, start Command.
//   pnpm bootstrap            → everything against local Firebase emulators (no accounts needed)
import { execSync, spawn } from "node:child_process";
import { existsSync, copyFileSync } from "node:fs";

const run = (cmd, env = {}) => execSync(cmd, { stdio: "inherit", env: { ...process.env, ...env } });
const EMU = { FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099", FIREBASE_PROJECT_ID: "demo-purora", SEED_DEMO_PASSWORD: process.env.SEED_DEMO_PASSWORD ?? "PuroraDemo#2026" };

console.log("\n▸ Installing dependencies");
run("pnpm install");
console.log("\n▸ Domain unit tests");
run("pnpm --filter @purora/domain test");
if (!existsSync("apps/command/.env.local")) {
  copyFileSync("apps/command/.env.emulators", "apps/command/.env.local");
  console.log("▸ Created apps/command/.env.local for the emulators");
}
console.log("\n▸ Starting Firebase emulators (Auth + Firestore)");
const emu = spawn("npx", ["firebase", "emulators:start", "--only", "auth,firestore", "--project", "demo-purora"], { stdio: "ignore", detached: true });
emu.unref();
await new Promise((r) => setTimeout(r, 12000));
console.log("\n▸ Seeding demo catalogue, accounts and records");
run("pnpm --filter @purora/scripts seed", EMU);
console.log("\n▸ Starting PURORA Command on http://localhost:3000 (Ctrl+C to stop)");
console.log(`   Admin login: admin@purora.demo / ${EMU.SEED_DEMO_PASSWORD}\n`);
run("pnpm --filter command dev");
