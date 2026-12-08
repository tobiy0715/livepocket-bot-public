#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const workflowPath = path.join(process.cwd(), '.github/workflows/router.yml');
const workflow = fs.readFileSync(workflowPath, 'utf8');
const start = workflow.indexOf('- name: Preflight patch syntax');
if (start < 0) throw new Error('Preflight patch syntax step not found');

const nextStep = workflow.indexOf('\n      - name:', start + 1);
const block = workflow.slice(start, nextStep < 0 ? workflow.length : nextStep);
const copyCommands = [...block.matchAll(/^\s*cp\s+([^\s]+)\s+([^\s]+)\s*$/gm)];

if (copyCommands.length === 0) {
  throw new Error('No cp commands found in Preflight patch syntax step');
}

const missing = [];
for (const [, source, destination] of copyCommands) {
  if (!source.startsWith('workflow-source/')) {
    missing.push(`Unexpected source root: ${source}`);
    continue;
  }
  const repoRelative = source.slice('workflow-source/'.length);
  if (!fs.existsSync(path.join(process.cwd(), repoRelative))) {
    missing.push(`Missing public-repo source: ${source} (expected repository path: ${repoRelative})`);
  }
  if (destination !== 'scripts/' && !destination.startsWith('scripts/')) {
    missing.push(`Unexpected destination: ${destination}`);
  }
}

if (missing.length) {
  for (const item of missing) console.error(`::error::${item}`);
  process.exit(1);
}

console.log(`Router Preflight copy-path regression passed: ${copyCommands.length} source paths verified.`);
