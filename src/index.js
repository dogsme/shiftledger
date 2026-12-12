import ResolverModule from '@forge/resolver';
const Resolver = ResolverModule.default || ResolverModule;
import api, { route } from '@forge/api';
import { auditHandover, auditToText, buildPacket } from './core/handover.js';

// ShiftLedger backend.
//
// Two surfaces share one core:
// 1. A Jira issue panel (resolver below), running as the viewing user.
// 2. Four MCP tools exposed through the rovo:mcp module, so Rovo agents
//    and third-party MCP clients can audit a handover before a shift
//    change. MCP handlers use asApp(): Atlassian documents that asUser()
//    can fail from third-party clients when the user has no app consent
//    entry, and a handover check at 3am is the wrong place to discover
//    that. The app only sees sites it is installed on, and only the
//    scopes in manifest.yml.

const FIELDS =
  'summary,status,priority,assignee,updated,duedate,description,issuelinks';

function cleanKey(raw) {
  const key = String(raw || '').trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9]+-\d+$/.test(key)) {
    throw new Error(`"${raw}" does not look like a Jira issue key, for example OPS-123.`);
  }
  return key;
}

async function fetchIssueBundle(client, issueKey) {
  const [issueRes, commentRes, linkRes] = await Promise.all([
    client.requestJira(route`/rest/api/3/issue/${issueKey}?fields=${FIELDS}`),
    client.requestJira(route`/rest/api/3/issue/${issueKey}/comment?maxResults=50&orderBy=created`),
    client.requestJira(route`/rest/api/3/issue/${issueKey}/remotelink`),
  ]);
  if (!issueRes.ok) {
    throw new Error(`Jira returned ${issueRes.status} for ${issueKey}. Check the key and that this app is installed on that site.`);
  }
  const issue = await issueRes.json();
  const comments = commentRes.ok ? (await commentRes.json()).comments || [] : [];
  const remoteLinks = linkRes.ok ? await linkRes.json() : [];
  return { issue, comments, remoteLinks };
}

async function auditOne(client, issueKey) {
  const bundle = await fetchIssueBundle(client, issueKey);
  return auditHandover({ ...bundle, now: Date.now() });
}

// --- MCP tool handlers (payload is the action inputs object) ---

export async function auditHandoverTool(payload) {
  const issueKey = cleanKey(payload?.issueKey);
  const audit = await auditOne(api.asApp(), issueKey);
  return auditToText(audit);
}

export async function buildPacketTool(payload) {
  const issueKey = cleanKey(payload?.issueKey);
  const audit = await auditOne(api.asApp(), issueKey);
  return buildPacket(audit, { incomingOwner: payload?.incomingOwner || '' });
}

export async function listHandoverRisksTool(payload) {
  const projectKey = String(payload?.projectKey || '').trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9]+$/.test(projectKey)) {
    return 'Give me a project key, for example OPS. I will audit its open high priority issues.';
  }
  const limit = Math.min(Math.max(Number(payload?.limit) || 10, 1), 25);
  // Open, high priority first. JQL is built only from the validated key.
  const jql = `project = ${projectKey} AND statusCategory != Done ORDER BY priority DESC, updated ASC`;
  const res = await api.asApp().requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ jql, maxResults: limit, fields: FIELDS.split(',') }),
  });
  if (!res.ok) return `Jira search returned ${res.status} for project ${projectKey}.`;
  const data = await res.json();
  const issues = data.issues || [];
  if (issues.length === 0) return `No open issues found in ${projectKey}. Quiet shift.`;

  // Comments and remote links need one call each, so audit the list
  // with issue fields only and say so. Single-issue tools go deeper.
  const rows = issues
    .map((issue) => auditHandover({ issue, comments: [], remoteLinks: [], now: Date.now() }))
    .sort((a, b) => a.score - b.score)
    .map((a) => `- ${a.key} ${a.score}/100 (${a.grade}) owner ${a.assignee} - ${a.summary}`);
  return [
    `Handover risk in ${projectKey}, worst first (field-level audit, run audit-handover on one issue for comments and runbook checks):`,
    ...rows,
  ].join('\n');
}

function packetToAdf(markdown) {
  // Minimal markdown to ADF: headings, bullets, and paragraphs only.
  // The packet generator emits exactly those shapes.
  const content = [];
  for (const line of markdown.split('\n')) {
    if (!line.trim()) continue;
    const text = line.replace(/^#+\s*/, '').replace(/^- \[ \] /, '☐ ').replace(/^- /, '').replace(/\*\*/g, '');
    if (line.startsWith('# ')) {
      content.push({ type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text }] });
    } else if (line.startsWith('## ')) {
      content.push({ type: 'heading', attrs: { level: 4 }, content: [{ type: 'text', text }] });
    } else if (line.startsWith('- ')) {
      content.push({
        type: 'bulletList',
        content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] }],
      });
    } else {
      content.push({ type: 'paragraph', content: [{ type: 'text', text }] });
    }
  }
  return { type: 'doc', version: 1, content };
}

export async function postHandoverCommentTool(payload) {
  const issueKey = cleanKey(payload?.issueKey);
  const audit = await auditOne(api.asApp(), issueKey);
  const packet = buildPacket(audit, { incomingOwner: payload?.incomingOwner || '' });
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ body: packetToAdf(packet) }),
  });
  if (!res.ok) return `Could not post the handover packet to ${issueKey} (Jira returned ${res.status}). Score was ${audit.score}/100 (${audit.grade}).`;
  return `Posted the handover packet to ${issueKey}. Score ${audit.score}/100 (${audit.grade}) with ${audit.findings.length} gap(s) to fix.`;
}

// --- Jira issue panel resolver (runs as the viewing user) ---

const resolver = new Resolver();

resolver.define('getHandover', async ({ context }) => {
  const issueKey = context?.extension?.issue?.key;
  if (!issueKey) return { error: 'No issue in context.' };
  try {
    const audit = await auditOne(api.asUser(), issueKey);
    return { audit, packet: buildPacket(audit, {}) };
  } catch (err) {
    return { error: String(err?.message || err) };
  }
});

resolver.define('postHandover', async ({ context, payload }) => {
  const issueKey = context?.extension?.issue?.key;
  if (!issueKey) return { error: 'No issue in context.' };
  try {
    const message = await postHandoverCommentTool({
      issueKey,
      incomingOwner: payload?.incomingOwner || '',
    });
    return { message };
  } catch (err) {
    return { error: String(err?.message || err) };
  }
});

export const handler = resolver.getDefinitions();
