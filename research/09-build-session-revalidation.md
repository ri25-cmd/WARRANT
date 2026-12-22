# 09: Revalidating WARRANT against the 17 Nov 2026 build session

**Source:** https://youtu.be/6h-utBbScWE. I re-read the full transcript (`build-session-transcript-2026-11-17.txt`) on 22 Dec 2026. Quotes come from auto-captions, so wording is approximate.

## What the Forge team built (Danny Thompson, developer advocate)
1. **Work item cost calculator.** A Jira issue panel with KVS storage, built in about an hour with two prompts. Point: small real problems are fine.
2. **Meeting pipeline.**
   - Steps: transcript, then Custom UI, then an async queue, then a Forge LLM parse, then Jira tickets (asApp), then an optional Confluence page, then the ticket is assigned to an **assignable agent**, then Rovo researches via Teamwork Graph.
   - Pain addressed: "work lost after meetings".
3. **WhatsApp voice to ticket.**
   - Steps: Twilio, then a Forge web trigger with signature check, then Gemini transcription, then an async queue, then a Jira ticket, then a Jira Automation rule, then a Rovo agent that restructures it as a PM would.
   - Then the ticket is moved to an "approved for agent" column, and Copilot works it.
   - His stance: "**human in the loop, not human near the loop**. I architect … the places where a human should interact."
   - He keeps the raw original in history: "I'd want to know the original context … if something goes wrong down the pipeline."
4. **Loom "record for agent" plus Atlassian MCP.** The agent creates Jira tickets with acceptance criteria. Then "at the end of a sprint, I can see all the story points that an agent took care of and all the story points that humans took care of."

**Direction these show:** agents doing real work inside Jira workflows, humans placed deliberately at checkpoints, provenance kept, and MCP used to drive Jira from outside tools.

## What judges look for (Adam Moore, Forge GPM, "my fifth Codegeist")
| Guidance | WARRANT today |
|---|---|
| "Understand a real problem … and use the **context from the products in our platform**" (theme: *Build with context*) | ⚠️ Only Jira work items. No Confluence or Teamwork Graph context |
| "Target one of those categories and **go deep**: a persona, team or industry" | ✅ Chief engineers in hardware programs. Frame it as manufacturing, the term the rules use |
| "Moved **well beyond** summarise-this-ticket or a **generic dashboard**" | ✅ The engine isn't a summariser. ⚠️ The ledger page could look like a dashboard if the video leads with it |
| "Think about how people's workflows are **changing with AI and agents**" | ⚠️ Not in the pitch. This is the biggest framing gap |
| Rovo agents, remote agents, "**expose your app via the Atlassian MCP server**" for Claude Code or Codex | ✅ rovo:agent, actions and rovo:mcp |
| Forge changelog as a hint (MCP, skills, agentConnector, Teamwork Graph moved to Preview) | ✅ MCP. ❌ Teamwork Graph |
| "Apps that will resonate with customers and succeed on the Marketplace" | ⚠️ Big-team features missing: templates and required approvers |
| "This app only won because it has a really good video … but that's a huge part of it" | ❌ Not started |
| Gates over chat: "people don't really need to change anything about their habits" | ⚠️ Labels and comments only flag. No transition gate yet |
| "One golden journey … we are just verifying that what they showed in the video could be true" | ✅ Designed for this. ❌ Not yet deployed |
| "With the rise of vibe coding … more apps than ever" | ✅ Deterministic engine with 30 tests and real algorithms is a differentiator, if the video shows it |
| AI-written text is fine, "AI slop" is obvious | Keep the docs and the video tight and specific |

## Verdict
- **The idea fits the guidance.** It solves a real problem in depth, sits inside existing workflows, uses MCP and agents, and is not a dashboard or a summariser.
- **The pitch misses the two things the session stressed most:**
  1. **The agent era.** As agents (assignable agents, Copilot, Claude Code through MCP) change Jira faster than humans can review, sign-offs go stale faster. WARRANT is the guardrail that keeps a human in the loop.
  2. **Platform context beyond Jira.** The theme is *Build with context*, and we read only Jira.

## Changes that raise alignment (ranked by value per hour)
1. **Agent-era framing.** Pitch only, no code.
   - "Agents are changing your program faster than anyone can re-review it. WARRANT tells humans exactly which sign-offs an agent's change just invalidated, and agents can ask WARRANT (over MCP) whether an approval still holds before they act."
   - Record a demo beat: a Rovo or Claude Code agent moves the supplier date, then the human sign-off goes stale, then the human re-approves.
2. **Sticky invalidation.** This is Danny's "human in the loop, not near the loop". A fixed fact must not silently restore an approval; a human re-approves. Also in `codegesit.md`. About 1 h.
3. **Workflow gate.** A Jira workflow validator blocks "Approve/Release" while the warrant is stale. This is Adam's direct answer to the gates question. About 2–3 h.
4. **A pre-action check over MCP.** A tool like `warrant-check(issueKey)` returning `{valid, reasons}` that coding and assignable agents call before acting. Small, since it reuses explain. About 1 h.
5. **Confluence evidence.** A condition "design document unchanged since sign-off" (page version), giving cross-product context. About 2–3 h. Teamwork Graph stays out: Preview, empty-result pitfalls, no time.
