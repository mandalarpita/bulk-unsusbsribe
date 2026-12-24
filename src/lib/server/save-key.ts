/** Saves a Google key that was entered on the setup page. Never log anything here. */
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const PRIVATE = 0o600;

/**
 * The command (scripts/cli.mjs) keeps the key in its own folder. A copy of the
 * code run with "npm run dev" keeps it in .env.local, which Git ignores.
 */
export async function saveKey(id: string, secret: string): Promise<void> {
  const home = process.env.BULK_UNSUBSCRIBE_HOME;
  let file: string;
  let text: string;
  if (home) {
    await mkdir(/* turbopackIgnore: true */ home, { recursive: true, mode: 0o700 });
    file = path.join(/* turbopackIgnore: true */ home, "google-key.json");
    text = `${JSON.stringify({ id, secret }, null, 2)}\n`;
  } else {
    file = path.join(/* turbopackIgnore: true */ process.cwd(), ".env.local");
    const lines = (await readFile(file, "utf8").catch(() => "")).split(/\r?\n/).filter(Boolean);
    const others = lines.filter((line) => !/^GOOGLE_CLIENT_(ID|SECRET)=/.test(line));
    text = [...others, `GOOGLE_CLIENT_ID=${id}`, `GOOGLE_CLIENT_SECRET=${secret}`, ""].join("\n");
  }
  await writeFile(file, text, { mode: PRIVATE });
  await chmod(file, PRIVATE); // the mode above only applies to a new file

  // Used straight away, without a restart.
  process.env.GOOGLE_CLIENT_ID = id;
  process.env.GOOGLE_CLIENT_SECRET = secret;
  delete process.env.BULK_UNSUBSCRIBE_SHARED_KEY;
}
