// Checks the deployed Neem Chowk sites the way a judge's browser would meet them.
//
// Usage: node tools/check-production.mjs [--production deploy/production.json]
//
// It changes nothing: it reads pages and public agent files, and sends API requests that a
// shop must refuse. It prints one line per check and exits 1 when any check fails. A shop
// on Render's free plan may need a minute to wake, so each request waits up to two minutes.
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findLocalOrigins, originMap, productionOrigins, swapOrigins } from "./release.mjs";

const REPO = fileURLToPath(new URL("..", import.meta.url));
const REQUEST_MS = 120000;

/**
 * Run the agentify-website partner check against one deployed partner.
 *
 * :param networkUrl: The partner's network URL.
 * :param callerOrigin: The origin of the site that would call it.
 * :return: A promise of {code, output}.
 */
export function runPartnerCheck(networkUrl, callerOrigin) {
  return new Promise((resolve) => {
    const script = path.join(REPO, "vendor", "agentify-website", "scripts", "check_partner.mjs");
    const child = spawn(process.execPath, [script, networkUrl, "--origin", callerOrigin], { cwd: REPO, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.stderr.on("data", (chunk) => { output += chunk; });
    child.on("error", (error) => resolve({ code: 1, output: error.message }));
    child.on("close", (code) => resolve({ code, output }));
  });
}

/**
 * Check every deployed site.
 *
 * :param options: {production, directory, fetchImpl, runPartnerCheck}.
 * :return: A promise of {passed, errors}, lists of check lines.
 */
export async function checkProduction({ production, directory, fetchImpl = fetch, runPartnerCheck: partnerCheck = runPartnerCheck }) {
  const origins = productionOrigins(production, directory);
  const map = originMap(directory, origins);
  const passed = [];
  const errors = [];
  const expect = (good, passLine, failLine) => (good ? passed.push(passLine) : errors.push(failLine));
  const ask = async (url, init = {}) => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await fetchImpl(url, { ...init, redirect: "manual", signal: AbortSignal.timeout(REQUEST_MS) });
        return { status: response.status, headers: response.headers, text: await response.text() };
      } catch (error) {
        if (attempt === 1) {
          return { status: 0, headers: new Headers(), text: "", error: error.message };
        }
      }
    }
    return null;
  };
  const categoryOf = Object.fromEntries(directory.places.map((place) => [place.id, place.category]));
  const manifests = {};

  for (const [id, origin] of Object.entries(origins)) {
    const page = await ask(`${origin}/`);
    expect(page.status === 200 && /text\/html/.test(page.headers.get("content-type") || ""), `${id}: the page loads`, `${id}: ${origin}/ answered ${page.status || page.error}, not an HTML page`);
    expect(!page.headers.get("access-control-allow-origin"), `${id}: the page is not open to other sites`, `${id}: the page carries Access-Control-Allow-Origin, which only public agent files should`);

    const manifest = await ask(`${origin}/agent-manifest.json`);
    expect(manifest.status === 200 && manifest.headers.get("access-control-allow-origin") === "*", `${id}: the manifest is public`, `${id}: /agent-manifest.json must answer 200 with Access-Control-Allow-Origin: * (got ${manifest.status}, ${manifest.headers.get("access-control-allow-origin")})`);
    expect(findLocalOrigins(manifest.text).length === 0, `${id}: the manifest names no local address`, `${id}: /agent-manifest.json names a local address`);
    try {
      manifests[id] = JSON.parse(manifest.text);
    } catch {
      errors.push(`${id}: /agent-manifest.json is not JSON`);
    }

    const worker = await ask(`${origin}/runtime/sandbox-worker.js`);
    expect(worker.status === 200 && Boolean(worker.headers.get("content-security-policy")), `${id}: the sandbox worker carries its CSP`, `${id}: /runtime/sandbox-worker.js must answer 200 with a Content-Security-Policy`);

    if (id === "nearshelf") {
      const guide = await ask(`${origin}/demo.html`);
      expect(guide.status === 200, "nearshelf: the demo guide loads", `nearshelf: /demo.html answered ${guide.status || guide.error}`);
    }
    if (categoryOf[id] && categoryOf[id] !== "parts_catalogue") {
      const shop = await ask(`${origin}/shop.json`);
      let info = {};
      try {
        info = JSON.parse(shop.text);
      } catch {
        errors.push(`${id}: /shop.json is not JSON`);
      }
      expect(info.demo === true, `${id}: the shop is marked demo`, `${id}: shop.json demo is not true, so the reset button and idle reset are off`);
      expect(info.network === `${origin}/${id}` && findLocalOrigins(shop.text).length === 0, `${id}: shop.json points at production`, `${id}: shop.json still names a local address or the wrong network (${info.network})`);

      const query = categoryOf[id] === "pharmacy" ? "ors" : "clutch";
      const own = await ask(`${origin}/api/stock?q=${query}`, { headers: { "sec-fetch-site": "same-origin" } });
      expect(own.status === 200 && own.text.includes('"ok":true'), `${id}: the stock API answers its own pages`, `${id}: /api/stock answered ${own.status || own.error} to its own page`);
      const cross = await ask(`${origin}/api/stock?q=${query}`, { headers: { "sec-fetch-site": "cross-site" } });
      expect(cross.status === 403, `${id}: the stock API refuses a cross-site request`, `${id}: /api/stock answered a cross-site request with ${cross.status}, not 403`);
      const sale = await ask(`${origin}/api/sale`, { method: "POST", headers: { origin: origins.nearshelf, "content-type": "application/json" }, body: "{}" });
      expect(sale.status === 403, `${id}: a write from another site is refused`, `${id}: POST /api/sale from NearShelf's origin answered ${sale.status}, not 403`);
    }
  }

  for (const [id, manifest] of Object.entries(manifests)) {
    for (const peer of manifest.allowed_peers || []) {
      const peerId = Object.keys(origins).find((candidate) => origins[candidate] === peer);
      const place = directory.places.find((entry) => entry.id === peerId);
      if (!place) {
        errors.push(`${id}: allowed_peers lists ${peer}, which is not a Neem Chowk site`);
        continue;
      }
      const result = await partnerCheck(swapOrigins(place.agent.network, map), origins[id]);
      expect(result.code === 0 && /^OK:/m.test(result.output), `${id} -> ${peerId}: the partner check passes`, `${id} -> ${peerId}: the partner check failed:\n${result.output.trim()}`);
    }
  }
  return { passed, errors };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const flag = process.argv.indexOf("--production");
  const file = path.resolve(REPO, flag > 0 ? process.argv[flag + 1] : "deploy/production.json");
  const production = JSON.parse(await readFile(file, "utf8"));
  const directory = JSON.parse(await readFile(path.join(REPO, "sites", "nearshelf", "directory", "neem-chowk.json"), "utf8"));
  const result = await checkProduction({ production, directory });
  for (const line of result.passed) {
    console.log(`ok     ${line}`);
  }
  for (const line of result.errors) {
    console.log(`FAILED ${line}`);
  }
  console.log(`\n${result.passed.length} passed, ${result.errors.length} failed.`);
  process.exit(result.errors.length > 0 ? 1 : 0);
}
