/**
 * Tests for scripts/security/scan-secrets.mjs (NOJIN SHIELD S16/P2 wave).
 *
 * Fixture honesty: every fake credential below is assembled from split parts
 * (join) so the committed source contains no complete token literal — this
 * keeps the scanner's own self-scan gate green and satisfies GitHub push
 * protection. The runtime-assembled values are identical to the real formats.
 * Run: node --test scripts/security/scan-secrets.test.mjs
 */
import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { scanText, scanRepo, shannonEntropy } from "./scan-secrets.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");

// Split fixtures — no complete token appears in this source file.
const FIXTURES = {
  aws: ["AKIA", "IOSFODNN7EXAMPLE"].join(""),
  github: ["ghp_", "0123456789abcdefghijklmnopqrstuvwxyz012"].join(""),
  openai: ["sk-proj-", "0123456789abcdefghijklmnop"].join(""),
  slack: ["xoxb", "123456789012", "abcdefghijklmnop"].join("-"),
  privateKey: ["-----BEGIN ", "RSA PRIVATE KEY-----"].join(""),
  url: ["postgres://admin:", "S3curePassw0rd!@", "db.internal:5432/app"].join(""),
  apiKey: ["Ab3xY9kQ", "2mN8pL5v", "T7wZ1cR4", "dF6gH8"].join(""),
};

test("high-confidence signatures are detected", () => {
  const fixtures = [
    [`aws = "${FIXTURES.aws}"`, "aws-access-key"],
    [`token = "${FIXTURES.github}"`, "github-token"],
    [`key: '${FIXTURES.openai}'`, "openai-style-key"],
    [`slack: ${FIXTURES.slack}`, "slack-token"],
    [FIXTURES.privateKey, "private-key-block"],
    [FIXTURES.url, "url-credentials"],
  ];
  for (const [line, id] of fixtures) {
    const findings = scanText(line, "fixture.txt");
    assert.equal(findings.length, 1, `should flag: ${line}`);
    assert.equal(findings[0].id, id);
  }
});

test("high-entropy secret-named literals fire; prose and human fixture passwords do not", () => {
  assert.equal(scanText(`api_key = "${FIXTURES.apiKey}"`)[0].id, "secret-named-literal");
  assert.equal(scanText(`password: "correct-horse-battery"`).length, 0, "human-readable fixture value");
  assert.equal(scanText(`password: "a-totally-different-pass-2"`).length, 0, "hyphenated prose-like value");
  assert.equal(scanText(`secret: "my secret phrase with spaces"`).length, 0, "whitespace prose");
  assert.equal(scanText(`# docs mention AKIA keys generically but this line has none`).length, 0);
});

test("shannonEntropy separates tokens from prose", () => {
  assert.ok(shannonEntropy(FIXTURES.apiKey) > 3.8);
  assert.ok(shannonEntropy("a-totally-different-pass-2") < 3.8);
});

test("the repository itself is clean (self-scan gate)", () => {
  const { scanned, findings } = scanRepo(ROOT);
  assert.ok(scanned > 100, `expected a real scan, got ${scanned} files`);
  assert.deepEqual(findings, [], `unexpected findings: ${JSON.stringify(findings.slice(0, 3))}`);
});

test("CLI exits 0 on a clean repo and prints a machine-readable report", () => {
  const script = path.resolve(import.meta.dirname, "scan-secrets.mjs");
  const run = spawnSync("node", [script, "--json"], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  const report = JSON.parse(run.stdout);
  assert.equal(report.findingCount, 0);
});
