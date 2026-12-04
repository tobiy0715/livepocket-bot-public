"use strict";

const fs = require("node:fs");
const FILE = "bot/index.js";
const MARKER = "SOURCE_URL_REACTION_DUPLICATE_NORMALIZATION_V2";

let source = fs.readFileSync(FILE, "utf8");
if (source.includes(MARKER)) {
  console.log(MARKER + ": already applied");
  process.exit(0);
}

const processStart = source.indexOf("async function processSubmittedUrls(");
if (processStart < 0) throw new Error(MARKER + ": processSubmittedUrls missing");

// Support both the production post-rewrite block and the baseline block used by PR CI.
const rewrittenAnchor = source.indexOf("const reactionPriority = [", processStart);
const baselineAnchor = source.indexOf("const uniqueResultTypes =", processStart);
const reactionAnchor = rewrittenAnchor >= 0 ? rewrittenAnchor : baselineAnchor;
const reactionStart = reactionAnchor >= 0 ? source.lastIndexOf("\n", reactionAnchor) + 1 : -1;
const resultLoopMatch = reactionStart >= 0
  ? /for\s*\(\s*const\s+result\s+of\s+messageResults/.exec(source.slice(reactionStart))
  : null;
const resultLoopAnchor = resultLoopMatch ? reactionStart + resultLoopMatch.index : -1;
const resultLoopStart = resultLoopAnchor >= 0 ? source.lastIndexOf("\n", resultLoopAnchor) + 1 : -1;
if (reactionStart < 0 || resultLoopStart < 0 || resultLoopStart <= reactionStart) {
  throw new Error(
    MARKER + ": post-rewrite reaction block anchors missing / " +
    JSON.stringify({ reactionStart, resultLoopStart })
  );
}

const replacement = [
  "    // " + MARKER,
  "    // Source URL posts are read-only: remove only stale status reactions owned by this bot.",
  "    // Preserve human reactions, the 💡 completion signal, and all point/result processing.",
  "    const sourceChannelId = getMessageSourceChannelId(message);",
  "    const sourceStatusReactions = [",
  "      REACTIONS.SPAM,",
  "      REACTIONS.SUCCESS,",
  "      REACTIONS.DUPLICATE,",
  "      REACTIONS.PENDING,",
  "      REACTIONS.COMMENT,",
  "      REACTIONS.INVALID",
  "    ];",
  "    const ownSourceStatusReactions = Array.isArray(message.reactions)",
  "      ? message.reactions",
  "          .filter(reaction => reaction && reaction.me === true && reaction.emoji && sourceStatusReactions.includes(String(reaction.emoji.name || \"\")))",
  "          .map(reaction => String(reaction.emoji.name || \"\"))",
  "      : [];",
  "    for (const emoji of uniqueArray(ownSourceStatusReactions)) {",
  "      try {",
  "        await removeReaction(sourceChannelId, message.id, emoji);",
  "      } catch (error) {",
  "        console.log(\"" + MARKER + ": stale bot reaction cleanup failed / \" + message.id + \" / \" + error.message);",
  "      }",
  "    }",
  "",
  ""
].join("\n");

source = source.slice(0, reactionStart) + replacement + source.slice(resultLoopStart);
const verifyStart = source.indexOf(MARKER, processStart);
const verifyLoopMatch = verifyStart >= 0
  ? /for\s*\(\s*const\s+result\s+of\s+messageResults/.exec(source.slice(verifyStart))
  : null;
const verifyLoopAnchor = verifyLoopMatch ? verifyStart + verifyLoopMatch.index : -1;
const verifyEnd = verifyLoopAnchor >= 0 ? source.lastIndexOf("\n", verifyLoopAnchor) + 1 : -1;
if (verifyStart < 0 || verifyEnd <= verifyStart) throw new Error(MARKER + ": post-patch boundaries missing");
const reactionBlock = source.slice(verifyStart, verifyEnd);
if (reactionBlock.includes("addReaction(") ||
    reactionBlock.includes("result.emoji") ||
    !reactionBlock.includes("await removeReaction(") ||
    !reactionBlock.includes("reaction.me === true")) {
  throw new Error(MARKER + ": source reaction safety verification failed");
}
const pointLoop = source.slice(verifyEnd, source.indexOf("\n    if (\n      nextPendingUrls.length === 0", verifyEnd));
if (!pointLoop.includes("applyUserPoint(")) {
  throw new Error(MARKER + ": point/result processing was not preserved");
}

fs.writeFileSync(FILE, source, "utf8");
console.log(MARKER + ": applied / no source status additions / bot-owned stale statuses cleaned / points preserved");
