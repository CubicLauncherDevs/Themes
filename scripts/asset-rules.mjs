import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const FORBIDDEN_EXTENSIONS = new Map([
  [".css", "no se permiten archivos CSS en los temas."],
  [".gif", "no se permiten imágenes GIF."],
  [".apng", "no se permiten PNG animados (APNG)."],
]);

export function collectChangedSourceFiles({ baseRef = "origin/master", cwd = process.cwd() } = {}) {
  const args = ["diff", "--name-only", "--diff-filter=ACMR", "-z"];
  let output;

  try {
    output = execFileSync("git", [...args, `${baseRef}...HEAD`, "--", "src/"], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    output = execFileSync("git", [...args, baseRef, "HEAD", "--", "src/"], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  }

  return output.split("\0").filter(Boolean);
}

export function isAnimatedPng(buffer) {
  const data = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (data.length < 8 || !data.subarray(0, 8).equals(PNG_SIGNATURE)) return false;

  let offset = 8;
  while (offset + 12 <= data.length) {
    const length = data.readUInt32BE(offset);
    const type = data.toString("ascii", offset + 4, offset + 8);

    if (type === "acTL") return true;
    if (type === "IDAT" || type === "IEND") return false;

    const next = offset + 12 + length;
    if (next <= offset || next > data.length) return false;
    offset = next;
  }

  return false;
}

export function isAnimatedWebp(buffer) {
  const data = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (data.length < 12) return false;
  if (data.toString("ascii", 0, 4) !== "RIFF") return false;
  if (data.toString("ascii", 8, 12) !== "WEBP") return false;

  const riffSize = data.readUInt32LE(4);
  const end = Math.min(data.length, 8 + riffSize);
  let offset = 12;

  while (offset + 8 <= end) {
    const fourcc = data.toString("ascii", offset, offset + 4);
    const size = data.readUInt32LE(offset + 4);

    if (fourcc === "ANIM" || fourcc === "ANMF") return true;

    const next = offset + 8 + size + (size % 2);
    if (next <= offset || next > end) return false;
    offset = next;
  }

  return false;
}

export function findForbiddenAssetErrors(files, root = process.cwd()) {
  const errors = [];

  for (const file of files) {
    const normalized = file.split(path.sep).join("/");
    const ext = path.extname(normalized).toLowerCase();
    const extensionError = FORBIDDEN_EXTENSIONS.get(ext);

    if (extensionError) {
      errors.push(`\`${normalized}\`: ${extensionError}`);
      continue;
    }

    if (ext !== ".png" && ext !== ".webp") continue;

    let buffer;
    try {
      buffer = fs.readFileSync(path.resolve(root, normalized));
    } catch {
      continue;
    }

    if (ext === ".png" && isAnimatedPng(buffer)) {
      errors.push(`\`${normalized}\`: no se permiten PNG animados (APNG).`);
    } else if (ext === ".webp" && isAnimatedWebp(buffer)) {
      errors.push(`\`${normalized}\`: no se permiten WebP animados.`);
    }
  }

  return errors;
}
