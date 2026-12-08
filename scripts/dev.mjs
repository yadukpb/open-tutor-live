import { spawn } from "node:child_process";

const processes = [
  spawn(process.execPath, ["server/index.mjs"], { stdio: "inherit" }),
  spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "apps/web", "--config", "vite.config.ts", "--host", "127.0.0.1", "--port", "4317"],
    { stdio: "inherit" },
  ),
];

let exiting = false;
function shutdown(code = 0) {
  if (exiting) return;
  exiting = true;
  for (const child of processes) child.kill("SIGTERM");
  setTimeout(() => process.exit(code), 150).unref();
}

for (const child of processes) {
  child.on("error", (error) => {
    console.error(error.message);
    shutdown(1);
  });
  child.on("exit", (code) => {
    if (!exiting && code && code !== 0) shutdown(code);
  });
}
process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
