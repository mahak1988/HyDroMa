// Container entrypoint (ADR-0016): starts the real API and the unified host
// inside one container. If either process dies unexpectedly, the entrypoint
// exits so the platform's restart policy replaces the whole machine.
//
// Port contract: the unified host proxies /api/* to the HARDCODED upstream
// 127.0.0.1:8000 (scripts/unified-serve.mjs), so the API must always bind
// 8000 — even when the platform PORT (host port, e.g. Fly's injected PORT)
// is different. Verified locally on 2026-12-03: without this override the
// API inherits PORT=5180, collides with the host and the container 502s.
import { spawn } from "node:child_process";

const HOST_PORT = process.env.PORT ?? "5180";
const API_PORT = "8000";

const start = (file, port) =>
  spawn("node", [file], { stdio: "inherit", env: { ...process.env, PORT: port } });

const api = start("services/api/src/server.mjs", API_PORT);
const host = start("scripts/unified-serve.mjs", HOST_PORT);

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  api.kill(signal);
  host.kill(signal);
}
for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => shutdown(signal));

api.on("exit", (code) => process.exit(code ?? 0));
host.on("exit", (code) => process.exit(shuttingDown ? (code ?? 0) : 1));
