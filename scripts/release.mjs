// Makes the package for npm in release/. It publishes nothing.
//
// To build in a shared Google key, save it as release-key.json ({ "id": "…", "secret": "…" }).
// Git ignores that file: Google doesn't allow keys in open source code.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url)).replace(/[\\/]$/, "");
const out = path.join(root, "release");
const stop = (message) => {
  console.error(`\n${message}`);
  process.exit(1);
};

const next = path.join(root, "node_modules", "next", "dist", "bin", "next");
if (spawnSync(process.execPath, [next, "build"], { cwd: root, stdio: "inherit" }).status !== 0) {
  stop("The build failed.");
}

rmSync(out, { recursive: true, force: true });
mkdirSync(path.join(out, "scripts"), { recursive: true });
// Only what running the app needs.
const SKIP = new Set(["cache", "dev", "diagnostics", "standalone", "trace", "trace-build", "types", "turbopack"]);
for (const name of readdirSync(path.join(root, ".next"))) {
  if (SKIP.has(name)) continue;
  cpSync(path.join(root, ".next", name), path.join(out, ".next", name), {
    recursive: true,
    filter: (file) => !/\.(map|nft\.json)$/.test(file),
  });
}
cpSync(path.join(root, "public"), path.join(out, "public"), { recursive: true });
for (const file of ["LICENSE", "README.md", "scripts/cli.mjs"]) cpSync(path.join(root, file), path.join(out, file));
writeFileSync(path.join(out, "next.config.mjs"), "export default { poweredByHeader: false };\n");

const { version, description, license, engines, dependencies } = JSON.parse(
  readFileSync(path.join(root, "package.json"), "utf8"),
);
const pick = Object.fromEntries(["next", "react", "react-dom"].map((name) => [name, dependencies[name]]));
writeFileSync(
  path.join(out, "package.json"),
  `${JSON.stringify(
    {
      name: "bulk-unsubscribe",
      version,
      description,
      license,
      engines,
      bin: { "bulk-unsubscribe": "scripts/cli.mjs" },
      files: [".next", "public", "scripts", "next.config.mjs", "google-key.json"],
      dependencies: pick,
    },
    null,
    2,
  )}\n`,
);

const sharedKey = path.join(root, "release-key.json");
if (existsSync(sharedKey)) {
  const { id, secret } = JSON.parse(readFileSync(sharedKey, "utf8"));
  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(id) || !/^[\w-]{10,200}$/.test(secret)) {
    stop("release-key.json doesn't hold a Google key.");
  }
  writeFileSync(path.join(out, "google-key.json"), JSON.stringify({ id, secret }));
}

// The build notes this computer's folders, which can hold a person's name.
const files = readdirSync(out, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.join(entry.parentPath, entry.name));
for (const file of files) {
  if (!/\.(js|mjs|json|html|rsc|txt|css)$/.test(file)) continue;
  const text = readFileSync(file, "utf8");
  if (text.includes(root)) writeFileSync(file, text.replaceAll(root, "/app"));
}
const secrets = [homedir(), path.basename(homedir())];
if (existsSync(path.join(root, ".env.local"))) {
  for (const line of readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/)) {
    const value = line.split("=").slice(1).join("=").trim();
    if (!line.startsWith("#") && value.length > 8) secrets.push(value);
  }
}
const leaks = files.filter((file) => secrets.some((secret) => readFileSync(file).includes(secret)));
if (leaks.length) stop(`These files hold private details, so don't publish:\n${leaks.join("\n")}`);

console.log(`\nMade release/ (version ${version}), ${existsSync(sharedKey) ? "with" : "without"} a shared Google key.`);
