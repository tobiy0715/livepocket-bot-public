'use strict';

const assert = require('node:assert/strict');

process.env.DISCORD_BOT_TOKEN = 'test-token';
const { discordFetch, REQUEST_TIMEOUT_MS } = require('./collect_external_sources_v1');

async function run() {
  const originalFetch = global.fetch;
  try {
    let captured;
    global.fetch = async (url, options) => {
      captured = { url, options };
      return { ok: true, json: async () => [{ id: 'channel-1' }] };
    };
    const result = await discordFetch('https://discord.example.test/channels');
    assert.deepEqual(result, [{ id: 'channel-1' }]);
    assert.equal(captured.options.headers.Authorization, 'Bot test-token');
    assert.ok(captured.options.signal instanceof AbortSignal);
    assert.equal(REQUEST_TIMEOUT_MS, 15_000);

    let calls = 0;
    global.fetch = async () => {
      calls += 1;
      const error = new Error('request timed out');
      error.name = 'TimeoutError';
      throw error;
    };
    await assert.rejects(
      discordFetch('https://discord.example.test/channels'),
      /Discord request timed out after 15000ms/
    );
    assert.equal(calls, 1, 'timeout must fail fast instead of hanging or retrying blindly');

    console.log('PASS: Discord fetch success path and bounded timeout');
  } finally {
    global.fetch = originalFetch;
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
