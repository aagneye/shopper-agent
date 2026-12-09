// Builds the production copy of the Neem Chowk sites and the Render Blueprint that serves
// them.
//
// Every site in sites/ names its partners by local address (http://localhost:8081 and so
// on). This build copies the sites to <out>/sites/, points each local address at the
// site's production address from deploy/production.json, rebuilds each network file with
// the agentify-website build script, and fails when any local address is left.
//
// Usage:
//   node tools/release.mjs [--out dist] [--production deploy/production.json]
//   node tools/release.mjs --blueprint     (writes render.yaml from deploy/production.json)
//
// Render runs the first form as each service's build command and serves <out>/sites/<id>.
import { spawn } from "node:child_process";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO = fileURLToPath(new URL("..", import.meta.url));
const BUILD_NETWORK = "vendor/agentify-website/scripts/build_network.mjs";
const NEARSHELF_LOCAL = "http://127.0.0.1:8080";
const TEXT_FILE = /\.(html|js|mjs|json|hocon|css|svg|txt|md)$|(^|[\\/])_headers$/;
// A local origin as a URL. Code that merely recognises a local host, such as the check that
// gives a local AI model more time, names "localhost" without a scheme and is allowed.
const LOCAL_ADDRESS = /https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?![\w.-])/;

/**
 * Check deploy/production.json against the places directory.
 *
 * :param production: The parsed deploy/production.json.
 * :param directory: The parsed Neem Chowk places directory.
 * :return: {site id: production origin} for NearShelf and every place.
 * :raises Error: When a site has no origin, or its origin is not a bare https origin.
 */
export function productionOrigins(production, directory) {
  const ids = ["nearshelf", ...directory.places.map((place) => place.id)];
  const origins = {};
  for (const id of ids) {
    const origin = (production.origins || {})[id];
    if (typeof origin !== "string" || origin === "") {
      throw new Error(`deploy/production.json has no origin for ${id}.`);
    }
    let url;
    try {
      url = new URL(origin);
    } catch {
      throw new Error(`The origin for ${id} is not a URL: ${origin}`);
    }
    if (url.protocol !== "https:") {
      throw new Error(`The origin for ${id} must use https: ${origin}`);
    }
    if (url.origin !== origin) {
      throw new Error(`The origin for ${id} must be just https://host, with no path or trailing slash: ${origin}`);
    }
    origins[id] = origin;
  }
  return origins;
}

/**
 * Pair each local origin the sites use with its production origin.
 *
 * :param directory: The parsed Neem Chowk places directory.
 * :param origins: {site id: production origin}, from productionOrigins.
 * :return: A Map of local origin to production origin.
 */
export function originMap(directory, origins) {
  const map = new Map([[NEARSHELF_LOCAL, origins.nearshelf]]);
  for (const place of directory.places) {
    map.set(new URL(place.agent.network).origin, origins[place.id]);
    map.set(new URL(place.page).origin, origins[place.id]);
  }
  return map;
}

/**
 * Replace local origins with production origins, keeping each path.
 *
 * :param text: The file's text.
 * :param map: The Map from originMap.
 * :return: The text with each origin replaced where it is a whole origin (a longer port is
 *   a different origin).
 */
export function swapOrigins(text, map) {
  let result = text;
  for (const [local, production] of map) {
    const escaped = local.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    result = result.replace(new RegExp(`${escaped}(?![0-9])`, "g"), production);
  }
  return result;
}

/**
 * Find the lines of a text that still name a local address.
 *
 * :param text: The file's text.
 * :return: [{line, text}] with 1-based line numbers.
 */
export function findLocalOrigins(text) {
  const found = [];
  text.split("\n").forEach((line, index) => {
    if (LOCAL_ADDRESS.test(line)) {
      found.push({ line: index + 1, text: line.trim() });
    }
  });
  return found;
}

/**
 * Read a site's _headers file (Cloudflare Pages format) into header rules.
 *
 * :param text: The _headers file's text.
 * :return: [{path, name, value}].
 */
