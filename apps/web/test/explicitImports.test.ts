import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

function tsFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return tsFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

test("static guard: relative imports in apps/ and packages/ must include explicit file extensions", () => {
  const relativeImport = /(?:from|import)\s*["'](\.\.?\/[^"']+)["']/g;
  const hasExtension = /\.[a-z0-9]+$/i;
  const violations: string[] = [];

  for (const root of ["apps/web", "apps/api", "packages/sdk"]) {
    for (const file of tsFiles(root)) {
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(relativeImport)) {
        const specifier = match[1];
        if (!hasExtension.test(specifier)) {
          violations.push(`${file}: "${specifier}"`);
        }
      }
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Relative imports must include an explicit extension (e.g. .ts or .tsx) so Node's --experimental-strip-types test runner and Vite resolve them identically. Fix:\n${violations.join("\n")}`,
  );
});
