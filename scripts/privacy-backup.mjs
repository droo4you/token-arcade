// Creates a consistent SQLite backup and rehearses opening a writable, isolated copy.
// Never restores over the live database. Keep the output on a private persistent mount.
import { DatabaseSync } from "node:sqlite";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { tmpdir } from "node:os";

const sourcePath = process.env.ARCADE_DB_PATH;
const output = process.argv[2];
if (!sourcePath || !output || process.argv.length !== 3) {
  throw new Error("Set ARCADE_DB_PATH and pass a new backup filename: node --experimental-sqlite scripts/privacy-backup.mjs /private/path/backup.sqlite");
}
const destination = resolve(output);
if (!existsSync(sourcePath) || existsSync(destination)) throw new Error("Source must exist and backup destination must be new.");
process.umask(0o077);
mkdirSync(dirname(destination), { recursive: true, mode: 0o700 });
const source = new DatabaseSync(sourcePath, { readOnly: true });
try {
  source.exec("PRAGMA busy_timeout=10000");
  source.prepare("VACUUM INTO ?").run(destination);
} finally { source.close(); }
chmodSync(destination, 0o600);

const directory = mkdtempSync(join(tmpdir(), "token-arcade-restore-"));
let restored;
try {
  const probe = join(directory, "copy.sqlite");
  copyFileSync(destination, probe);
  restored = new DatabaseSync(probe);
  const checks = restored.prepare("PRAGMA integrity_check").all();
  if (checks.length !== 1 || checks[0].integrity_check !== "ok") throw new Error("Backup integrity check failed.");
  if (restored.prepare("PRAGMA foreign_key_check").all().length) throw new Error("Backup foreign-key check failed.");
  restored.exec("BEGIN IMMEDIATE; CREATE TABLE __privacy_restore_probe (ok INTEGER); INSERT INTO __privacy_restore_probe VALUES (1); ROLLBACK;");
  console.log("Consistent backup created; isolated writable recovery passed. No production rows were changed.");
} finally {
  restored?.close();
  rmSync(directory, { recursive: true, force: true });
}
