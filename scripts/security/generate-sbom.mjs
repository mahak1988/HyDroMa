/**
 * SBOM generator (NOJIN SHIELD S16 wave, priority P2 — finding F-02). Stdlib
 * only. Produces a CycloneDX 1.5 JSON bill of materials from:
 *   - pnpm-lock.yaml `packages:` section (external npm dependencies, pinned
 *     by the frozen lockfile),
 *   - workspace package.json files (first-party apps/packages/services),
 *   - engines/<name>/pyproject.toml [project] dependencies + optional-dependencies
 *     (declared Python requirements — currently unpinned, which is itself an
 *     honest SCA finding recorded in the wave report).
 *
 * Scope honesty (v1): flat component inventory (no transitive Python tree,
 * no hash digest list). Run after dependency changes:
 *   node scripts/security/generate-sbom.mjs            # writes artifacts/sbom.json
 *   node scripts/security/generate-sbom.mjs --stdout   # print instead of write
 *
 * Run: node --test scripts/security/generate-sbom.test.mjs
 */
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

/** Split `@scope/name@1.2.3` / `name@1.2.3` lockfile keys into {name, version}. */
export function splitLockfileKey(key) {
  const cleaned = String(key).trim().replace(/^'|'$/gu, "");
  const at = cleaned.lastIndexOf("@");
  if (at <= 0) return null; // no version part (workspace links, file:)
  const name = cleaned.slice(0, at);
  const version = cleaned.slice(at + 1);
  if (!name || !version || /[\\/]/u.test(version)) return null;
  return { name, version };
}

/**
 * Extract entries from ALL top-level `packages:` sections of a pnpm v9
 * lockfile (text), deduplicated. Entries live at two-space indent; a section
 * ends at the next top-level key. The committed lockfile currently contains
 * duplicated section sets (an anomaly recorded in the NS-M-002 report), so
 * every `packages:` section is honoured and merged (later entries win).
 */
export function parseLockfilePackages(lockfileText) {
  const lines = String(lockfileText).split(/\r?\n/u);
  const components = [];
  const seen = new Set();
  let inPackages = false;
  for (const line of lines) {
    if (/^\S/u.test(line)) {
      inPackages = line.trimEnd() === "packages:";
      continue;
    }
    if (!inPackages) continue;
    const entry = /^ {2}'?([^:]+)'?:$/u.exec(line);
    if (!entry) continue;
    const split = splitLockfileKey(entry[1]);
    if (!split) continue;
    const key = `${split.name}@${split.version}`;
    if (seen.has(key)) continue;
    seen.add(key);
    components.push(split);
  }
  return components;
}

/** Parse [project] name/version/dependencies + optional-dependencies from pyproject.toml (subset). */
export function parsePyproject(text) {
  const out = { name: null, version: null, dependencies: [], optionalDependencies: {} };
  const name = /^name = "([^"]+)"/um.exec(text);
  const version = /^version = "([^"]+)"/um.exec(text);
  if (name) out.name = name[1];
  if (version) out.version = version[1];
  const deps = /^dependencies = \[([^\]]*)\]/ums.exec(text);
  if (deps) {
    out.dependencies = [...deps[1].matchAll(/"([^"]+)"/gu)].map((m) => m[1]);
  }
  // Optional-dependencies section: a bracketed array value may itself contain
  // "]" (extras like uvicorn[standard]), so section members are read line by
  // line until the next section header instead of one greedy regex.
  const lines = String(text).split(/\r?\n/u);
  let inOptional = false;
  for (const line of lines) {
    if (/^\[/u.test(line)) {
      inOptional = line.trim() === "[project.optional-dependencies]";
      continue;
    }
    if (!inOptional) continue;
    const member = /^(\w+)\s*=\s*\[(.*)\]\s*$/u.exec(line);
    if (member) out.optionalDependencies[member[1]] = [...member[2].matchAll(/"([^"]+)"/gu)].map((m) => m[1]);
  }
  return out;
}

