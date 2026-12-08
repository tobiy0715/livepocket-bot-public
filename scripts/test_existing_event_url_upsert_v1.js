const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const patchCandidates = [
  path.resolve(__dirname, "../workflow-source/workflow-source/scripts/patch_existing_event_url_upsert_v1.js"),
  path.resolve(__dirname, "../workflow-source/scripts/patch_existing_event_url_upsert_v1.js")
];
const patchPath = patchCandidates.find(candidate => fs.existsSync(candidate));
assert(patchPath, "upsert patch source not found; checked: " + patchCandidates.join(", "));
const patchSource = fs.readFileSync(patchPath, "utf8");
const marker = "LIVEPOCKET_URL_UPSERT_V1";
const fixture = ["async function processSubmittedUrls() {","        event.id =","          createEventId(event);","","        if (","          eventExists(","            db.events,","            event","          )","        ) {","          messageResults.push(createPointResult(\"DUPLICATE\"));","          continue;","        }","      }","    }"].join("\n");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "url-upsert-"));
try {
  fs.mkdirSync(path.join(temp, "bot")); fs.mkdirSync(path.join(temp, "scripts"));
  fs.writeFileSync(path.join(temp, "bot/index.js"), fixture);
  fs.writeFileSync(path.join(temp, "scripts/patch_existing_event_url_upsert_v1.js"), patchSource);
  const run = () => spawnSync(process.execPath, ["scripts/patch_existing_event_url_upsert_v1.js"], { cwd: temp, encoding: "utf8" });
  const first = run(); assert.strictEqual(first.status, 0, first.stderr || first.stdout);
  const patched = fs.readFileSync(path.join(temp, "bot/index.js"), "utf8");
  for (const expected of [marker, "const existingEvent = findExistingEventByUrl(db.events, url)", "existingEvent[field] = incoming", "placeholders.has(incoming.trim())", "DB_URL_UPDATED", "DB_URL_MATCH_UNCHANGED", "existingEvent.id = createEventId(existingEvent)"]) assert(patched.includes(expected), "missing: " + expected);
  const second = run(); assert.strictEqual(second.status, 0, second.stderr || second.stdout);
  assert.strictEqual(fs.readFileSync(path.join(temp, "bot/index.js"), "utf8"), patched, "patch must be idempotent");
} finally { fs.rmSync(temp, { recursive: true, force: true }); }
console.log("EXISTING_EVENT_URL_UPSERT_V1_TEST: PASS (in-place enrichment, placeholder protection, stable ID, idempotency)");