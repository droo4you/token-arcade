import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

test("static guard: API tests must use jsonRequest from ./httpClient.ts instead of inline `.json() as any` wrappers", () => {
  const testDir = new URL("./", import.meta.url);
  const files = readdirSync(testDir).filter((name) => name.endsWith(".ts") && name !== "httpClient.ts" && name !== "httpClient.test.ts");
  const violations: string[] = [];

  for (const name of files) {
    const source = readFileSync(new URL(name, testDir), "utf8");
    if (/\.json\(\)\s+as\s+any\b/.test(source)) {
      violations.push(`apps/api/test/${name}`);
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Do not copy-paste fetch + \`.json() as any\` wrappers in API tests; import jsonRequest from ./httpClient.ts instead:\n${violations.join("\n")}`,
  );
});