function readWorkspacePackages(root) {
  const out = [];
  const rootPkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  out.push({ name: rootPkg.name ?? rootPkg.description ?? "eco-nojin", version: rootPkg.version ?? null, type: "application" });
  for (const dir of ["apps", "packages", "services"]) {
    const base = path.join(root, dir);
    let entries = [];
    try {
      entries = readdirSync(base, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const manifest = path.join(base, entry.name, "package.json");
      try {
        const pkg = JSON.parse(readFileSync(manifest, "utf8"));
        out.push({ name: pkg.name ?? `${dir}/${entry.name}`, version: pkg.version ?? null, type: dir === "services" ? "application" : "library" });
      } catch {
        // workspace member without a package.json — skipped deliberately
      }
    }
  }
  return out;
}

export function buildSbom(root = process.cwd(), { nowIso = new Date().toISOString() } = {}) {
  const npmComponents = parseLockfilePackages(readFileSync(path.join(root, "pnpm-lock.yaml"), "utf8"));
  const workspace = readWorkspacePackages(root);

  const components = [];
  for (const { name, version } of npmComponents) {
    components.push({
      type: "library",
      name,
      version,
      purl: `pkg:npm/${encodeURIComponent(name).replace(/%40/u, "@")}@${version}`,
      properties: [{ name: "eco-nojin:source", value: "pnpm-lock.yaml (frozen)" }],
    });
  }
  for (const pkg of workspace) {
    components.push({
      type: pkg.type,
      name: pkg.name,
      version: pkg.version,
      ...(pkg.version ? { purl: `pkg:npm/${encodeURIComponent(pkg.name).replace(/%40/u, "@")}@${pkg.version}` } : {}),
      properties: [{ name: "eco-nojin:source", value: "workspace package.json (first-party)" }],
    });
  }
  const enginesDir = path.join(root, "engines");
  try {
    for (const entry of readdirSync(enginesDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const pyprojectPath = path.join(enginesDir, entry.name, "pyproject.toml");
      let parsed;
      try {
        parsed = parsePyproject(readFileSync(pyprojectPath, "utf8"));
      } catch {
        continue;
      }
      const declared = [...parsed.dependencies, ...Object.values(parsed.optionalDependencies).flat()];
      components.push({
        type: "application",
        name: parsed.name ?? `engines/${entry.name}`,
        version: parsed.version,
        ...(parsed.version ? { purl: `pkg:pypi/${parsed.name}@${parsed.version}` } : {}),
        properties: [
          { name: "eco-nojin:source", value: "engines/*/pyproject.toml (first-party)" },
          {
            name: "eco-nojin:declared-python-dependencies",
            value: declared.length ? declared.join(", ") : "(none in [project])",
          },
        ],
      });
    }
  } catch {
    // no engines/ directory in this checkout
  }

  components.sort((a, b) => (a.purl ?? a.name).localeCompare(b.purl ?? b.name));
  return {
    bomFormat: "CycloneDX",
    specVersion: "1.5",
    serialNumber: `urn:uuid:${randomUUID()}`,
    version: 1,
    metadata: {
      timestamp: nowIso,
      tools: [{ vendor: "Eco Nojin", name: "scripts/security/generate-sbom.mjs", version: "1.0.0" }],
      component: {
        type: "application",
        name: "eco-nojin/HyDroMa",
        version: workspace[0]?.version ?? null,
        properties: [
          { name: "eco-nojin:sbom-scope", value: "npm lockfile + workspace manifests + engines pyproject (v1, flat)" },
        ],
      },
    },
    components,
  };
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll("\\", "/").split("/").pop());
if (isMain) {
  const args = process.argv.slice(2);
  const bom = buildSbom(process.cwd());
  if (args.includes("--stdout")) {
    console.log(JSON.stringify(bom, null, 2));
  } else {
    const target = path.join(process.cwd(), "artifacts", "sbom.json");
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, JSON.stringify(bom, null, 2));
    console.log(`generate-sbom: ${bom.components.length} components → ${path.relative(process.cwd(), target)}`);
  }
}
