// The production check: it asks every deployed site the questions a judge's browser would.
// Run: node --test "tools/tests/*.test.mjs"
import assert from "node:assert/strict";
import test from "node:test";
import directory from "../../sites/nearshelf/directory/neem-chowk.json" with { type: "json" };
import { checkProduction } from "../check-production.mjs";

const IDS = ["nearshelf", ...directory.places.map((place) => place.id)];
const production = { origins: Object.fromEntries(IDS.map((id) => [id, `https://${id.replaceAll("_", "-")}-t1.onrender.com`])) };
const PEERS = {
  nearshelf: directory.places.map((place) => place.id),
  shanti_medical: ["night_owl_pharmacy"],
};

/**
 * A fetch that plays every site correctly, unless `spoil` changes an answer.
 *
 * :param spoil: (url, init, answer) => answer, to break one answer.
 * :return: A fetch function.
 */
function fakeFetch(spoil = (url, init, answer) => answer) {
  return async (url, init = {}) => {
    const { origin, pathname } = new URL(url);
    const id = IDS.find((candidate) => production.origins[candidate] === origin);
    const headers = {};
    let status = 200;
    let body = "";
    if (pathname === "/") {
      headers["content-type"] = "text/html; charset=utf-8";
      body = "<html>ok</html>";
    } else if (pathname === "/agent-manifest.json") {
      headers["content-type"] = "application/json";
      headers["access-control-allow-origin"] = "*";
      body = JSON.stringify({ allowed_peers: (PEERS[id] || []).map((peer) => production.origins[peer]) });
    } else if (pathname === "/runtime/sandbox-worker.js") {
      headers["content-security-policy"] = "default-src 'none'";
    } else if (pathname === "/demo.html") {
      headers["content-type"] = "text/html; charset=utf-8";
    } else if (pathname === "/shop.json") {
      body = JSON.stringify({ demo: true, network: `${origin}/${id}` });
    } else if (pathname === "/api/stock") {
      const site = (init.headers || {})["sec-fetch-site"];
      status = site === "cross-site" ? 403 : 200;
      body = JSON.stringify({ ok: status === 200 });
    } else if (pathname === "/api/sale") {
      status = 403;
      body = JSON.stringify({ ok: false });
    } else {
      status = 404;
    }
    const answer = spoil(url, init, { status, headers, body });
    return new Response(answer.body, { status: answer.status, headers: answer.headers });
  };
}

const partnerOk = async () => ({ code: 0, output: "OK: reads cleanly" });

test("a correct deployment passes every check and checks the peers each manifest allows", async () => {
  const asked = [];
  const result = await checkProduction({
    production,
    directory,
    fetchImpl: fakeFetch(),
    runPartnerCheck: async (url, origin) => {
      asked.push([url, origin]);
      return { code: 0, output: "OK: reads cleanly" };
    },
  });
  assert.deepEqual(result.errors, []);
  assert.ok(result.passed.length > 20);
  assert.equal(asked.length, 7, "NearShelf asks six partners and Shanti asks Night Owl");
  assert.deepEqual(asked.find(([url]) => url.includes("night_owl_pharmacy") && asked.length), [`${production.origins.night_owl_pharmacy}/night_owl_pharmacy`, production.origins.nearshelf]);
});

test("a manifest another site cannot read is an error", async () => {
  const fetchImpl = fakeFetch((url, init, answer) => (url.endsWith("shanti-medical-t1.onrender.com/agent-manifest.json") ? { ...answer, headers: { "content-type": "application/json" } } : answer));
  const result = await checkProduction({ production, directory, fetchImpl, runPartnerCheck: partnerOk });
  assert.ok(result.errors.some((line) => line.includes("shanti_medical") && line.includes("Access-Control-Allow-Origin")), result.errors.join("\n"));
});

test("a shop API that answers a cross-site request is an error", async () => {
  const fetchImpl = fakeFetch((url, init, answer) => (url.includes("night-owl-pharmacy-t1") && url.includes("/api/stock") && (init.headers || {})["sec-fetch-site"] === "cross-site" ? { ...answer, status: 200 } : answer));
  const result = await checkProduction({ production, directory, fetchImpl, runPartnerCheck: partnerOk });
  assert.ok(result.errors.some((line) => line.includes("night_owl_pharmacy") && line.includes("cross-site")), result.errors.join("\n"));
});

test("a local address in a public file, a shop not marked demo and a failing partner check are all errors", async () => {
  const fetchImpl = fakeFetch((url, init, answer) => {
    if (url.endsWith("nearshelf-t1.onrender.com/agent-manifest.json")) {
      return { ...answer, body: `${answer.body} http://localhost:8081` };
    }
    if (url.endsWith("jeevan-chemist-t1.onrender.com/shop.json")) {
      return { ...answer, body: JSON.stringify({ demo: false, network: "x" }) };
    }
    return answer;
  });
  const result = await checkProduction({ production, directory, fetchImpl, runPartnerCheck: async () => ({ code: 1, output: "ERROR: no bridge" }) });
  assert.ok(result.errors.some((line) => line.includes("nearshelf") && line.includes("local")), "local address");
  assert.ok(result.errors.some((line) => line.includes("jeevan_chemist") && line.includes("demo")), "demo flag");
  assert.ok(result.errors.some((line) => line.includes("ERROR: no bridge")), "partner check");
});
