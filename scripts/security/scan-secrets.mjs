/**
 * Local secret scanner (NOJIN SHIELD S16 wave, priority P2 — finding F-02:
 * "no SAST, SCA, secret scanning, SBOM anywhere"). Stdlib only.
 *
 * Scope honesty (v1): high-confidence token signatures, private-key blocks,
 * inline URL credentials and generic secret-named string literals with
 * high-entropy values. Entropy-only detection (no name hint) is registered as
 * future work — v1 prefers false negatives over a noisy gate that people
 * learn to ignore. Committed lockfiles are excluded: pnpm integrity hashes
 * are hex digests by design, not secrets.
 *
 * Usage:
 *   node scripts/security/scan-secrets.mjs            # scan, exit 1 on findings
 *   node scripts/security/scan-secrets.mjs --json     # machine-readable output
 *   node scripts/security/scan-secrets.mjs --file X   # scan a single file
 *
 * Run: node --test scripts/security/scan-secrets.test.mjs
 */
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

export const SECRET_PATTERNS = [
  { id: "aws-access-key", pattern: /AKIA[0-9A-Z]{16}/u, note: "AWS access key id" },
  { id: "github-token", pattern: /gh[pousr]_[A-Za-z0-9]{36,255}/u, note: "GitHub token" },
  { id: "github-fine-grained", pattern: /github_pat_[A-Za-z0-9_]{22,255}/u, note: "GitHub fine-grained PAT" },
  { id: "openai-style-key", pattern: /(?<![A-Za-z0-9_-])sk-[A-Za-z0-9-]{20,255}/u, note: "OpenAI-style API key" },
  { id: "slack-token", pattern: /xox[bpars]-[A-Za-z0-9-]{10,255}/u, note: "Slack token" },
  { id: "private-key-block", pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/u, note: "private key block" },
  { id: "url-credentials", pattern: /[a-z][a-z0-9+.-]*:\/\/[^\/\s:@]+:[^@\s]{8,}@/u, note: "credentials embedded in a URL" },
  {
    id: "secret-named-literal",
    pattern: /(?:api[_-]?key|secret|pass(?:word)?|token|credential)["']?\s*[:=]\s*["']([A-Za-z0-9+/=_-]{24,})["']/iu,
    note: "high-entropy literal assigned to a secret-named identifier",
  },
];

const EXCLUDED_FILES = new Set([
  "pnpm-lock.yaml", "package-lock.json", "yarn.lock", "poetry.lock",
]);
const EXCLUDED_DIR_PARTS = new Set([
  "node_modules", "dist", "build", ".git", "coverage", "artifacts",
  "upstream-archives", "upstream-registry", ".pnpm-store",
]);
const BINARY_EXTENSIONS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".woff", ".woff2", ".ttf",
  ".otf", ".eot", ".mp4", ".mp3", ".zip", ".gz", ".tgz", ".tar", ".pdf",
  ".sqlite", ".db", ".wasm", ".map",
]);

/** Entropy (bits per char) of a string — distinguishes real secrets from prose. */
export function shannonEntropy(text) {
  if (!text) return 0;
  const counts = new Map();
  for (const char of text) counts.set(char, (counts.get(char) ?? 0) + 1);
  let entropy = 0;
  for (const count of counts.values()) {
    const p = count / text.length;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

const PROSE_HINT = /\s/u; // whitespace in the value means prose, not a token

/**
 * Scan one file's text. Returns findings: { file, line, id, note, snippet }.
 * `secret-named-literal` only fires when the value also looks machine-generated
 * (entropy >= 3.8 bits/char, no whitespace) to keep prose/test fixtures clean.
 */
export function scanText(text, file = "<memory>") {
  const findings = [];
  const lines = String(text).split(/\r?\n/u);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    for (const { id, pattern, note } of SECRET_PATTERNS) {
      const match = pattern.exec(line);
      if (!match) continue;
      if (id === "secret-named-literal") {
        const value = match[1] ?? "";
        if (PROSE_HINT.test(value)) continue;
        // 3.8 bits/char separates machine-generated tokens (>= ~4.0 for 24+
        // chars) from human-readable fixture passwords (~3.3-3.7).
        if (shannonEntropy(value) < 3.8) continue;
      }
      findings.push({
        file,
        line: index + 1,
        id,
        note,
        snippet: line.slice(0, 160),
      });
      break; // one finding per line is enough for a human report
    }
  }
  return findings;
}

const isExcluded = (filePath) => {
  const parts = filePath.split(/[\\/]/u);
  if (parts.some((part) => EXCLUDED_DIR_PARTS.has(part))) return true;
  if (EXCLUDED_FILES.has(path.basename(filePath))) return true;
  if (BINARY_EXTENSIONS.has(path.extname(filePath).toLowerCase())) return true;
  return false;
};

function listFiles(root) {
  const git = spawnSync("git", ["ls-files", "-z"], { cwd: root });
  if (git.status === 0) {
    return git.stdout.toString("utf8").split("\0").filter(Boolean);
  }
  // Fallback (no git): walk the tree, honouring the same exclusions.
  const out = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".git")) continue;
      const full = path.join(dir, entry.name);
      const rel = path.relative(root, full);
      if (entry.isDirectory()) { if (!isExcluded(rel)) walk(full); continue; }
      if (!isExcluded(rel)) out.push(rel);
    }
  };
  walk(root);
  void statSync;
  return out;
}

export function scanRepo(root = process.cwd(), { singleFile } = {}) {
  const files = singleFile ? [singleFile] : listFiles(root);
  const findings = [];
  let scanned = 0;
  for (const rel of files) {
    if (isExcluded(rel)) continue;
    let text;
    try {
      text = readFileSync(path.join(root, rel), "utf8");
    } catch {
      continue; // unreadable (deleted mid-scan / permission) — not a finding
    }
    scanned += 1;
    findings.push(...scanText(text, rel));
  }
  return { scanned, findings };
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll("\\", "/").split("/").pop());
if (isMain) {
  const args = process.argv.slice(2);
  const singleFile = args.includes("--file") ? args[args.indexOf("--file") + 1] : undefined;
  const asJson = args.includes("--json");
  const { scanned, findings } = scanRepo(process.cwd(), { singleFile });
  if (asJson) {
    console.log(JSON.stringify({ scannedFiles: scanned, findingCount: findings.length, findings }, null, 2));
  } else {
    console.log(`scan-secrets: ${scanned} files scanned, ${findings.length} finding(s)`);
    for (const finding of findings) {
      console.log(`  [${finding.id}] ${finding.file}:${finding.line} — ${finding.note}`);
      console.log(`    ${finding.snippet}`);
    }
  }
  if (findings.length > 0) {
    if (!asJson) {
      console.error("scan-secrets: FAIL — secrets detected. Rotate the credential, remove it from history and commit via a documented config surface instead.");
    }
    process.exitCode = 1;
  } else if (!asJson) {
    console.log("scan-secrets: PASS — no secret signatures found.");
  }
}
