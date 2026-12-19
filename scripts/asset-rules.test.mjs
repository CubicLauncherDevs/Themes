import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  findForbiddenAssetErrors,
  isAnimatedPng,
  isAnimatedWebp,
} from "./asset-rules.mjs";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function pngChunk(type, data = Buffer.alloc(0)) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  return Buffer.concat([length, Buffer.from(type, "ascii"), data, Buffer.alloc(4)]);
}

function webpChunk(fourcc, data = Buffer.alloc(0)) {
  const header = Buffer.alloc(8);
  header.write(fourcc, 0, 4, "ascii");
  header.writeUInt32LE(data.length, 4);
  const padding = data.length % 2 === 1 ? Buffer.alloc(1) : Buffer.alloc(0);
  return Buffer.concat([header, data, padding]);
}

function riffWebp(chunks) {
  const body = Buffer.concat([Buffer.from("WEBP", "ascii"), ...chunks]);
  const header = Buffer.alloc(8);
  header.write("RIFF", 0, 4, "ascii");
  header.writeUInt32LE(body.length, 4);
  return Buffer.concat([header, body]);
}

function createFixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cubic-assets-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

function writeFile(root, relativePath, content) {
  const absolutePath = path.join(root, relativePath);
  fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
  fs.writeFileSync(absolutePath, content);
  return relativePath;
}

const staticPng = Buffer.concat([
  PNG_SIGNATURE,
  pngChunk("IHDR", Buffer.alloc(13)),
  pngChunk("IDAT", Buffer.alloc(1)),
  pngChunk("IEND"),
]);

const animatedPng = Buffer.concat([
  PNG_SIGNATURE,
  pngChunk("IHDR", Buffer.alloc(13)),
  pngChunk("acTL", Buffer.alloc(8)),
  pngChunk("IDAT", Buffer.alloc(1)),
  pngChunk("IEND"),
]);

const staticWebp = riffWebp([webpChunk("VP8L", Buffer.alloc(3))]);
const animatedWebp = riffWebp([
  webpChunk("VP8X", Buffer.alloc(10)),
  webpChunk("ANIM", Buffer.alloc(6)),
  webpChunk("ANMF", Buffer.alloc(16)),
]);

test("detecta PNG animados por el chunk acTL", () => {
  assert.equal(isAnimatedPng(staticPng), false);
  assert.equal(isAnimatedPng(animatedPng), true);
  assert.equal(isAnimatedPng(Buffer.from("not a png")), false);
});

test("detecta WebP animados por los chunks ANIM/ANMF", () => {
  assert.equal(isAnimatedWebp(staticWebp), false);
  assert.equal(isAnimatedWebp(animatedWebp), true);
  assert.equal(isAnimatedWebp(Buffer.from("not a webp")), false);
});

test("rechaza CSS, GIF, APNG y WebP animados en archivos modificados", (t) => {
  const root = createFixture(t);
  const files = [
    writeFile(root, "src/A/T/V1/Inject.css", "body {}"),
    writeFile(root, "src/A/T/V1/bg.gif", Buffer.from("GIF89a")),
    writeFile(root, "src/A/T/V1/bg.png", animatedPng),
    writeFile(root, "src/A/T/V1/bg.webp", animatedWebp),
    writeFile(root, "src/A/T/V1/static.png", staticPng),
    writeFile(root, "src/A/T/V1/static.webp", staticWebp),
    writeFile(root, "src/A/T/V1/theme.md", "# Tema"),
  ];

  const errors = findForbiddenAssetErrors(files, root);
  assert.equal(errors.length, 4);
  assert.ok(errors.some((error) => error.includes("Inject.css")));
  assert.ok(errors.some((error) => error.includes("bg.gif")));
  assert.ok(errors.some((error) => error.includes("bg.png")));
  assert.ok(errors.some((error) => error.includes("bg.webp")));
  assert.ok(!errors.some((error) => error.includes("static.png")));
  assert.ok(!errors.some((error) => error.includes("static.webp")));
  assert.ok(!errors.some((error) => error.includes("theme.md")));
});

test("no genera errores sin archivos prohibidos", (t) => {
  const root = createFixture(t);
  const files = [
    writeFile(root, "src/A/T/V1/bg.png", staticPng),
    writeFile(root, "src/A/T/V1/theme.md", "# Tema"),
  ];
  assert.deepEqual(findForbiddenAssetErrors(files, root), []);
});
