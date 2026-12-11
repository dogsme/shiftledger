# Codegeist 2026 submission pack - ShiftLedger

Verified against https://codegeist2026.devpost.com/ on 2026-12-12.
Pool $120,000. Three categories at $15,000 / $8,000 / $5,000. Four
bonus types at $1,500 each to six projects each, 24 bonus awards.
One submission can win one category prize and one bonus prize.
Deadline in the task brief: Wed 23 Dec 2026 03:00 WIB, which matches
22 Dec 2026 12:00 Pacific on the official page. Submit a day early.

## Category and bonus

- Category: Apps for Software Teams
- Bonus target: Best app with Atlassian MCP (Forge app exposing an MCP
  server through the `rovo:mcp` module)
- Team: solo

## Devpost fields, ready to paste

Project name: ShiftLedger

Tagline: The incident is not over. The shift is. ShiftLedger audits
whether a Jira issue can survive an on-call handover, inside Jira and
as MCP tools for your agent.

Inspiration:
Every on-call team knows the end of a shift with an incident still
open. The person who understands the issue closes their laptop, and
the next person inherits a ticket, a chat thread they cannot see, and
a question nobody answered. We kept asking why handover tools
summarize tickets when the real failure is simpler. The issue often
has no owner, no recent update, no runbook link, and no written next
step. Nobody checks that before people log off. So we built the check.

What it does:
ShiftLedger scores a Jira issue from 0 to 100 on handover readiness.
It checks for an assigned owner, recent updates, open blockers, an
unanswered question as the last comment, a linked Confluence runbook,
and a written "Next step:" line. Every point lost names the field and
the fix. Inside Jira, an issue panel shows the score where the
outgoing owner is already looking. Through an MCP server, a Rovo agent
or a third-party MCP client can audit one issue, rank a project by
handover risk, build a markdown handover packet for the incoming
owner, and post that packet to the issue when a person explicitly
asks.

How we built it:
A Forge app with three modules. A jira:issuePanel in UI Kit, a
rovo:mcp module exposing four actions as MCP tools, and the actions
themselves backed by Forge functions calling the Jira REST API. The
scoring rules live in one pure module with no Forge imports, covered
by a node --test suite, so the logic is verifiable without an
Atlassian site. MCP handlers run asApp, following Atlassian guidance
for third-party MCP clients. The panel resolver runs asUser. A bundled
SKILL.md tells agents the calling order and forbids inventing an
assignee or a next step to make a score look better.

Challenges we ran into:
The hard part was deciding what not to build. A model-generated
summary would have been easy and useless at 3am, because nobody can
argue with it or fix it. Deterministic checks forced harder product
decisions. How many points is an ownerless issue worth against a stale
one? Is an unanswered question really a handover failure? We answered
those from the moment the tool is used, the last ten minutes of a
shift, and wrote each answer down as a test.

Accomplishments that we are proud of:
The audit is fully explainable. Every score decomposes into named
gaps with fixes a tired person can act on. The same core powers the
panel, the four MCP tools, and the local tests, so there is one set of
rules to trust or dispute. The write path is deliberately narrow. One
tool posts one comment, only on explicit request, and the other three
cannot write at all.

What we learned:
Context is not the same as readiness. Jira already holds the context.
What a handover needs is a short list of what is missing, checked at
the moment it can still be fixed. MCP turned out to be the right
surface for that, because the question "what will hurt the next shift"
gets asked in chat and in agents, not in a dashboard nobody opens.

What's next for ShiftLedger:
Confluence page checks for runbook freshness, Jira Service Management
incident queues, a shift-end digest that audits a whole rotation, and
per-team scoring weights. Marketplace listing after the hackathon.

Built with: Atlassian Forge, rovo:mcp, Jira REST API, UI Kit,
JavaScript, Node.js

## How the project meets the main technology requirement

ShiftLedger is a Forge app (manifest.yml, Forge functions, UI Kit
frontend) integrating Jira through the REST API and Rovo through the
rovo:mcp module, which exposes four actions as MCP tools. That is the
bonus requirement for Best app with Atlassian MCP, demonstrated in the
video by calling the tools from an agent.

## Access for judges - remaining steps for Icharu

The source is complete and tested, but deployment needs your Atlassian
developer account. Nothing here is faked. Do these in order:

1. Create or sign in to an Atlassian account, then create a free Jira
   Cloud developer site at go.atlassian.com/cloud-dev. Activate Rovo
   on that site so the MCP tools appear in Rovo Studio.
2. `npm install -g @forge/cli@latest` (13.3.0 or higher), then
   `forge login`.
3. In this folder: `npm install`, then `forge create --template blank`
   and paste the printed app id into `app.id` in manifest.yml,
   replacing the placeholder.
4. `forge deploy`, then `forge install`. Choose Jira, confirm the
   read:jira-work and write:jira-work scopes, enter your site URL.
5. Seed three demo issues: one healthy, one ownerless and stale with a
   question as the last comment, and one blocked. Link a Confluence
   runbook page to the healthy one as a remote link.
6. In Jira, open Rovo, create an agent, add the four ShiftLedger tools
   under Connected apps, publish it.
7. Generate the judges' installation link with Atlassian's "Start
   sharing your app" flow from the developer console, and paste that
   link into the Devpost submission with these instructions:
   "Install on a Jira Cloud site, open any issue to see the
   ShiftLedger panel, or ask the connected Rovo agent to audit an
   issue key. Sample keys from the demo site are in the video."
8. Record the video below, upload to YouTube as public, paste the URL.
9. Register on Devpost and submit before the deadline. Registration,
   submission, and the YouTube upload are yours to press.

## Video script, under 5 minutes, English voiceover

Target 3 minutes 40 seconds. Screen recording of the demo Jira site,
voiceover recorded separately and laid over. Speak slowly. Every claim
on screen must be the real app.

- 0:00-0:20 Hook. Show the ownerless incident issue.
  "The incident is not over. The shift is. This ticket is about to
  change hands, and nobody has checked whether it can."
- 0:20-0:50 Problem. Scroll the comments, show the unanswered question.
  "No owner. No update since yesterday. The last comment is a question
  nobody answered. The context exists, somewhere. Readiness does not."
- 0:50-1:40 Panel. Open the ShiftLedger panel, read the score and gaps.
  "ShiftLedger scores handover readiness from zero to one hundred.
  Every point lost names the field and the fix. Owner, staleness,
  blockers, unanswered questions, runbook, next step."
- 1:40-2:30 MCP. Switch to the Rovo agent. Ask: "What will hurt the
  next shift in OPS?" Show list-handover-risks, then audit one issue.
  "The same audit is an MCP server, exposed from Forge with the
  rovo:mcp module. An agent can rank a whole project by handover risk
  before anyone logs off."
- 2:30-3:10 Packet. Ask the agent to build the packet for the incoming
  owner, then post it. Show the comment landing on the issue.
  "The packet is the document the incoming owner reads. Posting it is
  the only write, and it happens only when a person asks."
- 3:10-3:40 Close. Show the healthy issue scoring READY.
  "Fix the gaps, and the score says ready. ShiftLedger. Checked before
  someone logs off."

Title: ShiftLedger - can this Jira issue survive the handover?
Description: Codegeist 2026 entry. Apps for Software Teams, Best app
with Atlassian MCP. Source and install steps in the repository link.

## Checklist before pressing submit

- [ ] Installation link generated and tested in a private window
- [ ] Video public on YouTube, under 5 minutes, bonus shown on screen
- [ ] Category and bonus selected on the form
- [ ] Repository link public, README matches the video
- [ ] No claim in the text that the video does not show
