import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

function precacheList() {
  const sw = fs.readFileSync("sw.js", "utf8");
  const block = sw.match(/const PRECACHE = \[([\s\S]*?)\];/);
  assert.ok(block, "sw.js no define PRECACHE");
  return [...block[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

test("cada ruta de PRECACHE existe", () => {
  for (const p of precacheList()) {
    if (p === "./") continue;
    assert.ok(fs.existsSync(p), `PRECACHE apunta a algo que no existe: ${p}`);
  }
});

test("todos los archivos de la app están en PRECACHE", () => {
  const list = new Set(precacheList());
  const files = [
    "index.html",
    "manifest.webmanifest",
    ...walk("src").filter((f) => /\.(html|css|js|svg|png)$/.test(f)),
  ].map((f) => "./" + f.split(path.sep).join("/"));
  for (const f of files) assert.ok(list.has(f), `falta en PRECACHE: ${f}`);
});

test("el SW baja copias frescas al instalar y revalida en segundo plano", () => {
  const sw = fs.readFileSync("sw.js", "utf8");
  assert.match(sw, /cache: "reload"/, "addAll debe saltear el cache HTTP");
  assert.match(sw, /cache\.put\(/, "debe actualizar el cache con la respuesta de red (stale-while-revalidate)");
  assert.match(sw, /fetch\(request, \{ cache: "no-cache" \}\)/, "la revalidación debe consultar al servidor, no al cache HTTP");
  assert.match(sw, /request\.mode === "navigate"/, "las navegaciones offline deben caer en index.html");
});
