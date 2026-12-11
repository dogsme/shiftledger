---
name: shift-ledger-handover
description: Run an on-call handover audit on Jira issues with ShiftLedger MCP tools before a shift change.
---

# Shift ledger handover

Use this when someone is about to go off shift, asks what the next shift
inherits, or asks whether an incident issue is safe to hand over.

1. If they name a project, call `list-handover-risks` first and report
   the worst three issues by score.
2. For each issue they care about, call `audit-handover` and relay the
   gaps in score order. Do not soften a NOT READY grade.
3. Ask who the incoming owner is. Then call `build-handover-packet`
   with that name and give them the packet.
4. Only call `post-handover-comment` when the user explicitly says to
   record it on the issue. It writes to Jira.
5. Never invent an assignee, a runbook, or a next step. If the tool
   says a gap exists, the fix belongs to a human on the team.
