// Postgres portable lokal (tanpa admin). Pemakaian: pnpm db:local start|stop|status
// Lokasi bisa diganti lewat PG_BIN dan PGDATA_DIR di .env.
import { spawnSync } from "node:child_process";
import path from "node:path";

try {
  process.loadEnvFile();
} catch {
  // .env opsional
}

const projectRoot = path.resolve(import.meta.dirname, "..");
const pgBin = process.env.PG_BIN ?? "C:/Claude-Projects/_tools/pgsql/bin";
const dataDir = process.env.PGDATA_DIR ?? path.resolve(projectRoot, "../pgdata");
const pgCtl = path.join(pgBin, process.platform === "win32" ? "pg_ctl.exe" : "pg_ctl");

const command = process.argv[2] ?? "status";
const argsByCommand = {
  start: ["start", "-D", dataDir, "-l", path.join(dataDir, "server.log"), "-o", "-p 5432 -c listen_addresses=localhost"],
  stop: ["stop", "-D", dataDir, "-m", "fast"],
  status: ["status", "-D", dataDir],
};

const args = argsByCommand[command];
if (!args) {
  console.error("Pemakaian: pnpm db:local start|stop|status");
  process.exit(1);
}

const result = spawnSync(pgCtl, args, { stdio: "inherit" });
process.exit(result.status ?? 1);
