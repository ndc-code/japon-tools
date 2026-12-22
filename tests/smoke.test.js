import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("estructura base existe", () => {
  for (const f of ["index.html", "src/main.js", "src/styles.css"]) {
    assert.ok(fs.existsSync(f), `falta ${f}`);
  }
  const html = fs.readFileSync("index.html", "utf8");
  assert.ok(html.includes('href="./src/pages/conversor/conversor.html"'));
  assert.ok(html.includes('href="./src/pages/traductor/traductor.html"'));
  assert.ok(html.includes('href="./src/pages/trenes/trenes.html"'));
});
