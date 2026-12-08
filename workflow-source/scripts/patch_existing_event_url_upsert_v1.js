const fs = require("fs");
const FILE = "bot/index.js";
const MARKER = "LIVEPOCKET_URL_UPSERT_V1";
let source = fs.readFileSync(FILE, "utf8");
if (source.includes(MARKER)) { console.log(MARKER + ": already applied"); process.exit(0); }
const needle = "        event.id =\n          createEventId(event);\n\n        if (\n          eventExists(";
const replacement = [
"        event.id =",
"          createEventId(event);",
"",
"        // LIVEPOCKET_URL_UPSERT_V1: enrich an existing non-routable URL record in place.",
"        // Keep its stable ID; never replace confirmed data with placeholders.",
"        if (existingEvent) {",
"          const updatableFields = [\"tcg\", \"productName\", \"prefecture\", \"shop\", \"deadline\", \"applyMethod\", \"applyUrl\"]; ",
"          const placeholders = new Set([\"\", \"都道府県確認中\", \"都道府県不明\", \"商品名確認中\", \"店舗確認中\", \"店舗不明\", \"締切確認中\", \"締切不明\"]);",
"          let changed = false;",
"          "          for (const field of updatableFields) {",
"            "            const incoming = event[field];",
"            "            if (incoming === undefined || incoming === null || (typeof incoming === \"string\" && placeholders.has(incoming.trim()))) continue;",
"            "            if (String(existingEvent[field] || \"\") !== String(incoming)) { existingEvent[field] = incoming; changed = true; }",
"          "          }",
"          "          if (!existingEvent.id) existingEvent.id = createEventId(existingEvent);",
"          "          console.log(MARKER + \": existing record enriched / changed=\" + String(changed) + \" / url=\" + url);",
          "          if (changed) { successCount++; messageResults.push(createPointResult(\"SUCCESS\", \"DB_URL_UPDATED\")); }",
          "          else messageResults.push(createPointResult(\"DUPLICATE\", \"DB_URL_MATCH_UNCHANGED\"));",
          "          continue;",
          "        }",
          "        if (",
          "          eventExists("
].join("\n");
if (!source.includes(needle)) throw new Error(MARKER + ": exact event insertion anchor missing; aborting");
source = source.replace(needle, replacement);
if ((source.match(new RegExp(MARKER, "g")) || []).length !== 1) throw new Error(MARKER + ": marker count is not exactly one");
fs.writeFileSync(FILE, source, "utf8");
console.log(MARKER + ": applied / stable ID preserved / confirmed fields only");