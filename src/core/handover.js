// ShiftLedger core. Pure functions, no Forge imports, so the same logic
// runs in Forge functions and in local node --test runs.
//
// The question this answers is narrow on purpose: if the person holding
// this Jira issue goes offline in ten minutes, can the next person pick
// it up from what is written down? Every check is deterministic and
// points at a field a human can fix. No model guesses at intent.

const HOUR_MS = 60 * 60 * 1000;

export function adfToText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(adfToText).join(' ');
  const own = typeof node.text === 'string' ? node.text : '';
  const kids = node.content ? adfToText(node.content) : '';
  return `${own} ${kids}`.trim();
}

function hoursSince(iso, now) {
  const t = Date.parse(iso || '');
  if (Number.isNaN(t)) return null;
  return Math.max(0, (now - t) / HOUR_MS);
}

function isDone(issue) {
  const cat = issue?.fields?.status?.statusCategory?.key;
  return cat === 'done';
}

function blockerLinks(issue) {
  const links = issue?.fields?.issuelinks || [];
  const out = [];
  for (const link of links) {
    const type = (link.type?.name || '').toLowerCase();
    const inward = (link.type?.inward || '').toLowerCase();
    // "is blocked by" is the inward wording on the Blocks link type.
    if (link.inwardIssue && (type.includes('block') || inward.includes('blocked'))) {
      out.push(link.inwardIssue);
    }
  }
  return out;
}

function hasRunbookLink(remoteLinks) {
  return (remoteLinks || []).some((l) => {
    const url = (l.object?.url || '').toLowerCase();
    const title = (l.object?.title || '').toLowerCase();
    return (
      url.includes('confluence') ||
      url.includes('/wiki/') ||
      title.includes('runbook') ||
      title.includes('playbook') ||
      title.includes('postmortem')
    );
  });
}

function commentTexts(comments) {
  return (comments || []).map((c) => ({
    author: c.author?.displayName || 'Unknown',
    created: c.created || null,
    text: adfToText(c.body),
  }));
}

function hasNextStep(issue, comments) {
  const haystacks = [adfToText(issue?.fields?.description), ...comments.map((c) => c.text)];
  return haystacks.some((t) => /next step|next action|\[next\]|todo:/i.test(t || ''));
}

