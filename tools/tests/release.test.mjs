// The production release build: it copies the sites, points every local address at the
// production one, rebuilds the networks and writes the Render Blueprint.
// Run: node --test "tools/tests/*.test.mjs"
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import directory from "../../sites/nearshelf/directory/neem-chowk.json" with { type: "json" };
import { findLocalOrigins, originMap, productionOrigins, release, renderBlueprint, swapOrigins } from "../release.mjs";

const REPO = fileURLToPath(new URL("../..", import.meta.url));
const ORIGINS = {
  nearshelf: "https://nearshelf-t1.onrender.com",
  shanti_medical: "https://shanti-t1.onrender.com",
  night_owl_pharmacy: "https://nightowl-t1.onrender.com",
  jeevan_chemist: "https://jeevan-t1.onrender.com",
  bharat_auto_spares: "https://bharat-t1.onrender.com",
  speedline_moto_parts: "https://speedline-t1.onrender.com",
  vayu_parts_catalogue: "https://vayu-t1.onrender.com",
};
const SHOPS = ["shanti_medical", "night_owl_pharmacy", "jeevan_chemist", "bharat_auto_spares", "speedline_moto_parts"];
const production = {
  repo: "https://github.com/example/repo",
  region: "singapore",
  shopPlan: "starter",
  services: {
    nearshelf: { name: "nearshelf-t1", kind: "static" },
    shanti_medical: { name: "shanti-t1", kind: "shop" },
    night_owl_pharmacy: { name: "nightowl-t1", kind: "shop" },
    jeevan_chemist: { name: "jeevan-t1", kind: "shop" },
    bharat_auto_spares: { name: "bharat-t1", kind: "shop" },
    speedline_moto_parts: { name: "speedline-t1", kind: "shop" },
    vayu_parts_catalogue: { name: "vayu-t1", kind: "static" },
  },
  origins: ORIGINS,
};

/** Every file under a folder, as folder-relative paths with forward slashes. */
async function listFiles(folder) {
  const names = await readdir(folder, { recursive: true, withFileTypes: true });
  return names.filter((entry) => entry.isFile()).map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)).split(path.sep).join("/")).sort();
}

test("swapOrigins replaces whole origins and keeps the path", () => {
  const map = new Map([["http://localhost:8081", "https://shanti-t1.onrender.com"], ["http://[::1]:8082", "https://nightowl-t1.onrender.com"]]);
  assert.equal(swapOrigins("see http://localhost:8081/shanti_medical and http://[::1]:8082/", map), "see https://shanti-t1.onrender.com/shanti_medical and https://nightowl-t1.onrender.com/");
  assert.equal(swapOrigins("http://localhost:80810/x", map), "http://localhost:80810/x", "a longer port is not the same origin");
});

test("findLocalOrigins names the lines that still hold a local origin", () => {
  const found = findLocalOrigins('fine\nhttp://localhost:9999/x\nalso fine\nsee https://[::1]:8082/\n["localhost", "127.0.0.1"].includes(name)\n"localhost:11434"');
  assert.deepEqual(found.map((line) => line.line), [2, 4], "code that only recognises a local host is not a local origin");
});

test("originMap maps NearShelf and every place's local origin to its production origin", () => {
  const map = originMap(directory, ORIGINS);
  assert.equal(map.get("http://127.0.0.1:8080"), ORIGINS.nearshelf);
  assert.equal(map.get("http://localhost:8081"), ORIGINS.shanti_medical);
  assert.equal(map.get("http://[::1]:8082"), ORIGINS.night_owl_pharmacy);
  assert.equal(map.get("http://[::1]:8086"), ORIGINS.vayu_parts_catalogue);
  assert.equal(map.size, 7);
});

test("productionOrigins refuses a missing, non-https or path-bearing origin", () => {
  assert.deepEqual(productionOrigins(production, directory), ORIGINS);
  const without = structuredClone(production);
  delete without.origins.jeevan_chemist;
  assert.throws(() => productionOrigins(without, directory), /jeevan_chemist/);
  const plain = structuredClone(production);
  plain.origins.nearshelf = "http://nearshelf-t1.onrender.com";
  assert.throws(() => productionOrigins(plain, directory), /https/);
  const slash = structuredClone(production);
  slash.origins.nearshelf = "https://nearshelf-t1.onrender.com/";
  assert.throws(() => productionOrigins(slash, directory), /nearshelf/);
});

