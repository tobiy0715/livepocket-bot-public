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
  "    // Keep one initial ✅ until the strict routing-completion audit adds 💡.",
  "    const hasLightbulbCompletion = Array.isArray(message.reactions) && message.reactions.some(reaction => reaction && reaction.emoji && reaction.emoji.name === \"💡\" && Number(reaction.count || 0) > 0);",
  "    const hasOwnInitialCheck = Array.isArray(message.reactions) && message.reactions.some(reaction => reaction && reaction.me === true && reaction.emoji && String(reaction.emoji.name || \"\") === String(REACTIONS.SUCCESS));",
  "    if (!hasLightbulbCompletion && !hasOwnInitialCheck) {",
  "      await addReaction(sourceChannelId, message.id, REACTIONS.SUCCESS);",
  "      console.log(\"SOURCE_INITIAL_CHECKMARK_V1: added / \" + message.id);",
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
if ((reactionBlock.match(/addReaction\(/g) || []).length !== 1 ||
    !reactionBlock.includes("addReaction(sourceChannelId, message.id, REACTIONS.SUCCESS)") ||
    reactionBlock.includes("result.emoji") ||
    !reactionBlock.includes("await removeReaction(") ||
    !reactionBlock.includes("reaction.me === true")) {
  throw new Error(MARKER + ": source reaction safety verification failed");
}
const pointLoop = source.slice(verifyEnd);
if (!pointLoop.includes("applyUserPoint(")) {
  throw new Error(MARKER + ": point/result processing was not preserved");
}

fs.writeFileSync(FILE, source, "utf8");
console.log(MARKER + ": applied / initial checkmark preserved-idempotently / stale non-completion statuses cleaned / points preserved");
