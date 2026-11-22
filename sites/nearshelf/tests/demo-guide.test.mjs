// The demo guide: one page that tells a judge what each Neem Chowk site is and what to try.
// Run: node --test "sites/nearshelf/tests/*.test.mjs"
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import directory from "../directory/neem-chowk.json" with { type: "json" };

const guide = await readFile(new URL("../demo.html", import.meta.url), "utf8");
const home = await readFile(new URL("../index.html", import.meta.url), "utf8");

test("the guide links every site in the places directory, with its manifest, and each shop's counter and dashboard", () => {
  assert.ok(guide.includes('href="./"') && guide.includes('href="agent-manifest.json"'), "NearShelf itself");
  for (const place of directory.places) {
    const pages = ["", "agent-manifest.json"];
    if (place.category !== "parts_catalogue") {
      pages.push("counter.html", "dashboard.html");
    }
    for (const page of pages) {
      const href = new URL(page, place.page).href;
      assert.ok(guide.includes(`href="${href}"`), `${place.name}: ${href}`);
    }
  }
});

test("the guide gives the three things to try and the demo notes", () => {
  for (const words of ["Children's paracetamol syrup", "ORS sachets", "Collected", "made-up name", "Reset demo stock", "60 minutes", "India time", "open 24 hours", "fictional"]) {
    assert.ok(guide.includes(words), words);
  }
});

test("NearShelf's page leads to the guide", () => {
  assert.match(home, /href="demo\.html"/);
});
