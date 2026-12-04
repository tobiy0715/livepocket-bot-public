"use strict";

const fs = require("node:fs");
const source = fs.readFileSync("bot/index.js", "utf8");
const marker = "SOURCE_URL_REACTION_DUPLICATE_NORMALIZATION_V1";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

assert(source.includes(marker), "normalization marker missing");
assert(
  source.includes('result.type === "DUPLICATE" ? REACTIONS.SUCCESS : result.emoji'),
  "duplicate source URL must display SUCCESS marker"
);
assert(
  source.includes("await removeReaction(getMessageSourceChannelId(message), message.id, REACTIONS.DUPLICATE);"),
  "stale bot-owned duplicate reaction cleanup missing"
);
assert(source.includes("async function processSubmittedUrls("), "Router submission processor missing");
assert(
  !source.includes("await addReaction(getMessageSourceChannelId(message), message.id, result.emoji);"),
  "legacy raw result emoji call must not remain"
);
const call = "await addReaction(getMessageSourceChannelId(message), message.id, sourceStatusEmoji);";
assert(source.split(call).length - 1 === 1, "normalized source reaction call must appear exactly once");
console.log("SOURCE_URL_REACTION_DUPLICATE_NORMALIZATION_V1_TEST: PASS");