export function headersToRender(text) {
  const rules = [];
  let current = null;
  for (const raw of text.split("\n")) {
    if (raw.trim() === "") {
      continue;
    }
    if (!/^\s/.test(raw)) {
      current = raw.trim();
    } else if (current) {
      const colon = raw.indexOf(":");
      rules.push({ path: current, name: raw.slice(0, colon).trim(), value: raw.slice(colon + 1).trim() });
    }
  }
  return rules;
}

/**
 * Write the Render Blueprint for the seven sites.
 *
 * :param options: {production, shops, headers}. shops maps a shop id to its shop.json
 *   (only demo is read); headers maps a site id to its header rules.
 * :return: The render.yaml text. A shop is set to reset itself only when its shop.json says
 *   demo, so a visitor cannot wipe a real shop's stock.
 */
export function renderBlueprint({ production, shops, headers }) {
  const lines = ["# Generated by `node tools/release.mjs --blueprint` from deploy/production.json. Do not edit by hand.", "services:"];
  const node22 = ["    envVars:", "      - key: NODE_VERSION", '        value: "22"'];
  for (const [id, service] of Object.entries(production.services)) {
    lines.push("  - type: web", `    name: ${service.name}`);
    if (service.kind === "static") {
      lines.push("    runtime: static", "    buildCommand: node tools/release.mjs", `    staticPublishPath: dist/sites/${id}`, "    autoDeployTrigger: off", ...node22);
      const rules = (headers || {})[id] || [];
      if (rules.length > 0) {
        lines.push("    headers:");
        for (const rule of rules) {
          lines.push(`      - path: ${rule.path}`, `        name: ${rule.name}`, `        value: ${JSON.stringify(rule.value)}`);
        }
      }
    } else {
      const demo = ((shops || {})[id] || {}).demo === true;
      const flags = demo ? " --allow-reset --idle-reset 60" : "";
      lines.push(
        "    runtime: node",
        `    plan: ${production.shopPlan}`,
        `    region: ${production.region}`,
        "    buildCommand: node tools/release.mjs",
        `    startCommand: node tools/serve-shop.mjs dist/sites/${id} --shop ${id} --host 0.0.0.0 --port $PORT${flags}`,
        "    healthCheckPath: /",
        "    autoDeployTrigger: off",
        ...node22,
      );
    }
  }
  return `${lines.join("\n")}\n`;
}

/**
 * List every file under a folder.
 *
 * :param folder: The folder.
 * :return: Folder-relative paths with forward slashes, sorted.
 */
async function listFiles(folder) {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
    .sort();
}

/**
 * Run the agentify-website build script for one site.
 *
 * :param repo: The repository root.
 * :param folder: The site's folder in the output.
 * :param id: The site id, which names its .hocon file.
 * :return: A promise that resolves when the build is clean.
 * :raises Error: When the script fails, or warns that the site is not ready to host.
 */
