# Devpost draft: WARRANT

**Tagline:** Sign-offs that know when they've expired. Conditional approvals for engineering programs, re-checked against live Jira data.

**Category:** Apps for Specialized Industries. Built for hardware, space and robotics programs, where a decision signed against yesterday's supplier date or test status becomes expensive at integration.

**Bonus prize:** Best app with Atlassian MCP. WARRANT exposes five tools through `rovo:mcp`, including `warrant-check-before-act`, which agents call before changing work. It also ships an open-source `skills/warrant/SKILL.md` that users can add to third-party agents such as Claude Code or Codex. The same tools power a Rovo agent (`rovo:agent` plus `action`).

---

## Inspiration
In engineering programs, decisions are signed against facts that keep moving. "Adopt the Rev C drive" assumed the supplier would deliver two weeks before qualification. "Release the flight purchase order" assumed that change was still valid. When the supplier slips, nobody re-opens the sign-off. The error surfaces at integration and test, where NASA's cost-escalation study puts the fix at 21–78× the requirements-phase cost.

We looked hard at what already exists:
- **Approval-integrity apps** (LedgerSeal, Signoff, Approval Gate, Approval Evidence for JSM, Comala) fingerprint the approved item's *own* fields and gate its transition when they change.
- **Suspect-link tools** (easeRequirements, Jama) flag a linked item one hop away.
- **None of them** watch the *program conditions* a decision depends on: counts of open nonconformances, one issue's date against another's, other decisions. None of them let you simulate a change first.

## What it does
WARRANT turns any Jira issue into a **warranted decision**: a sign-off that holds only while its conditions hold.
- **Five condition types, on any issue and any field:**
  - **Date order:** one issue's date plus a buffer must land before another's.
  - **Query count:** live JQL, for example open nonconformances = 0.
  - **Field limit.**
  - **Pin with tolerance.**
  - **Depends on another decision.** It can tolerate upstream drift or be strict.
- **Sign-off captures an evidence snapshot**, with the value of every condition, and a fingerprint. Editing the conditions resets all sign-offs, so nobody can loosen a condition quietly.
- **Live re-checking.**
  - Jira product events go through a reverse index of evidence, so only affected decisions are re-evaluated. An hourly sweep catches anything missed.
  - Each decision becomes **WARRANTED**, **DRIFTED** (moved within tolerance), **STALE** (sign-off no longer valid) or **BLOCKED** (an upstream decision is not valid).
- **Selective invalidation.** A five-day slip that sits inside tolerance only *drifts* the change order. Strict dependents pause; tolerant dependents keep going.
- **Written back into Jira itself.** The labels `warrant-stale` and `warrant-blocked` are searchable with JQL and show on boards. An explanatory comment lists the "at sign-off → now" values.
- **What-if simulation.** "If the supplier slips 21 days, what breaks?" It runs the same engine, is read-only, and animates the cascade on the dependency map.
- **Rovo agent "Warrant Officer" and MCP tools.** These cover:
  - list decisions
  - explain a decision
  - find what relies on an issue
  - what-if

  The AI explains and explores. **The deterministic engine decides validity.**
- **One-click sample program.** A lunar-rover actuator change with its supplier, test campaign, nonconformance and CDR, so the whole journey can be tested in two minutes.

## How we built it
- **Forge modules:** `jira:issuePanel` and `jira:projectPage` (Custom UI, React), product-event `trigger` with `ignoreSelf`, `consumer` queues, `scheduledTrigger`, **Forge SQL**, `rovo:agent` with 4 GET `action`s, and `rovo:mcp`.
- **The engine is pure TypeScript with no platform imports:**
  - canonicalisation of any Jira field type;
  - condition evaluation with tolerances;
  - dependency ordering with cycle detection;
  - evidence snapshots;
  - read-only what-if with propagation paths.

  It is covered by **30 unit tests**, including every scenario in our demo.
- **Concurrency.** Compare-and-set state updates in Forge SQL, so concurrent evaluators never double-post.
- **Permissions:**
  - Evidence is read as the app, so there is one consistent truth.
  - Every user-facing entry point checks Jira permissions as the user.
  - Evidence from issues the user cannot browse is redacted.
- **No egress, no external services, no LLM costs.**

## Challenges
- Making "changed" meaningful: we needed to separate *drift within tolerance* from *breach*, and *strict* from *tolerant* dependencies, so a small slip doesn't flood the program with false alarms.
- Event latency and self-triggering: we built a reverse index, an `ignoreSelf` filter, a label-only change guard, and a sweep backstop.
- Keeping the demo honest: every scenario in the video is pinned by a unit test against the exact sample data.

## Accomplishments
*[fill after on-site verification. Only list what was observed.]*

## What's next
- A Jira workflow validator that blocks a transition while a warrant is stale.
- A Teamwork Graph connector to ingest PLM change orders.
- A Confluence design-review badge.
- A Marketplace listing.

## Built with
Atlassian Forge · Jira Cloud · Rovo · Atlassian MCP (`rovo:mcp`) · Forge SQL · TypeScript · React · Vite · Vitest

## Testing instructions
See `docs/JUDGE_INSTALLATION_GUIDE.md` (paste the final version here). **Reminder to judges:** enable WARRANT's MCP tools under admin.atlassian.com → Apps → Sites → Connected apps.
