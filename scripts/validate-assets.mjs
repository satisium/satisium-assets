#!/usr/bin/env node
/**
 * Zero-dependency CDN asset validator for satisium-assets.
 * Enforces scopes.json, Cloudflare Pages _headers, size caps,
 * kebab-case paths, banned raw formats, no-LFS, and immutable overwrites.
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = process.cwd();
const BANNED_EXTENSIONS = new Set([
  ".mov",
  ".bmp",
  ".psd",
  ".tiff",
  ".wav",
  ".avi",
  ".raw",
  ".ai",
  ".fig",
]);
const IMAGE_EXTENSIONS = new Set([".webp", ".avif", ".png", ".jpg", ".jpeg"]);
const VIDEO_EXTENSIONS = new Set([".mp4", ".webm"]);
const NON_MEDIA_BASENAMES = new Set(["_headers", "404.html", "index.html", "robots.txt", ".gitkeep", "LICENSE.md"]);
const NON_MEDIA_EXTENSIONS = new Set([".md", ".html", ".txt"]);
const LFS_HEADER = "version https://git-lfs.github.com/spec/v1";

function parseArgs(argv) {
  let baseSha = null;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--base-sha" && argv[i + 1]) {
      baseSha = argv[i + 1];
      i += 1;
    } else if (argv[i].startsWith("--base-sha=")) {
      baseSha = argv[i].slice("--base-sha=".length);
    }
  }
  return { baseSha };
}

function walkFiles(dir, { skipGit = true } = {}) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipGit && entry.name === ".git") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, { skipGit }));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

function parseHeadersImmutableScopes(headersContent) {
  const immutableScopes = new Set();
  const lines = headersContent.split(/\r?\n/);
  let currentPath = null;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      if (!line) currentPath = null;
      continue;
    }
    if (!rawLine.startsWith(" ") && !rawLine.startsWith("\t")) {
      currentPath = line;
      continue;
    }
    if (currentPath && /^\/([a-z0-9-]+)\/\*$/.test(currentPath)) {
      const scope = currentPath.slice(1, -2);
      if (/^cache-control\s*:/i.test(line) && /\bimmutable\b/i.test(line)) {
        immutableScopes.add(scope);
      }
    }
  }
  return immutableScopes;
}

function isLfsPointer(filePath, size) {
  if (size > 512) return false;
  const fd = fs.openSync(filePath, "r");
  try {
    const buf = Buffer.alloc(Math.min(size, 128));
    fs.readSync(fd, buf, 0, buf.length, 0);
    return buf.toString("utf8").startsWith(LFS_HEADER);
  } finally {
    fs.closeSync(fd);
  }
}

function main() {
  const { baseSha } = parseArgs(process.argv.slice(2));
  const errors = [];
  const warnings = [];

  // 1. Validate scopes.json
  const scopesPath = path.join(ROOT, "scopes.json");
  if (!fs.existsSync(scopesPath)) {
    console.error("FAIL: Missing scopes.json at repo root.");
    process.exit(1);
  }

  let config;
  try {
    config = JSON.parse(fs.readFileSync(scopesPath, "utf8"));
  } catch (err) {
    console.error(`FAIL: Invalid JSON in scopes.json: ${err.message}`);
    process.exit(1);
  }

  if (
    typeof config !== "object" ||
    config === null ||
    typeof config.output_dir !== "string" ||
    typeof config.limits !== "object" ||
    typeof config.scopes !== "object"
  ) {
    console.error("FAIL: scopes.json is missing required fields (output_dir, limits, scopes).");
    process.exit(1);
  }

  const publicDir = path.join(ROOT, config.output_dir);
  const hardCapBytes = (config.limits.hard_cap_mib ?? 15) * 1024 * 1024;
  const warnImageBytes = (config.limits.warn_image_kb ?? 500) * 1024;
  const warnVideoBytes = (config.limits.warn_video_mb ?? 5) * 1024 * 1024;
  const registeredScopes = Object.keys(config.scopes);

  // 2. Legacy v2/ guard
  if (fs.existsSync(path.join(ROOT, "v2"))) {
    errors.push("Legacy v2/ directory is still present at repo root.");
  }

  // 3. Required Cloudflare Pages & brand files
  const requiredFiles = [
    path.join(config.output_dir, "_headers"),
    path.join(config.output_dir, "404.html"),
    path.join(config.output_dir, "index.html"),
    path.join(config.output_dir, "robots.txt"),
    path.join(config.output_dir, "brand", "LICENSE.md"),
  ];
  for (const rel of requiredFiles) {
    if (!fs.existsSync(path.join(ROOT, rel))) {
      errors.push(`Missing required file: ${rel}`);
    }
  }

  // 4. Scope directory & _headers parity
  const headersPath = path.join(publicDir, "_headers");
  const immutableScopes = fs.existsSync(headersPath)
    ? parseHeadersImmutableScopes(fs.readFileSync(headersPath, "utf8"))
    : new Set();

  if (!fs.existsSync(publicDir)) {
    errors.push(`Missing output directory: ${config.output_dir}/`);
  } else {
    for (const entry of fs.readdirSync(publicDir, { withFileTypes: true })) {
      if (entry.isDirectory() && !Object.prototype.hasOwnProperty.call(config.scopes, entry.name)) {
        errors.push(`Unregistered scope directory in ${config.output_dir}/: ${entry.name}`);
      }
    }
  }

  for (const scope of registeredScopes) {
    const scopeDir = path.join(publicDir, scope);
    if (!fs.existsSync(scopeDir) || !fs.statSync(scopeDir).isDirectory()) {
      errors.push(`Registered scope "${scope}" is missing directory ${config.output_dir}/${scope}/`);
    }
    if (!immutableScopes.has(scope)) {
      errors.push(`Scope "${scope}" is missing an immutable Cache-Control rule (/${scope}/*) in ${config.output_dir}/_headers`);
    }
  }

  // 5. Repo-wide checks (banned raw extensions & Git LFS)
  const gitattributesPath = path.join(ROOT, ".gitattributes");
  if (fs.existsSync(gitattributesPath)) {
    const attrs = fs.readFileSync(gitattributesPath, "utf8");
    if (attrs.includes("filter=lfs")) {
      errors.push(".gitattributes contains filter=lfs (Git LFS is forbidden).");
    }
  }

  const allRepoFiles = walkFiles(ROOT);
  for (const full of allRepoFiles) {
    const rel = path.relative(ROOT, full).replaceAll(path.sep, "/");
    const ext = path.extname(full).toLowerCase();
    const stat = fs.statSync(full);

    if (BANNED_EXTENSIONS.has(ext)) {
      errors.push(`Banned raw file extension (${ext}): ${rel}`);
    }
    if (isLfsPointer(full, stat.size)) {
      errors.push(`Git LFS pointer detected: ${rel}`);
    }
  }

  // 6. Public media checks (size caps, kebab-case, soft warnings)
  const publicFiles = walkFiles(publicDir);
  let totalPublicBytes = 0;

  for (const full of publicFiles) {
    const relFromPublic = path.relative(publicDir, full).replaceAll(path.sep, "/");
    const relFromRoot = path.relative(ROOT, full).replaceAll(path.sep, "/");
    const stat = fs.statSync(full);
    const ext = path.extname(full).toLowerCase();
    const base = path.basename(full);
    totalPublicBytes += stat.size;

    if (stat.size > hardCapBytes) {
      const mib = (stat.size / (1024 * 1024)).toFixed(2);
      errors.push(`Exceeds ${config.limits.hard_cap_mib ?? 15} MiB hard cap (${mib} MiB): ${relFromRoot}`);
    }

    // Kebab-case check inside public/<scope>/ (excluding .gitkeep and LICENSE.md)
    const parts = relFromPublic.split("/");
    if (parts.length > 1 && base !== ".gitkeep" && base !== "LICENSE.md") {
      for (const seg of parts) {
        if (/[A-Z\s]/.test(seg)) {
          errors.push(`Non-kebab-case path segment "${seg}" in: ${relFromRoot}`);
          break;
        }
      }
    }

    if (IMAGE_EXTENSIONS.has(ext) && stat.size > warnImageBytes) {
      const kb = (stat.size / 1024).toFixed(1);
      warnings.push(`Image > ${config.limits.warn_image_kb ?? 500} KB (${kb} KB): ${relFromRoot}`);
    } else if (VIDEO_EXTENSIONS.has(ext) && stat.size > warnVideoBytes) {
      const mb = (stat.size / (1024 * 1024)).toFixed(2);
      warnings.push(`Video > ${config.limits.warn_video_mb ?? 5} MB (${mb} MiB): ${relFromRoot}`);
    }
  }

  // 7. Immutable Cache Overwrite Guard (--base-sha <sha>)
  if (baseSha) {
    let diffOut = "";
    try {
      diffOut = execFileSync(
        "git",
        ["diff", "--name-status", "--diff-filter=M", `${baseSha}...HEAD`, "--", `${config.output_dir}/`],
        { cwd: ROOT, encoding: "utf8" }
      );
    } catch (err) {
      errors.push(`Failed to run git diff against --base-sha ${baseSha}: ${err.message}`);
    }

    for (const line of diffOut.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const [, filePath] = line.split(/\t+/);
      if (!filePath) continue;
      const base = path.basename(filePath);
      const ext = path.extname(filePath).toLowerCase();
      if (NON_MEDIA_BASENAMES.has(base) || NON_MEDIA_EXTENSIONS.has(ext)) {
        continue;
      }
      errors.push(
        `Immutable overwrite detected (${filePath}). Use a versioned filename (-v2${ext}) instead of modifying live media in place.`
      );
    }
  }

  for (const warn of warnings) {
    console.warn(`WARN: ${warn}`);
  }
  for (const err of errors) {
    console.error(`ERROR: ${err}`);
  }

  const totalMiB = (totalPublicBytes / (1024 * 1024)).toFixed(2);
  const summary = `Validated ${publicFiles.length} files across ${registeredScopes.length} scopes (${totalMiB} MiB), ${errors.length} hard violations, ${warnings.length} soft warnings.`;

  if (errors.length > 0) {
    console.error(`FAIL: ${summary}`);
    process.exit(1);
  }

  console.log(`OK: ${summary}`);
}

main();
