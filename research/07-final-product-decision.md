# 07: Final product decision

**Decided 21 Dec 2026, 17:30 IST.**

## Decision
Build **WARRANT: conditional sign-off for engineering programs.**

> An approval is a bet that certain program conditions will stay true. WARRANT records them at sign-off, re-checks them against live Jira data whenever that data changes, invalidates only the affected decisions, and lets you simulate a change before you make it.

**Category:** Apps for Specialized Industries (hardware, space and robotics engineering programs).
**Bonus claimed:** Best app with Atlassian MCP (`rovo:mcp`). It also qualifies for Best Agents through `rovo:agent` and actions.

## Why this, and not the alternatives
- It is the only option that leads on the tie-breaker (Technological Implementation) and still differs from existing tools, given the competitor scan.
- It reuses the deterministic engine already written and unit-tested.
- It fits the guidance from the judges' side: **gates inside the workflow**, one golden journey, MCP exposure, and depth on one persona.

## What is in scope (MVP, must ship)
1. **Condition kinds:**
   - PIN, with tolerance
   - THRESHOLD, on any field
   - JQL_COUNT
   - DATE_ORDER, across issues with a buffer
   - DEPENDS_ON, which can be set to tolerate drift
2. **Sign-off** with an evidence snapshot and fingerprint. Multiple approvers. Re-approval with a note. Revocation.
3. **Live re-evaluation** on Jira issue events, through a reverse index and a queue, plus a scheduled sweep and an "Re-check now" button.
4. **Native write-back:** the `warrant-stale` / `warrant-blocked` labels, and a comment explaining what changed.
5. **Issue panel:** state, headline, the conditions with before → now, approvals, sign-off, and the condition builder.
6. **Project page:**
   - the decision ledger
   - the dependency/impact graph
   - what-if simulation
   - an activity log
   - Load sample program
7. **Rovo agent plus four GET actions:** list decisions, explain decision, impact of issue, what-if. All four are exposed through `rovo:mcp`.

## Stretch (only once the core has been verified on the demo site)
- A Confluence macro badge.
- A Jira workflow validator that blocks a transition while a warrant is stale (Preview module).
- Teamwork Graph owner and team context.
- Realtime push instead of polling.

## Explicitly out of scope
- Forge LLM, which has a cost and no free tier.
- External services or remotes.
- Cost modelling of the ECO itself (the CUTLINE simulation).
