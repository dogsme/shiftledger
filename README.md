# ShiftLedger

The incident is not over. The shift is.

ShiftLedger is an Atlassian Forge app that audits whether a Jira issue
can survive an on-call handover. It scores one issue from 0 to 100 on
the things that actually strand the next shift: no owner, no recent
update, an open blocker with nobody named to unblock it, an unanswered
question as the last comment, no Confluence runbook linked, and no
written next step. Every point lost names the field and the fix.

It shows up in two places:

- A Jira issue panel, where the outgoing owner is already looking,
  with a button that posts the handover packet as a comment.
- An MCP server exposed through the Forge `rovo:mcp` module, so a Rovo
  agent or a third-party MCP client can run the audit before a shift
  change. A bundled `SKILL.md` gives agents the calling order.

Built for Codegeist 2026. Category: Apps for Software Teams. Bonus
target: Best app with Atlassian MCP.

## MCP tools

| Tool | Inputs | Writes |
| --- | --- | --- |
| `audit-handover` | `issueKey` | No |
| `list-handover-risks` | `projectKey`, optional `limit` | No |
| `build-handover-packet` | `issueKey`, optional `incomingOwner` | No |
| `post-handover-comment` | `issueKey`, optional `incomingOwner` | Yes, one Jira comment, only on explicit request |

## Run the tests first

The scoring core has no Forge imports, so it tests anywhere:

```bash
npm test
```

## Deploy to your Jira site

You need Node 22 or 24, an Atlassian developer account, a Jira Cloud
site you can install apps on, and Rovo activated on that site for the
agent tools. The issue panel works without Rovo.

```bash
npm install -g @forge/cli@latest   # 13.3.0 or higher for rovo:mcp
forge login
cd shiftledger
npm install
forge create --template blank
```

`forge create` registers the app and prints an app id. Paste that id
into `app.id` in `manifest.yml`, replacing the placeholder, then:

```bash
forge deploy
forge install    # choose Jira, confirm scopes, enter your site URL
```

Open any issue to see the panel. For the MCP tools, open Rovo in Jira,
create an agent, and add the ShiftLedger tools under Connected apps.
Third-party MCP clients connect using the app id, following Atlassian's
Rovo MCP connection steps.

Scopes: `read:jira-work` for the audit, `write:jira-work` only for
posting the packet comment. MCP handlers run `asApp()`, which
Atlassian recommends for third-party MCP clients because `asUser()` can
fail there without an app consent entry. The panel resolver runs
`asUser()`.

## Layout

- `manifest.yml` - issue panel, `rovo:mcp` module, four actions, scopes
- `src/index.js` - MCP tool handlers and the panel resolver
- `src/core/handover.js` - the scoring rules, pure and tested
- `src/frontend/index.jsx` - UI Kit issue panel
- `skills/shift-ledger-handover/SKILL.md` - agent calling order
- `test/handover.test.js` - `node --test` suite for the core
- `site/` - product pages, deployed to GitHub Pages

## Honest status

Source complete and unit tested. Deployment and the judges'
installation link require the owner's Atlassian developer account, so
no installation link is claimed in this repository until that deploy
happens. See `SUBMISSION.md` for the exact remaining steps.

Best regards,
Icharu

Product pages: https://dogsme.github.io/shiftledger/
