#!/usr/bin/env node

import path from "node:path";
import { fileURLToPath } from "node:url";
import { collectChangedSourceFiles, findForbiddenAssetErrors } from "./asset-rules.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let baseRef = process.env.BASE_REF || "origin/master";
if (!baseRef || /^0+$/.test(baseRef)) baseRef = "HEAD~1";

let files;
try {
  files = collectChangedSourceFiles({ baseRef, cwd: ROOT });
} catch (error) {
  console.error(
    `No se pudo calcular el diff contra \`${baseRef}\`: ${error instanceof Error ? error.message : String(error)}`
  );
  process.exit(1);
}

const errors = findForbiddenAssetErrors(files, ROOT);
if (errors.length > 0) {
  console.error("❌ Se detectaron archivos no permitidos:");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`✓ Sin CSS ni imágenes animadas en ${files.length} archivo(s) modificado(s).`);