test("release builds a production copy of every site with no local address left", async () => {
  const out = await mkdtemp(path.join(os.tmpdir(), "release-"));
  try {
    const result = await release({ repo: REPO, out, production });
    assert.deepEqual(result.sites.sort(), Object.keys(ORIGINS).sort());
    const files = await listFiles(path.join(out, "sites"));
    const own = files.filter((file) => !file.includes("/runtime/"));
    assert.ok(!own.some((file) => /\/tests\//.test(file) || file.endsWith("/README.md")), "no site tests or READMEs ship (the vendored runtime keeps its own)");

    const shanti = JSON.parse(await readFile(path.join(out, "sites", "shanti_medical", "shop.json"), "utf8"));
    assert.equal(shanti.network, `${ORIGINS.shanti_medical}/shanti_medical`);
    assert.equal(shanti.page, `${ORIGINS.shanti_medical}/`);
    assert.equal(shanti.nearshelf, `${ORIGINS.nearshelf}/`);
    assert.deepEqual([...shanti.holdCallers].sort(), [ORIGINS.nearshelf, ORIGINS.night_owl_pharmacy, ORIGINS.jeevan_chemist, ORIGINS.bharat_auto_spares, ORIGINS.speedline_moto_parts].sort());

    const manifest = JSON.parse(await readFile(path.join(out, "sites", "nearshelf", "agent-manifest.json"), "utf8"));
    assert.deepEqual([...manifest.allowed_peers].sort(), SHOPS.concat("vayu_parts_catalogue").map((id) => ORIGINS[id]).sort());
    const network = await readFile(path.join(out, "sites", "nearshelf", "nearshelf.network.json"), "utf8");
    assert.ok(network.includes(`${ORIGINS.shanti_medical}/shanti_medical`), "the rebuilt network names Shanti's production network");

    const guide = await readFile(path.join(out, "sites", "nearshelf", "demo.html"), "utf8");
    assert.ok(guide.includes(`href="${ORIGINS.shanti_medical}/counter.html"`), "the demo guide links Shanti's production counter");
    const footer = await readFile(path.join(out, "sites", "shanti_medical", "index.html"), "utf8");
    assert.ok(footer.includes(`href="${ORIGINS.nearshelf}/demo.html"`), "a shop page links back to the production guide");

    for (const id of Object.keys(ORIGINS)) {
      const mine = await listFiles(path.join(out, "sites", id, "runtime"));
      const vendored = await listFiles(path.join(REPO, "vendor", "agentify-website", "runtime"));
      assert.deepEqual(mine, vendored, `${id}: runtime files`);
    }
    for (const file of files.filter((name) => !name.includes("/runtime/"))) {
      if (/\.(html|js|mjs|json|hocon|css|svg|txt)$/.test(file) || file.endsWith("_headers")) {
        const text = await readFile(path.join(out, "sites", file), "utf8");
        assert.deepEqual(findLocalOrigins(text), [], file);
      }
    }
    assert.ok(JSON.parse(await readFile(path.join(out, "release.json"), "utf8")).at);
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

test("release fails and names the file when a local address survives", async () => {
  const copy = await mkdtemp(path.join(os.tmpdir(), "release-repo-"));
  const out = await mkdtemp(path.join(os.tmpdir(), "release-out-"));
  try {
    for (const name of ["sites", "vendor", "shop-kit"]) {
      await cp(path.join(REPO, name), path.join(copy, name), { recursive: true });
    }
    const page = path.join(copy, "sites", "jeevan_chemist", "index.html");
    await writeFile(page, `${await readFile(page, "utf8")}\n<a href="http://localhost:9999/x">stray</a>\n`);
    await assert.rejects(release({ repo: copy, out, production }), /jeevan_chemist[\\/]index\.html/);
  } finally {
    await rm(copy, { recursive: true, force: true });
    await rm(out, { recursive: true, force: true });
  }
});

test("renderBlueprint describes two static sites and five shop servers", () => {
  const yaml = renderBlueprint({ production, shops: Object.fromEntries(SHOPS.map((id) => [id, { demo: true }])), headers: { nearshelf: [{ path: "/agent-manifest.json", name: "Access-Control-Allow-Origin", value: "*" }], vayu_parts_catalogue: [] } });
  assert.equal((yaml.match(/runtime: static/g) || []).length, 2);
  assert.equal((yaml.match(/runtime: node/g) || []).length, 5);
  assert.match(yaml, /name: nearshelf-t1\n/);
  assert.match(yaml, /startCommand: node tools\/serve-shop\.mjs dist\/sites\/shanti_medical --shop shanti_medical --host 0\.0\.0\.0 --port \$PORT --allow-reset --idle-reset 60/);
  assert.match(yaml, /staticPublishPath: dist\/sites\/nearshelf\n/);
  assert.match(yaml, /path: \/agent-manifest\.json\n\s+name: Access-Control-Allow-Origin\n\s+value: "\*"/);
  assert.match(yaml, /healthCheckPath: \//);
  assert.match(yaml, /plan: starter/);
});

test("a shop that is not marked demo gets no reset flags", () => {
  const shops = Object.fromEntries(SHOPS.map((id) => [id, { demo: id !== "jeevan_chemist" }]));
  const yaml = renderBlueprint({ production, shops, headers: {} });
  const jeevan = yaml.split("- type: web").find((block) => block.includes("name: jeevan-t1"));
  assert.ok(jeevan && !jeevan.includes("--allow-reset") && !jeevan.includes("--idle-reset"), "Jeevan keeps its stock when nobody marks it demo");
  assert.ok(yaml.split("- type: web").find((block) => block.includes("name: shanti-t1")).includes("--allow-reset --idle-reset 60"));
});

test("the committed render.yaml is what the release build writes for the real production settings", async () => {
  const real = JSON.parse(await readFile(path.join(REPO, "deploy", "production.json"), "utf8"));
  const shops = {};
  const headers = {};
  for (const id of Object.keys(real.services)) {
    const folder = path.join(REPO, "sites", id);
    if (real.services[id].kind === "shop") {
      shops[id] = JSON.parse(await readFile(path.join(folder, "shop.json"), "utf8"));
    }
    headers[id] = (await import("../release.mjs")).headersToRender(await readFile(path.join(folder, "_headers"), "utf8"));
  }
  assert.equal(await readFile(path.join(REPO, "render.yaml"), "utf8"), renderBlueprint({ production: real, shops, headers }));
});
