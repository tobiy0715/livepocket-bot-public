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
  const loopMatch = start >= 0
    ? /for\s*\(\s*const\s+result\s+of\s+messageResults/.exec(text.slice(start))
    : null;
  const loopAnchor = loopMatch ? start + loopMatch.index : -1;
  const end = loopAnchor >= 0 ? text.lastIndexOf("\n", loopAnchor) + 1 : -1;
  assert(processStart >= 0 && start > processStart && end > start, label + ": normalized reaction block missing");
  const block = text.slice(start, end);
  assert(block.includes("addReaction(sourceChannelId, message.id, REACTIONS.SUCCESS)"), label + ": initial checkmark restoration missing");
  assert(block.includes("hasOwnInitialCheck") && block.includes("!hasLightbulbCompletion"), label + ": initial checkmark idempotency/completion guard missing");
  assert(!block.includes("result.emoji"), label + ": result emoji still added to source post");
  assert(block.includes("await removeReaction("), label + ": stale bot reaction cleanup missing");
  assert(block.includes("reaction.me === true"), label + ": cleanup could affect human reactions");
  assert(block.includes("REACTIONS.PENDING") && !block.includes("      REACTIONS.SUCCESS,") &&
    block.includes("REACTIONS.DUPLICATE") && block.includes("REACTIONS.INVALID"),
    label + ": expected bot-owned status cleanup set missing");
  assert(!block.includes("REACTIONS.LIGHTBULB") && block.includes('reaction.emoji.name === "💡"'),
    label + ": completion lightbulb must be preserved and prevent re-adding checkmark");
  const after = text.slice(end);
  assert(after.includes("applyUserPoint("), label + ": point application loop was removed");
  assert(text.includes("messageResults.push("), label + ": per-URL result collection was removed");
}

verifyPatchedSource(source, "workflow source after patch");
assert(patchSource.includes('source.indexOf("const reactionPriority = [", processStart)') &&
  patchSource.includes('source.indexOf("const uniqueResultTypes =", processStart)'),
  "patch must support baseline and production rewritten reaction blocks");
assert(!patchSource.includes("resultTypeOrder"), "patch must not depend on obsolete resultTypeOrder variable");

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "source-url-reaction-v2-"));
try {
  fs.mkdirSync(path.join(tempRoot, "bot"), { recursive: true });
  fs.mkdirSync(path.join(tempRoot, "scripts"), { recursive: true });
  fs.copyFileSync("scripts/patch_source_url_duplicate_reaction_v1.js",
    path.join(tempRoot, "scripts/patch_source_url_duplicate_reaction_v1.js"));

  const baselineFixture = [
    "async function processSubmittedUrls() {",
    "  const messageResults = [createPointResult('SUCCESS')];",
    "  messageResults.push(createPointResult('SUCCESS'));",
    "  const uniqueResultTypes = uniqueArray(messageResults.map(result => result.type));",
    "  const resultTypeOrder = ['SUCCESS', 'PENDING'];",
    "  for (const type of resultTypeOrder) {",
    "    if (uniqueResultTypes.includes(type)) {",
    "      const result = createPointResult(type);",
    "      await addReaction(getMessageSourceChannelId(message), message.id, result.emoji);",
    "    }",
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

  const rewrittenFixture = [
    "async function processSubmittedUrls() {",
    "  const messageResults = [createPointResult('SUCCESS')];",
    "  messageResults.push(createPointResult('SUCCESS'));",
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

  for (const fixture of [
    { name: "baseline", source: baselineFixture },
    { name: "post-rewrite", source: rewrittenFixture }
  ]) {
    fs.writeFileSync(path.join(tempRoot, "bot", "index.js"), fixture.source, "utf8");
    const run = spawnSync(process.execPath,
      ["scripts/patch_source_url_duplicate_reaction_v1.js"], { cwd: tempRoot, encoding: "utf8" });
    assert(run.status === 0, fixture.name + " fixture patch failed: " + String(run.stderr || run.stdout));
    verifyPatchedSource(fs.readFileSync(path.join(tempRoot, "bot", "index.js"), "utf8"), fixture.name + " fixture");
  }
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true });
}

console.log(marker + "_TEST: PASS (initial checkmark idempotency, completion guard, stale status cleanup, baseline + post-rewrite, point preservation)");
