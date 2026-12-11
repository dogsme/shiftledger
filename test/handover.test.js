import { test } from 'node:test';
import assert from 'node:assert/strict';
import { auditHandover, buildPacket, adfToText } from '../src/core/handover.js';

const NOW = Date.parse('2026-12-12T02:00:00Z');
const adf = (text) => ({
  type: 'doc', version: 1,
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

function issue(overrides = {}) {
  return {
    key: 'OPS-123',
    fields: {
      summary: 'Checkout latency spiking in ap-southeast',
      status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
      priority: { name: 'High' },
      assignee: { displayName: 'Rani' },
      updated: '2026-12-12T01:30:00Z',
      duedate: null,
      description: adf('Next step: watch p95 for one hour, then roll back if it holds.'),
      issuelinks: [],
      ...overrides,
    },
  };
}
const goodComments = [{ author: { displayName: 'Rani' }, created: '2026-12-12T01:30:00Z', body: adf('Rolled back the cache change. Latency falling.') }];
const runbook = [{ object: { url: 'https://example.atlassian.net/wiki/spaces/OPS/pages/1', title: 'Checkout runbook' } }];

test('a well kept issue is READY with no findings', () => {
  const a = auditHandover({ issue: issue(), comments: goodComments, remoteLinks: runbook, now: NOW });
  assert.equal(a.score, 100);
  assert.equal(a.grade, 'READY');
  assert.equal(a.findings.length, 0);
});

test('ownerless, stale, blocked issue is NOT READY and names each gap', () => {
  const bad = issue({
    assignee: null,
    updated: '2026-12-10T00:00:00Z',
    description: adf('Something is slow.'),
    issuelinks: [{
      type: { name: 'Blocks', inward: 'is blocked by' },
      inwardIssue: { key: 'OPS-99', fields: { status: { statusCategory: { key: 'indeterminate' } } } },
    }],
  });
  const a = auditHandover({ issue: bad, comments: [], remoteLinks: [], now: NOW });
  assert.equal(a.grade, 'NOT READY');
  const ids = a.findings.map((f) => f.id);
  for (const id of ['no-assignee', 'stale', 'blocked', 'no-comments', 'no-runbook', 'no-next-step']) {
    assert.ok(ids.includes(id), `missing ${id}`);
  }
  assert.ok(a.findings[0].points >= a.findings[a.findings.length - 1].points);
});

test('an unanswered last question is flagged, an answered one is not', () => {
  const q = [{ author: { displayName: 'Bimo' }, body: adf('Do we roll back or wait?') }];
  const a = auditHandover({ issue: issue(), comments: q, remoteLinks: runbook, now: NOW });
  assert.ok(a.findings.some((f) => f.id === 'open-question'));
  const answered = [...q, { author: { displayName: 'Rani' }, body: adf('Wait one hour.') }];
  const b = auditHandover({ issue: issue(), comments: answered, remoteLinks: runbook, now: NOW });
  assert.ok(!b.findings.some((f) => f.id === 'open-question'));
});

test('done issues need no handover', () => {
  const done = issue({ status: { name: 'Done', statusCategory: { key: 'done' } }, assignee: null });
  const a = auditHandover({ issue: done, now: NOW });
  assert.equal(a.grade, 'CLOSED');
});

test('packet names the incoming owner and lists fixes as checkboxes', () => {
  const a = auditHandover({ issue: issue({ assignee: null }), comments: [], remoteLinks: [], now: NOW });
  const packet = buildPacket(a, { incomingOwner: 'Dimas', generatedAt: new Date(NOW) });
  assert.match(packet, /Incoming owner: Dimas/);
  assert.match(packet, /- \[ \] \(critical/);
  assert.match(packet, /first ten minutes/);
});

test('adfToText flattens nested ADF', () => {
  assert.equal(adfToText(adf('hello world')).trim(), 'hello world');
  assert.equal(adfToText(null), '');
});
