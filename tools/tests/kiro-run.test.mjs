// The kiro runner: it runs one deploy/kiro prompt through kiro-cli with exactly the tools the
// prompt names, and runs a prompt that changes anything only after a --confirm.
// Run: node --test "tools/tests/*.test.mjs"
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { kiroRun, parsePrompt, secretIn } from "../kiro-run.mjs";

const REPO = fileURLToPath(new URL("../..", import.meta.url));
const READ_PROMPT = '---\nname: probe\ntools: "@render/list_services,@supabase/list_projects"\noutward: false\n---\nList things.\n';
const OUTWARD_PROMPT = '---\nname: redeploy\ntools: "@render/trigger_deploy"\noutward: true\n---\nDeploy.\n';

test("parsePrompt reads the name, the tools and whether the prompt changes anything", () => {
  assert.deepEqual(parsePrompt(OUTWARD_PROMPT), { name: "redeploy", tools: ["@render/trigger_deploy"], outward: true, body: "Deploy." });
});

test("secretIn spots text shaped like a key", () => {
  for (const text of ["key otk_abc123def", "sk-abcdefghij", "eyJhbGciOiJIUzI1NiJ9.x", "postgres://user:pw@host/db"]) {
    assert.equal(secretIn(text), true, text);
  }
  assert.equal(secretIn("Call list_services and report each URL."), false);
});

test("a read-only prompt runs kiro with exactly its tools", async () => {
  const calls = [];
  const code = await kiroRun(READ_PROMPT, { kiroPath: "kiro.exe", spawnImpl: (command, args) => { calls.push([command, args]); return { status: 0, stdout: "\u001b[32mdone\u001b[0m", stderr: "" }; } });
  assert.equal(code, 0);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0][1].slice(0, 3), ["chat", "--no-interactive", "--trust-tools=@render/list_services,@supabase/list_projects"]);
  assert.equal(calls[0][1][3], "List things.");
});

test("a prompt that changes things does not run without its confirmation", async () => {
  const calls = [];
  const spawnImpl = () => { calls.push(1); return { status: 0, stdout: "", stderr: "" }; };
  assert.equal(await kiroRun(OUTWARD_PROMPT, { kiroPath: "kiro.exe", spawnImpl }), 2);
  assert.equal(await kiroRun(OUTWARD_PROMPT, { kiroPath: "kiro.exe", confirm: "other", spawnImpl }), 2);
  assert.equal(calls.length, 0);
  assert.equal(await kiroRun(OUTWARD_PROMPT, { kiroPath: "kiro.exe", confirm: "redeploy", spawnImpl }), 0);
  assert.equal(calls.length, 1);
});

test("a prompt with a secret in it, or a shell tool, never runs", async () => {
  const spawnImpl = () => { throw new Error("must not run"); };
  assert.equal(await kiroRun(READ_PROMPT.replace("List things.", "Use key sk-abcdefghijklmnop"), { kiroPath: "kiro.exe", spawnImpl }), 2);
  assert.equal(await kiroRun(READ_PROMPT.replace("@render/list_services", "execute_pwsh"), { kiroPath: "kiro.exe", spawnImpl }), 2);
});

test("every prompt in deploy/kiro parses, names only server tools and holds no secret", async () => {
  const folder = path.join(REPO, "deploy", "kiro");
  const files = (await readdir(folder)).filter((name) => name.endsWith(".md"));
  assert.ok(files.length >= 4);
  for (const file of files) {
    const text = await readFile(path.join(folder, file), "utf8");
    const prompt = parsePrompt(text);
    assert.ok(prompt.name && prompt.tools.length > 0, file);
    assert.ok(prompt.tools.every((tool) => /^@(render|supabase|neon|vercel)\//.test(tool)), `${file}: only server tools`);
    assert.equal(secretIn(text), false, file);
  }
});
