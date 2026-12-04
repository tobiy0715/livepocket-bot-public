"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const source = fs.readFileSync("bot/index.js", "utf8");
const patchSource = fs.readFileSync("scripts/patch_source_url_duplicate_reaction_v1.js", "utf8");
const marker = "SOURCE_URL_REACTION_DUPLICATE_NORMALIZATION_V2";

function assert(condition, message) {
  if (!condition) throw new Error(marker + "_TEST: " + message);
}

function verifyPatchedSource(text, label) {
  const processStart = text.indexOf("async function processSubmittedUrls(");
  const start = text.indexOf(marker, processStart);
  const end = text.indexOf("for (\n      const result of messageResults", start);
  assert(processStart >= 0 && start > processStart && end > start, label + ": normalized reaction block missing");
  const block = text.slice(start, end);
  assert(!block.includes("addReaction("), label + ": source URL status reaction addition remains");
  assert(!block.includes("result.emoji"), label + ": result emoji still added to source post");
  assert(block.includes("await removeReaction("), label + ": stale bot reaction cleanup missing");
  assert(block.includes("reaction.me === true"), label + ": cleanup could affect human reactions");
  assert(block.includes("REACTIONS.PENDING") && block.includes("REACTIONS.SUCCESS") &&
    block.includes("REACTIONS.DUPLICATE") && block.includes("REACTIONS.INVALID"),
    label + ": expected bot-owned status cleanup set missing");
  assert(!block.includes("REACTIONS.LIGHTBULB") && !block.includes('"💡"'),
    label + ": completion lightbulb must not be removed");
  const after = text.slice(end, text.indexOf("\n    if (\n      nextPendingUrls.length === 0", end));
  assert(after.includes("applyUserPoint("), label + ": point application loop was removed");
  assert(text.includes("messageResults.push("), label + ": per-URL result collection was removed");
}

verifyPatchedSource(source, "production transformed source");
assert(patchSource.includes('source.indexOf("    const reactionPriority = [", processStart)'),
  "patch must target the post-rewrite reactionPriority block");
assert(!patchSource.includes("resultTypeOrder"), "patch must not depend on obsolete resultTypeOrder anchor");

// Execute the patch against a fixture matching the actual production rewrite
// performed by patch_disable_redundant_deadline_audit_v3.js.
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "source-url-reaction-v2-"));
try {
  fs.mkdirSync(path.join(tempRoot, "bot"), { recursive: true });
  fs.mkdirSync(path.join(tempRoot, "scripts"), { recursive: true });
  fs.copyFileSync("scripts/patch_source_url_duplicate_reaction_v1.js",
    path.join(tempRoot, "scripts/patch_source_url_duplicate_reaction_v1.js"));
  const fixture = [
    "async function processSubmittedUrls() {",
    "  const messageResults = [createPointResult('SUCCESS')];",
    "  // ROUTER_SINGLE_STATUS_REACTION_V1",
    "  const reactionPriority = ['SUCCESS', 'PENDING'];",
    "  let finalReactionType = nextPendingUrls.length > 0 ? 'PENDING' : '';",
    "  if (finalReactionType) {",
    "    const finalReaction = createPointResult(finalReactionType);",
    "    const sourceChannelId = getMessageSourceChannelId(message);",
    "    await addReaction(sourceChannelId, message.id, finalReaction.emoji);",
    "  }",
    "  for (",
    "    const result of messageResults",
    "  ) {",
    "    applyUserPoint(usersDb, message, result);",
    "  }",
    "  if (nextPendingUrls.length === 0) processedMessages.push(message.id);",
    "}",
    ""
  ].join("\n");
  fs.writeFileSync(path.join(tempRoot, "bot", "index.js"), fixture, "utf8");
  const run = spawnSync(process.execPath,
    ["scripts/patch_source_url_duplicate_reaction_v1.js"], { cwd: tempRoot, encoding: "utf8" });
  assert(run.status === 0, "post-rewrite fixture patch failed: " + String(run.stderr || run.stdout));
  const result = fs.readFileSync(path.join(tempRoot, "bot", "index.js"), "utf8");
  verifyPatchedSource(result, "post-rewrite fixture");
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true });
}

console.log(marker + "_TEST: PASS (production post-rewrite block, source reaction suppression, point preservation)");
