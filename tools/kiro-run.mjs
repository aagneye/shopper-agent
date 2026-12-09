// Runs one deploy/kiro prompt through kiro-cli, which holds the sign-ins to Render and
// Supabase.
//
// Usage: node tools/kiro-run.mjs deploy/kiro/<file>.md [--confirm <name>]
//
// kiro-cli gets exactly the tools the prompt names (--trust-tools), and runs in an empty
// scratch folder, so none of its own file or shell tools can reach the repository. A prompt
// marked outward (it creates, changes or deploys something) runs only with
// --confirm <its name>. A prompt that holds a key-shaped string never runs: keys go in the
// provider's own dashboard, not through a model.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SECRET = /(otk_[A-Za-z0-9]|sk-[A-Za-z0-9]{8}|eyJ[A-Za-z0-9]|postgres(ql)?:\/\/[^\s:@]+:[^\s@]+@)/;

/**
 * Read a prompt file: front matter with name, tools and outward, then the prompt text.
 *
 * :param text: The file's text.
 * :return: {name, tools, outward, body}.
 * :raises Error: When the front matter is missing.
 */
export function parsePrompt(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) {
    throw new Error("A prompt file starts with --- front matter (name, tools, outward).");
  }
  const field = (key) => (match[1].match(new RegExp(`^${key}:\\s*"?([^"\\r\\n]*)"?\\s*$`, "m")) || [])[1] || "";
  return {
    name: field("name"),
    tools: field("tools").split(",").map((tool) => tool.trim()).filter(Boolean),
    outward: field("outward") === "true",
    body: match[2].trim(),
  };
}

/**
 * Tell whether a text holds something shaped like a key or a database password.
 *
 * :param text: Any text.
 * :return: True when it does.
 */
export function secretIn(text) {
  return SECRET.test(text);
}

/**
 * Run a prompt through kiro-cli.
 *
 * :param text: The prompt file's text.
 * :param options: {confirm, kiroPath, spawnImpl}.
 * :return: A promise of the exit code: 0 on success, 2 when the run was refused.
 */
export async function kiroRun(text, { confirm, kiroPath, spawnImpl = spawnSync } = {}) {
  const prompt = parsePrompt(text);
  if (secretIn(text)) {
    console.error("Refusing: the prompt holds something shaped like a key. Put keys in the provider's dashboard.");
    return 2;
  }
  if (prompt.tools.some((tool) => !tool.startsWith("@"))) {
    console.error("Refusing: a prompt may name only MCP server tools (@server/tool), never kiro's own shell or file tools.");
    return 2;
  }
  if (prompt.outward && confirm !== prompt.name) {
    console.error(`This prompt changes things. Tools: ${prompt.tools.join(", ")}\n\n${prompt.body}\n\nRun it with --confirm ${prompt.name}`);
    return 2;
  }
  const scratch = path.join(os.tmpdir(), "kiro-run");
  mkdirSync(scratch, { recursive: true });
  const result = spawnImpl(kiroPath || path.join(process.env.LOCALAPPDATA || "", "Kiro-Cli", "kiro-cli.exe"), ["chat", "--no-interactive", `--trust-tools=${prompt.tools.join(",")}`, prompt.body], { cwd: scratch, encoding: "utf8", timeout: 280000 });
  const output = `${result.stdout || ""}${result.stderr || ""}`.replace(/\x1b\[[0-9;]*[A-Za-z]/g, "").replace(/^\[sandbox\].*\n/gm, "");
  console.log(output);
  return result.status ?? 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const file = process.argv[2];
  const flag = process.argv.indexOf("--confirm");
  if (!file) {
    console.error("Usage: node tools/kiro-run.mjs deploy/kiro/<file>.md [--confirm <name>]");
    process.exit(1);
  }
  process.exit(await kiroRun(readFileSync(file, "utf8"), { confirm: flag > 0 ? process.argv[flag + 1] : undefined }));
}