function rebuildNetwork(repo, folder, id) {
  return new Promise((resolve, reject) => {
    const args = [path.join(repo, BUILD_NETWORK), path.join(folder, `${id}.hocon`), "--manifest", path.join(folder, "agent-manifest.json")];
    const child = spawn(process.execPath, args, { cwd: repo, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.stderr.on("data", (chunk) => { output += chunk; });
    child.on("error", reject);
    child.on("close", (code) => {
      // The instruction-length warning is about answer quality, not about hosting, and
      // NearShelf's page already carries it locally. Every other warning stops the release.
      const warned = output.split("\n").some((line) => /^(WARNING:|Before hosting:)/.test(line.trim()) && !/instructions are \d+ characters after expansion/.test(line));
      if (code !== 0 || warned) {
        reject(new Error(`Building the ${id} network failed (exit ${code}):\n${output}`));
      } else {
        resolve();
      }
    });
  });
}

/**
 * Build the production copy of every site.
 *
 * :param options: {repo, out, production}. out is replaced.
 * :return: A promise of {sites}, the ids built.
 * :raises Error: When a site has no service or origin, a network does not build, a runtime
 *   differs from the vendored one, or a local address is left in a file.
 */
export async function release({ repo, out, production }) {
  const directory = JSON.parse(await readFile(path.join(repo, "sites", "nearshelf", "directory", "neem-chowk.json"), "utf8"));
  const origins = productionOrigins(production, directory);
  const map = originMap(directory, origins);
  const ids = Object.keys(origins);
  for (const entry of await readdir(path.join(repo, "sites"), { withFileTypes: true })) {
    if (entry.isDirectory() && !production.services[entry.name]) {
      throw new Error(`sites/${entry.name} has no entry in deploy/production.json services.`);
    }
  }

  await rm(out, { recursive: true, force: true });
  await mkdir(path.join(out, "sites"), { recursive: true });
  const problems = [];
  for (const id of ids) {
    const source = path.join(repo, "sites", id);
    const folder = path.join(out, "sites", id);
    await cp(source, folder, {
      recursive: true,
      filter: (file) => !["tests", "README.md", "node_modules"].includes(path.relative(source, file).split(path.sep)[0]),
    });
    for (const file of await listFiles(folder)) {
      if (file.startsWith("runtime/") || !TEXT_FILE.test(file)) {
        continue;
      }
      const target = path.join(folder, file);
      const text = await readFile(target, "utf8");
      const swapped = swapOrigins(text, map);
      if (swapped !== text) {
        await writeFile(target, swapped);
      }
    }
    await rebuildNetwork(repo, folder, id);

    const vendored = path.join(repo, "vendor", "agentify-website", "runtime");
    const mine = await listFiles(path.join(folder, "runtime"));
    const theirs = await listFiles(vendored);
    if (mine.join("\n") !== theirs.join("\n")) {
      problems.push(`sites/${id}/runtime has different files from the vendored runtime.`);
    }
    for (const file of mine.filter((name) => theirs.includes(name))) {
      const same = (await readFile(path.join(folder, "runtime", file))).equals(await readFile(path.join(vendored, file)));
      if (!same) {
        problems.push(`${path.join("sites", id, "runtime", file)} differs from the vendored runtime.`);
      }
    }
    for (const file of await listFiles(folder)) {
      if (file.startsWith("runtime/") || !TEXT_FILE.test(file)) {
        continue;
      }
      for (const hit of findLocalOrigins(await readFile(path.join(folder, file), "utf8"))) {
        problems.push(`${path.join("sites", id, file)}:${hit.line} still names a local address: ${hit.text.slice(0, 120)}`);
      }
    }
  }
  if (problems.length > 0) {
    throw new Error(`The release is not ready:\n${problems.join("\n")}`);
  }
  await writeFile(path.join(out, "release.json"), `${JSON.stringify({ at: new Date().toISOString(), sites: ids }, null, 2)}\n`);
  return { sites: ids };
}

/**
 * Read the command line.
 *
 * :param argv: The arguments after the script name.
 * :return: {out, production, blueprint}.
 * :raises Error: On an unknown argument.
 */
function parseArgs(argv) {
  const options = { out: "dist", production: "deploy/production.json", blueprint: false };
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === "--blueprint") {
      options.blueprint = true;
    } else if (argv[index] === "--out" || argv[index] === "--production") {
      options[argv[index].slice(2)] = argv[index + 1];
      index += 1;
    } else {
      throw new Error(`Unknown argument ${argv[index]}. Usage: node tools/release.mjs [--out dist] [--production deploy/production.json] | --blueprint`);
    }
  }
  return options;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const options = parseArgs(process.argv.slice(2));
    const production = JSON.parse(await readFile(path.resolve(REPO, options.production), "utf8"));
    if (options.blueprint) {
      const shops = {};
      const headers = {};
      for (const [id, service] of Object.entries(production.services)) {
        const folder = path.join(REPO, "sites", id);
        if (service.kind === "shop") {
          shops[id] = JSON.parse(await readFile(path.join(folder, "shop.json"), "utf8"));
        }
        headers[id] = headersToRender(await readFile(path.join(folder, "_headers"), "utf8"));
      }
      await writeFile(path.join(REPO, "render.yaml"), renderBlueprint({ production, shops, headers }));
      console.log("Wrote render.yaml");
    } else {
      const result = await release({ repo: REPO, out: path.resolve(REPO, options.out), production });
      console.log(`Built ${result.sites.length} sites into ${options.out}/sites.`);
    }
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
