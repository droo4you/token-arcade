import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const jsonCast = /\.json\(\)\s+as\s+any\b/;
const allowedDefault = "<T = any>";

function violationsIn(files: { name: string; source: string }[]): string[] {
  const violations: string[] = [];
  for (const file of files) {
    if (jsonCast.test(file.source)) {
      violations.push(`${file.name}: do not cast JSON with "as any". Import jsonRequest from ./httpClient.ts.`);
    }
    if (file.name !== "httpClient.ts") continue;
    const defaults = file.source.split(allowedDefault).length - 1;
    if (defaults !== 1) {
      violations.push(`httpClient.ts must keep exactly one ${allowedDefault} default type parameter and no other any.`);
    }
    const rest = file.source.replace(allowedDefault, "");
    if (/\bany\b/.test(rest)) {
      violations.push("httpClient.ts has an any outside that single default type parameter. Remove it.");
    }
  }
  return violations;
}

function testSources(): { name: string; source: string }[] {
  const testDir = new URL("./", import.meta.url);
  return readdirSync(testDir)
    .filter((name) => name.endsWith(".ts"))
    .map((name) => ({ name, source: readFileSync(new URL(name, testDir), "utf8") }));
}

test("API tests must not inline a JSON cast to any, and httpClient.ts keeps one explicit default", () => {
  const violations = violationsIn(testSources());
  assert.deepEqual(
    violations,
    [],
    `Import jsonRequest from ./httpClient.ts instead of casting a JSON body to any. The helper may declare one <T = any> default and nothing else:\n${violations.join("\n")}`,
  );
});

test("the previous whole-file exemption hid a JSON cast inside httpClient.ts", () => {
  const planted = "return (await response" + ".json() as " + "any);";
  const oldSkipped = (name: string) => name.endsWith(".ts") && name !== "httpClient.ts" && name !== "httpClient.test.ts";
  const files = [{ name: "httpClient.ts", source: `export async function jsonRequest<T = any>() { ${planted} }` }];
  assert.equal(oldSkipped("httpClient.ts"), false);
  assert.deepEqual(
    files.filter((file) => oldSkipped(file.name) && jsonCast.test(file.source)),
    [],
  );
  const found = violationsIn(files);
  assert.ok(found.some((line) => line.includes("do not cast JSON")));
});
