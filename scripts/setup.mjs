// Asks for a Google client ID and secret, and saves them to .env.local, which Git ignores.
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

const file = fileURLToPath(new URL("../.env.local", import.meta.url));
const rl = createInterface({ input: process.stdin, output: process.stdout });

const lines = existsSync(file) ? readFileSync(file, "utf8").split(/\r?\n/).filter(Boolean) : [];
const saved = (name) => lines.find((line) => line.startsWith(`${name}=`))?.slice(name.length + 1) ?? "";
const stop = (message) => {
  console.error(`\n${message} Nothing was saved.`);
  process.exit(1);
};

console.log("\nPaste the two values from your client in Google Cloud.\n");
const savedId = saved("GOOGLE_CLIENT_ID");
const id =
  (await rl.question(savedId ? "Client ID (press Enter to keep the saved one): " : "Client ID: ")).trim() ||
  savedId;
if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(id)) {
  stop("That doesn't look like a client ID. It ends in .apps.googleusercontent.com.");
}
const secret = (await rl.question("Client secret: ")).trim();
rl.close();
if (!/^[\w-]{10,200}$/.test(secret)) {
  stop("That doesn't look like a client secret. It usually starts with GOCSPX-.");
}

const otherLines = lines.filter((line) => !/^GOOGLE_CLIENT_(ID|SECRET)=/.test(line));
writeFileSync(
  file,
  [...otherLines, `GOOGLE_CLIENT_ID=${id}`, `GOOGLE_CLIENT_SECRET=${secret}`, ""].join("\n"),
  { mode: 0o600 },
);
chmodSync(file, 0o600); // the mode above only applies to a new file
console.log("\nSaved. Run npm run dev, or reload the page if the app is already open.");
