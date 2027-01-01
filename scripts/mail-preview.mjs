#!/usr/bin/env node
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, watch } from "node:fs";
import { createRequire } from "node:module";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { createMailPreview } from "./mail-preview.lib.mjs";
import { createMailSender } from "./mail-preview.send.mjs";

const HOST = "127.0.0.1";
const port = Number(process.env.MAIL_PREVIEW_PORT || 4050);
const sharedDir = fileURLToPath(new URL("../packages/shared/", import.meta.url));
const distDir = join(sharedDir, "dist");
const mailDir = join(distDir, "mail");
const require = createRequire(join(sharedDir, "package.json"));
const apiRequire = createRequire(new URL("../apps/api/package.json", import.meta.url));
const envFile = fileURLToPath(new URL("../.env", import.meta.url));
const fileEnv = existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")) : {};

function loadMail() {
  for (const key of Object.keys(require.cache)) {
    if (key.startsWith(distDir + sep)) delete require.cache[key];
  }
  return require(join(mailDir, "index.js"));
}

mkdirSync(mailDir, { recursive: true });

const sender = createMailSender(
  { nodemailer: apiRequire("nodemailer"), sharp: apiRequire("sharp") },
  { ...fileEnv, ...process.env },
);
const preview = createMailPreview(loadMail, sender);
let compiler;
let watcher;
let timer;

function shutdown(code = 0) {
  clearTimeout(timer);
  watcher?.close();
  compiler?.kill();
  preview.close();
  process.exit(code);
}

preview.server.on("error", (err) => {
  console.error(
    err.code === "EADDRINUSE"
      ? `Port ${port} is in use. Set MAIL_PREVIEW_PORT to another port.`
      : err.message,
  );
  shutdown(1);
});

preview.server.listen(port, HOST, () => {
  console.log(`Mail preview: http://localhost:${port}`);
  compiler = spawn(
    process.execPath,
    [require.resolve("typescript/bin/tsc"), "-p", "tsconfig.json", "--watch", "--preserveWatchOutput"],
    { cwd: sharedDir, stdio: "inherit", windowsHide: true },
  );
  compiler.on("exit", (code) => shutdown(code ?? 1));
  watcher = watch(mailDir, { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => preview.reload(), 150);
  });
});

process.on("SIGINT", () => shutdown());
process.on("SIGTERM", () => shutdown());
