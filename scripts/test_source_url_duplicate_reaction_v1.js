"use strict";

const fs = require("node:fs");
const source = fs.readFileSync("bot/index.js", "utf8");
const marker = "SOURCE_URL_REACTION_DUPLICATE_NORMALIZATION_V1";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const start = source.indexOf(marker);
const tail = source.slice(start);\nconst endMatch = /for\\s*\\(\\s*const\\s+result\\s+of\\s+messageResults\\s*\\)/.exec(tail);\nconst end = endMatch ? start + endMatch.index : -1;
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

console.log("SOURCE_URL_REACTION_DUPLICATE_NORMALIZATION_V1_TEST: PASS");
