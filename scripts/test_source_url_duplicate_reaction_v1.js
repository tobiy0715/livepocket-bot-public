"use strict";

const fs = require("node:fs");
const source = fs.readFileSync("bot/index.js", "utf8");
const marker = "SOURCE_URL_REACTION_DUPLICATE_NORMALIZATION_V1";
if (!source.includes(marker)) throw new Error("source URL reaction normalization marker missing");
if (!source.includes('result.type === "DUPLICATE" ? REACTIONS.SUCCESS : result.emoji')) {
  throw new Error("duplicate source URL must display SUCCESS marker");
}
if (!source.includes("await removeReaction(getMessageSourceChannelId(message), message.id, REACTIONS.DUPLICATE);")) {
  throw new Error("stale bot-owned duplicate reaction cleanup missing");
}
if (!source.includes("async function processSubmittedUrls(")) throw new Error("Router submission processor missing");
if (source.includes('await addReaction(getMessageSourceChannelId(message), message.id, result.emoji);')) {
  throw new Error("legacy raw result emoji call must not remain");
}
const call = 'await addReaction(getMessageSourceChannelId(message), message.id, sourceStatusEmoji);';
if ((source.match(new RegExp(call.replace(/[.*+?^${}()|[\\]\\]/g, "\\\\if (!source.includes("async function processSubmittedUrls(")) throw new Error("Router submission processor missing");"), "g")) || []).length !== 1) {
  throw new Error("normalized source reaction call must appear exactly once");
}
console.log("SOURCE_URL_REACTION_DUPLICATE_NORMALIZATION_V1_TEST: PASS");
