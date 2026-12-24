#!/usr/bin/env node
// Starts the app on this computer and opens it in the browser.
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const HELP = `
Bulk Unsubscribe: see every subscription, and leave the ones you don't read.

  bulk-unsubscribe           Start the app and open it in your browser
  bulk-unsubscribe setup     The same, but add or replace your own Google key first

  --port <number>            Use another port (default 4870). Results are kept per port.
  --no-open                  Don't open the browser
  --version, --help
`;
// Not "localhost", whose cookies would be shared with other apps on this computer.
const HOST = "127.0.0.1";

const stop = (message) => {
  console.error(`\n${message}`);
  process.exit(1);
};

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 20 || (major === 20 && minor < 9)) {
  stop("This app needs Node.js 20.9 or newer. Get it at https://nodejs.org");
}

const root = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(import.meta.url);

let args;
try {
  args = parseArgs({
    allowPositionals: true,
    options: {
      port: { type: "string", default: "4870" },
      "no-open": { type: "boolean" },
      version: { type: "boolean", short: "v" },
      help: { type: "boolean", short: "h" },
    },
  });
} catch (error) {
  stop(`${error.message}\n${HELP}`);
}
const { values, positionals } = args;
if (values.help) {
  console.log(HELP);
  process.exit();
}
if (values.version) {
  console.log(require("../package.json").version);
  process.exit();
}
const setup = positionals[0] === "setup";
if (positionals.length > (setup ? 1 : 0)) stop(`Unknown command: ${positionals.join(" ")}\n${HELP}`);
const port = Number(values.port);
if (!Number.isInteger(port) || port < 1024 || port > 65535) stop("The port must be a number from 1024 to 65535.");
const url = `http://${HOST}:${port}`;

function openBrowser() {
  if (values["no-open"]) return;
  const [command, ...rest] =
    process.platform === "darwin" ? ["open"] : process.platform === "win32" ? ["cmd", "/c", "start", ""] : ["xdg-open"];
  const child = spawn(command, [...rest, url], { stdio: "ignore", detached: true });
  child.on("error", () => {}); // the address is printed too
  child.unref();
}

/** "app": already running. "other": something else has the port. */
async function whoAnswers() {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    return (await response.text()).includes("<title>Bulk Unsubscribe</title>") ? "app" : "other";
  } catch (error) {
    return error.cause?.code === "ECONNREFUSED" ? null : "other";
  }
}

const running = await whoAnswers();
if (running === "other") stop(`Port ${port} is used by another app. Try again with --port ${port + 1}`);
if (running === "app") {
  if (setup) stop("The app is already running. Stop it with Control+C, then run setup again.");
  console.log(`\nAlready running at ${url}`);
  openBrowser();
  process.exit();
}

// A copy of the code has to be built first. The published package already is.
if (existsSync(path.join(root, "src"))) {
  const newest = (item) => {
    const stat = statSync(item);
    if (!stat.isDirectory()) return stat.mtimeMs;
    return Math.max(stat.mtimeMs, ...readdirSync(item).map((name) => newest(path.join(item, name))));
  };
  const built = path.join(root, ".next", "BUILD_ID");
  const sources = ["src", "public", "next.config.ts", "package-lock.json"].map((name) => path.join(root, name));
  if (!existsSync(path.join(root, "node_modules", "next"))) stop("Run npm install in this folder first.");
  if (!existsSync(built) || Math.max(...sources.map(newest)) > statSync(built).mtimeMs) {
    console.log("\nGetting the app ready. This takes a moment…");
    const build = spawnSync(process.execPath, [require.resolve("next/dist/bin/next"), "build"], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    });
    if (build.status !== 0) stop(`The app couldn't be built.\n${build.stdout}${build.stderr}`);
  }
}

// Kept outside the app's folder, so updates don't lose it.
const home = process.env.BULK_UNSUBSCRIBE_HOME || path.join(homedir(), ".bulk-unsubscribe");
mkdirSync(home, { recursive: true, mode: 0o700 });
const cookieFile = path.join(home, "cookie-secret");
if (!existsSync(cookieFile)) writeFileSync(cookieFile, randomBytes(32).toString("base64url"), { mode: 0o600 });
chmodSync(cookieFile, 0o600);

const readKey = (file) => {
  try {
    const { id, secret } = JSON.parse(readFileSync(file, "utf8"));
    return id && secret ? { id, secret } : null;
  } catch {
    return null;
  }
};
const own = setup ? null : readKey(path.join(home, "google-key.json"));
const shared = own || setup ? null : readKey(path.join(root, "google-key.json"));
const key = own ?? shared;

const child = spawn(
  process.execPath,
  [require.resolve("next/dist/bin/next"), "start", "--hostname", HOST, "--port", String(port)],
  {
    cwd: root,
    stdio: ["ignore", "ignore", "inherit"],
    env: {
      ...process.env,
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      BULK_UNSUBSCRIBE_HOME: home,
      BULK_UNSUBSCRIBE_COOKIE_SECRET: readFileSync(cookieFile, "utf8").trim(),
      BULK_UNSUBSCRIBE_SHARED_KEY: shared ? "1" : "",
      // Empty rather than left out, so a .env.local file isn't used instead.
      GOOGLE_CLIENT_ID: key?.id ?? "",
      GOOGLE_CLIENT_SECRET: key?.secret ?? "",
    },
  },
);
let stopping = false;
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    stopping = true;
    child.kill("SIGTERM");
  });
}
child.on("exit", (code) => {
  if (!stopping) console.error("\nThe app stopped unexpectedly.");
  process.exit(stopping ? 0 : (code ?? 1));
});

const deadline = Date.now() + 60_000;
while ((await whoAnswers()) !== "app") {
  if (Date.now() > deadline) {
    child.kill();
    stop("The app didn't start in time. Please try again.");
  }
  await new Promise((resolve) => setTimeout(resolve, 200));
}
console.log(`
Bulk Unsubscribe is running at ${url}
${key ? "Sign in with Google in your browser." : "Follow the setup steps in your browser."}

Keep this window open while you use it. Press Control+C to stop.`);
openBrowser();
