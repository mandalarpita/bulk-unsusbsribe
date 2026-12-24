// Starts the app on this computer only, with Next.js telemetry off.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 20 || (major === 20 && minor < 9)) {
  console.error("This app needs Node.js 20.9 or newer. Get it at https://nodejs.org");
  process.exit(1);
}

const command = process.argv[2] === "start" ? "start" : "dev";
const port = process.env.PORT || "3000";
const nextBin = createRequire(import.meta.url).resolve("next/dist/bin/next");

const child = spawn(
  process.execPath,
  // "localhost" keeps other devices on your network out.
  [nextBin, command, "--hostname", "localhost", "--port", port],
  { stdio: "inherit", env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" } },
);

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}

child.on("exit", (code) => {
  if (code === 1) {
    console.error(
      `\nIf port ${port} is already in use, close the other app and try again.` +
        "\nGoogle sign-in only works on the address you registered with Google.",
    );
  }
  process.exit(code ?? 0);
});
