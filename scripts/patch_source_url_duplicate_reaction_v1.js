"use strict";

const fs = require("node:fs");
const FILE = "bot/index.js";
const MARKER = "SOURCE_URL_REACTION_DUPLICATE_NORMALIZATION_V1";

let source = fs.readFileSync(FILE, "utf8");
if (source.includes(MARKER)) {
  console.log(MARKER + ": already applied");
  process.exit(0);
}

const processStart = source.indexOf("async function processSubmittedUrls(");
const scopeOffset = processStart >= 0 ? processStart : 0;
// Do not infer the function end from the next "async function" token:
// processSubmittedUrls may contain nested async helpers after compatibility rewrites.
// Search the remaining source from the function start; the aggregation anchors are unique.
const scope = source.slice(scopeOffset);
// Fall back to source-wide unique anchors when a generated Router snapshot
// does not retain the processSubmittedUrls declaration verbatim.
const startMatch = /\bconst\s+resultTypeOrder\s*=\s*\[/.exec(scope);
const endMatch = startMatch
  ? /for\s*\(\s*const\s+result\s+of\s+messageResults\s*\)/.exec(scope.slice(startMatch.index))
  : null;
const start = startMatch ? scopeOffset + startMatch.index : -1;
const end = endMatch ? scopeOffset + startMatch.index + endMatch.index : -1;
if (start < 0 || end < 0 || end <= start) {
  throw new Error(MARKER + ": result aggregation anchors not found in processSubmittedUrls; start=" + start + " end=" + end);
}

const original = source.slice(start, end);
for (const token of ["const resultTypeOrder = [", "uniqueResultTypes.includes(", "result.emoji"]) {
  if (token === "messageResults loop anchor" ? !/for\\s*\\(\\s*const\\s+result\\s+of\\s+messageResults\\s*\\)/.test(original) : !original.includes(token)) {
    throw new Error(MARKER + ": expected token missing: " + token);
  }
}

const replacement = [
  "    // " + MARKER,
  "    // Source URL posts are input-only: never add status reactions here.",
  "    // Remove only the bot's own stale 🔁 reaction; preserve internal result/points.",
  "    const resultTypeOrder = [",
  "      \"SPAM\",",
  "      \"SUCCESS\",",
  "      \"DUPLICATE\",",
  "      \"PENDING\",",
  "      \"COMMENT\",",
  "      \"INVALID\"",
  "    ];",
  "",
  "    for (const type of resultTypeOrder) {",
  "      if (!uniqueResultTypes.includes(type)) continue;",
  "      const result = createPointResult(type);",
  "      if (result.type !== \"PENDING\") {",
  "        await removeReaction(SUBMISSION_CHANNEL_ID, message.id, REACTIONS.PENDING);",
  "      }",
  "    }",
  "    await removeReaction(getMessageSourceChannelId(message), message.id, REACTIONS.DUPLICATE);",
  "",
  ""
].join("\n");

source = source.slice(0, start) + replacement + source.slice(end);
const patchedBlock = source.slice(start, start + replacement.length);
if (!patchedBlock.includes(MARKER) ||
    patchedBlock.includes("addReaction(") ||
    patchedBlock.includes("result.emoji")) {
  throw new Error(MARKER + ": post-patch verification failed");
}
fs.writeFileSync(FILE, source, "utf8");
console.log(MARKER + ": applied");
