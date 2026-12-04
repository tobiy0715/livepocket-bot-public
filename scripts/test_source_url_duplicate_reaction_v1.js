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
console.log("SOURCE_URL_REACTION_DUPLICATE_NORMALIZATION_V1_TEST: PASS");
