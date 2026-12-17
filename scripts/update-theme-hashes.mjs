#!/usr/bin/env node
// scripts/update-theme-hashes.mjs
// Recalcula los hashes deterministas de themes.json a partir de src/ y las
// URLs existentes, sin subir assets a R2.

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildThemeRegistry, computeCatalogHashes } from "./theme-registry.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const THEMES_JSON = join(ROOT, "themes.json");
const check = process.argv.includes("--check");

const themes = JSON.parse(readFileSync(THEMES_JSON, "utf8"));
const registry = buildThemeRegistry(join(ROOT, "src"));
computeCatalogHashes(themes, { registry, repoRoot: ROOT });

const next = JSON.stringify(themes, null, 2) + "\n";

if (check) {
  const current = readFileSync(THEMES_JSON, "utf8");
  if (current !== next) {
    console.error("✗ themes.json tiene hashes desactualizados");
    process.exit(1);
  }
  console.log(`✓ Hashes actualizados (${themes.length} temas)`);
} else {
  writeFileSync(THEMES_JSON, next);
  console.log(`✓ Hashes actualizados para ${themes.length} temas`);
}