// Score one issue for handover readiness.
// issue: Jira REST issue object. comments: array of REST comment objects.
// remoteLinks: array from /issue/{key}/remotelink. now: epoch ms.
export function auditHandover({ issue, comments = [], remoteLinks = [], now = Date.now() }) {
  const f = issue?.fields || {};
  const findings = [];
  const add = (id, severity, points, message, fix) =>
    findings.push({ id, severity, points, message, fix });

  if (isDone(issue)) {
    return {
      key: issue.key,
      summary: f.summary || '',
      status: f.status?.name || '',
      score: 100,
      grade: 'CLOSED',
      findings: [],
      note: 'Issue is done. Nothing to hand over.',
    };
  }

  if (!f.assignee) {
    add('no-assignee', 'critical', 30,
      'Nobody is assigned. The next shift inherits an ownerless issue.',
      'Assign the incoming owner before the shift ends, not after.');
  }

  const priority = (f.priority?.name || '').toLowerCase();
  const urgent = priority.includes('highest') || priority.includes('high') || priority.includes('critical');
  const staleHours = hoursSince(f.updated, now);
  if (staleHours !== null && staleHours > 24) {
    add('stale', urgent ? 'critical' : 'warning', urgent ? 25 : 15,
      `No update in ${Math.floor(staleHours)} hours${urgent ? ' on a high priority issue' : ''}.`,
      'Post a status comment now, even if the status is "still waiting, and on what".');
  } else if (staleHours !== null && staleHours > 8) {
    add('quiet', 'warning', 8,
      `Last update was ${Math.floor(staleHours)} hours ago.`,
      'A one line status comment keeps the next shift from re-asking.');
  }

  const blockers = blockerLinks(issue).filter((b) => b.fields?.status?.statusCategory?.key !== 'done');
  if (blockers.length > 0) {
    add('blocked', 'critical', 20,
      `Blocked by ${blockers.map((b) => b.key).join(', ')}, still open.`,
      'Name who owns unblocking each blocker in a comment.');
  }

  const texts = commentTexts(comments);
  const last = texts[texts.length - 1];
  if (texts.length === 0) {
    add('no-comments', 'warning', 15,
      'Zero comments. All context lives in chat, calls, or one head.',
      'Write what was tried and what happened. Two lines beat none.');
  } else if (last && last.text.includes('?')) {
    add('open-question', 'warning', 12,
      `The last comment, from ${last.author}, ends in a question nobody answered.`,
      'Answer it, or say who can and by when.');
  }

  if (!hasRunbookLink(remoteLinks)) {
    add('no-runbook', 'warning', 10,
      'No Confluence runbook or playbook is linked to this issue.',
      'Link the runbook page as a remote link so the next shift finds it at 3am.');
  }

  if (!hasNextStep(issue, texts)) {
    add('no-next-step', 'warning', 15,
      'No "Next step:" line in the description or comments.',
      'Add one line starting with "Next step:" that a tired person can act on.');
  }

  if (f.duedate) {
    const due = Date.parse(f.duedate);
    if (!Number.isNaN(due) && due < now) {
      add('overdue', 'warning', 10,
        `Due date ${f.duedate} has passed with the issue still open.`,
        'Move the date with a reason, or escalate. Silent slips read as neglect.');
    }
  }

  const lost = findings.reduce((sum, x) => sum + x.points, 0);
  const score = Math.max(0, 100 - lost);
  const grade = score >= 80 ? 'READY' : score >= 50 ? 'RISKY' : 'NOT READY';
  findings.sort((a, b) => b.points - a.points);

  return {
    key: issue.key,
    summary: f.summary || '',
    status: f.status?.name || '',
    priority: f.priority?.name || 'None',
    assignee: f.assignee?.displayName || 'Unassigned',
    score,
    grade,
    findings,
  };
}

// A handover packet is the document the incoming owner actually reads.
// Plain markdown so it pastes into Jira, Confluence, or chat unchanged.
export function buildPacket(audit, { incomingOwner = '', generatedAt = new Date() } = {}) {
  const lines = [
    `# Handover packet - ${audit.key}`,
    '',
    `**${audit.summary}**`,
    '',
    `- Status: ${audit.status} - Priority: ${audit.priority}`,
    `- Current owner: ${audit.assignee}`,
    `- Incoming owner: ${incomingOwner || '(not named yet)'}`,
    `- Handover score: ${audit.score}/100 (${audit.grade})`,
    `- Generated: ${generatedAt.toISOString()}`,
    '',
  ];
  if (audit.findings.length === 0) {
    lines.push('No gaps found. This issue can change hands as it stands.', '');
  } else {
    lines.push('## Fix before this changes hands', '');
    for (const x of audit.findings) {
      lines.push(`- [ ] (${x.severity}, -${x.points}) ${x.message} Fix: ${x.fix}`);
    }
    lines.push('');
  }
  lines.push(
    '## Incoming owner, first ten minutes',
    '',
    '1. Read the last three comments, not the whole thread.',
    '2. Open the linked runbook before touching production.',
    '3. Confirm you are the assignee in Jira. If not, fix that first.',
    '4. Post "I have this" so the outgoing owner can actually log off.',
    ''
  );
  return lines.join('\n');
}

export function auditToText(audit) {
  if (audit.grade === 'CLOSED') return `${audit.key}: ${audit.note}`;
  const head = `${audit.key} "${audit.summary}" - handover score ${audit.score}/100 (${audit.grade}), owner ${audit.assignee}, status ${audit.status}.`;
  if (audit.findings.length === 0) return `${head} No gaps found.`;
  const body = audit.findings
    .map((x) => `- [${x.severity}] ${x.message} Fix: ${x.fix}`)
    .join('\n');
  return `${head}\n${body}`;
}
