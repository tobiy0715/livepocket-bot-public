"use strict";

const fs = require("node:fs");
const FILE = "bot/index.js";
const MARKER = "SOURCE_URL_REACTION_DUPLICATE_NORMALIZATION_V1";

let source = fs.readFileSync(FILE, "utf8");
if (source.includes(MARKER)) {
  console.log(MARKER + ": already applied");
  process.exit(0);
}

const start = source.indexOf("    const resultTypeOrder = [", source.indexOf("async function processSubmittedUrls("));
const endMarker = "    for (\n      const result of messageResults";
const end = source.indexOf(endMarker, start);
if (start < 0 || end < 0) {
  throw new Error(MARKER + ": exact processSubmittedUrls reaction block not found");
}

const original = source.slice(start, end);
const required = [
  "const resultTypeOrder = [",
  "uniqueResultTypes.includes(",
  "result.emoji"
];
for (const token of required) {
  if (!original.includes(token)) {
    throw new Error(MARKER + ": expected token missing: " + token);
  }
}

const replacement = [
  "    // " + MARKER,
  "    // A newly submitted source URL is not marked as a duplicate in Discord.",
  "    // Keep the internal DUPLICATE classification/points, but show the normal",
  "    // accepted marker and remove any stale bot-owned 🔁 reaction.",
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
  "      const sourceStatusEmoji = result.type === \"DUPLICATE\" ? REACTIONS.SUCCESS : result.emoji;",
  "      await addReaction(getMessageSourceChannelId(message), message.id, sourceStatusEmoji);",
  "      if (result.type !== \"DUPLICATE\") {",
  "        await removeReaction(getMessageSourceChannelId(message), message.id, REACTIONS.DUPLICATE);",
  "      } else {",
  "        await removeReaction(getMessageSourceChannelId(message), message.id, REACTIONS.DUPLICATE);",
  "      }",
  "    }",
  "",
  ""
].join("\n");

source = source.slice(0, start) + replacement + source.slice(end);
if (!source.includes(MARKER) || source.includes("message.id,\n          result.emoji")) {
  throw new Error(MARKER + ": post-patch verification failed");
}
fs.writeFileSync(FILE, source, "utf8");
console.log(MARKER + ": applied");
