import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));

export const rules: { id: string; pattern: RegExp; fix: string }[] = [
  {
    id: "windows-user-profile",
    pattern: /C:[\\/]Users[\\/]/i,
    fix: "Replace the home-directory path with a placeholder such as <local-checkout>.",
  },
  {
    id: "private-10",
    pattern: /\b10\.(?:\d{1,3}\.){2}\d{1,3}\b/,
    fix: "Replace the 10.x private address with <your-lan-ip>.",
  },
  {
    id: "private-172",
    pattern: /\b172\.(?:1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}\b/,
    fix: "Replace the 172.16/12 private address with <your-lan-ip>.",
  },
  {
    id: "private-192-168",
    pattern: /\b192\.168\.\d{1,3}\.\d{1,3}\b/,
    fix: "Replace the 192.168 private address with <your-lan-ip>.",
  },
];

export interface PrivacyHit {
  file: string;
  line: number;
  id: string;
  fix: string;
}

export function hitsInText(file: string, text: string): PrivacyHit[] {
  const hits: PrivacyHit[] = [];
  text.split("\n").forEach((line, index) => {
    for (const rule of rules) {
      if (rule.pattern.test(line)) hits.push({ file, line: index + 1, id: rule.id, fix: rule.fix });
    }
  });
  return hits;
}

function markdownFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git" || entry.name === "dist") continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) markdownFiles(path, out);
    else if (entry.name.endsWith(".md")) out.push(path);
  }
  return out;
}

export function scanDocs(scanRoot = root): PrivacyHit[] {
  return markdownFiles(scanRoot).flatMap((path) => hitsInText(relative(scanRoot, path), readFileSync(path, "utf8")));
}

export function formatHits(hits: PrivacyHit[]): string {
  return [
    "Committed docs include a home-directory path or a private LAN address.",
    "Replace C:\\Users\\ paths with <local-checkout> and 10.x, 172.16-31.x, or 192.168.x addresses with <your-lan-ip>.",
    ...hits.map((hit) => `${hit.file}:${hit.line} ${hit.id}: ${hit.fix}`),
  ].join("\n");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const hits = scanDocs();
  if (hits.length) {
    console.error(formatHits(hits));
    process.exit(1);
  }
}
