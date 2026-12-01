#!/usr/bin/env node
/**
 * Validates `examples/n8n-workflow.json` for n8n Marketplace compliance:
 * 1. Valid JSON syntax.
 * 2. Zero `$env.` references anywhere in the file.
 * 3. Zero promotional / store ad links.
 * 4. 100% of connection source and target node names exist in `nodes[]`.
 * 5. Sticky notes & nodes integrity check.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKFLOW_PATH = path.resolve(__dirname, '..', 'examples', 'n8n-workflow.json');

const raw = fs.readFileSync(WORKFLOW_PATH, 'utf8');

// 1. Zero $env check
assert.equal(/\$env\b/i.test(raw), false, 'Workflow must NOT contain any $env references');

// 2. Zero store/Gumroad ad check
assert.equal(/gumroad|agentguard/i.test(raw), false, 'Workflow must NOT contain store/ad links');

// 3. Parse JSON
const wf = JSON.parse(raw);
assert.ok(Array.isArray(wf.nodes) && wf.nodes.length > 0, 'nodes must be a non-empty array');
assert.ok(wf.connections && typeof wf.connections === 'object', 'connections must be an object');

const nodeNames = new Set(wf.nodes.map((n) => n.name));
assert.equal(nodeNames.size, wf.nodes.length, 'Duplicate node names detected');

const stickyNotes = wf.nodes.filter((n) => n.type === 'n8n-nodes-base.stickyNote');
const functionalNodes = wf.nodes.filter((n) => n.type !== 'n8n-nodes-base.stickyNote');

// 4. Validate every connection source & target exists
let edgeCount = 0;
for (const [sourceName, portMap] of Object.entries(wf.connections)) {
  assert.ok(nodeNames.has(sourceName), `Connection source "${sourceName}" does not exist in nodes[]`);
  for (const [portType, outputs] of Object.entries(portMap)) {
    assert.ok(Array.isArray(outputs), `Invalid port outputs for ${sourceName}.${portType}`);
    for (const branch of outputs) {
      for (const edge of branch) {
        assert.ok(
          nodeNames.has(edge.node),
          `Connection target "${edge.node}" (from "${sourceName}") does not exist in nodes[]`
        );
        edgeCount += 1;
      }
    }
  }
}

console.log(
  `✅ n8n Workflow Validated: ${functionalNodes.length} functional nodes + ${stickyNotes.length} sticky notes, ${edgeCount} verified connection edges, 0 $env references, 0 store ads.`
);
