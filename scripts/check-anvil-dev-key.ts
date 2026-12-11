import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
export const anvilDevAccountFile = "scripts/anvil-dev-account.cjs";
const skipDirectories = new Set(["node_modules", ".git", "dist"]);

export function anvilDevAccountKey(source = readFileSync(join(root, anvilDevAccountFile), "utf8")): string {
  const keys = source.match(/0x[0-9a-fA-F]{64}/g) ?? [];
  if (keys.length !== 1 || !/^0xac0974/i.test(keys[0] ?? "")) {
    throw new Error(`${anvilDevAccountFile} must contain only the Anvil/Hardhat account #0 key.`);
  }
  return keys[0] as string;
}

export function anvilKeyCopies(entries: { path: string; text: string }[], key = anvilDevAccountKey()): string[] {
  return entries
    .filter((entry) => entry.path !== anvilDevAccountFile && entry.text.includes(key))
    .map((entry) => entry.path)
    .sort();
}

function files(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (skipDirectories.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files(path, out);
    else if (statSync(path).size <= 1_048_576) out.push(path);
  }
  return out;
}

export function scanAnvilKeyCopies(scanRoot = root): string[] {
  const key = anvilDevAccountKey(readFileSync(join(scanRoot, anvilDevAccountFile), "utf8"));
  const entries = files(scanRoot).map((path) => ({ path: relative(scanRoot, path), text: readFileSync(path, "utf8") }));
  return anvilKeyCopies(entries, key);
}

export function formatAnvilKeyCopies(paths: string[]): string {
  return [
    "The Anvil/Hardhat account #0 key is public and local-only, but secret scanners flag every copy.",
    `Import it from ${anvilDevAccountFile}. Do not paste the literal anywhere else:`,
    ...paths,
  ].join("\n");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const copies = scanAnvilKeyCopies();
  if (copies.length) {
    console.error(formatAnvilKeyCopies(copies));
    process.exit(1);
  }
}
