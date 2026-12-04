"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const source = fs.readFileSync("bot/index.js", "utf8");
const patchSource = fs.readFileSync("scripts/patch_source_url_duplicate_reaction_v1.js", "utf8");
const marker = "SOURCE_URL_REACTION_DUPLICATE_NORMALIZATION_V1";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const start = source.indexOf(marker);
const tail = source.slice(start);
const endMatch = /for\s*\(\s*const\s+result\s+of\s+messageResults\s*\)/.exec(tail);
const end = endMatch ? start + endMatch.index : -1;
assert(start >= 0 && end > start, "normalized source reaction block missing");
const block = source.slice(start, end);

assert(!block.includes("addReaction("), "source URL status reactions must remain disabled");
assert(!block.includes("result.emoji"), "source URL status emoji must not be added");
const cleanup = "await removeReaction(getMessageSourceChannelId(message), message.id, REACTIONS.DUPLICATE);";
assert(block.split(cleanup).length - 1 === 1, "bot-owned stale duplicate reaction cleanup must appear exactly once");
const loopEnd = block.lastIndexOf("    }");
assert(block.indexOf(cleanup) > loopEnd, "duplicate cleanup must run once after the result loop");
assert(block.includes("createPointResult(type)"), "internal result and points processing must remain");
assert(block.includes("REACTIONS.PENDING"), "existing pending reaction cleanup must remain");
assert(source.includes("async function processSubmittedUrls("), "Router submission processor missing");
// Regression guard: nested async helpers must not truncate aggregation-anchor search.
assert(patchSource.includes("const scope = source.slice(scopeOffset);"), "patch must scan from processor start through remaining source");
assert(!patchSource.includes("const processEnd"), "patch must not infer processor end from the next async function");

// Execute the patch against a minimal generated-source fixture where a nested
// async helper appears before the aggregation anchors.
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "source-url-reaction-regression-"));
try {
  fs.mkdirSync(path.join(tempRoot, "bot"), { recursive: true });
  fs.mkdirSync(path.join(tempRoot, "scripts"), { recursive: true });
  fs.copyFileSync("scripts/patch_source_url_duplicate_reaction_v1.js", path.join(tempRoot, "scripts/patch_source_url_duplicate_reaction_v1.js"));
  const fixture = [
    "async function processSubmittedUrls() {",
    "  async function generatedNestedHelper() { return true; }",
    "  const uniqueResultTypes = [\"PENDING\"];",
    "  const resultTypeOrder = [\"PENDING\"];",
    "  for (const type of resultTypeOrder) {",
    "    if (!uniqueResultTypes.includes(type)) continue;",
    "    const result = createPointResult(type);",
    "    await addReaction(SUBMISSION_CHANNEL_ID, message.id, result.emoji);",
    "  }",
    "  for (const result of messageResults) { applyUserPoint(usersDb, message, result); }",
    "}",
    ""
  ].join("\\n");
  fs.writeFileSync(path.join(tempRoot, "bot", "index.js"), fixture, "utf8");
  const execution = spawnSync(process.execPath, ["scripts/patch_source_url_duplicate_reaction_v1.js"], {
    cwd: tempRoot,
    encoding: "utf8"
  });
  assert(execution.status === 0, "nested-async fixture patch failed: " + String(execution.stderr || execution.stdout));
  const fixtureResult = fs.readFileSync(path.join(tempRoot, "bot", "index.js"), "utf8");
  const fixtureStart = fixtureResult.indexOf(marker);
  const fixtureEnd = fixtureResult.indexOf("for (const result of messageResults)", fixtureStart);
  assert(fixtureStart >= 0 && fixtureEnd > fixtureStart, "nested-async fixture was not normalized");
  const fixtureBlock = fixtureResult.slice(fixtureStart, fixtureEnd);
  assert(!fixtureBlock.includes("addReaction("), "nested-async fixture retained source URL reaction writes");
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true });
}

console.log("SOURCE_URL_REACTION_DUPLICATE_NORMALIZATION_V1_TEST: PASS");
