# Test results

**Status key:**
- ✅ Passed and observed.
- ⏳ Not yet run. Requires a Forge login and a deployed app.
- ❌ Failed.

## Automated: engine unit tests (`npm test`, vitest)
**Run:** 2026-12-22 (re-run after the sticky re-approval and gate changes). **Result: 34 / 34 passed. ✅**

| Suite | Tests | Covers |
|---|---|---|
| `test/engine.test.ts` | 19 | Canonicalising dates, datetimes, numbers, status, users, lists and options. Operators. Fingerprint stability. PENDING → WARRANTED. Cross-issue date breach with cascade. Aggregate JQL breach. Selective invalidation (tolerant vs strict). Pin beyond tolerance. Date drift with slack. Missing evidence never passes. Re-approval and revocation. Status regression. Cycle detection. Four-level chain in any input order. What-if is read-only with propagation paths. JQL overrides. Moving the reference date. `requiredEvidence` minimal fetch plan. |
| `test/sample-scenarios.test.ts` | 15 | Every scenario in `DEMO_STORYBOARD.md` and `JUDGE_INSTALLATION_GUIDE.md`, against the exact condition set in `src/seed.ts`. Includes the realistic trade-off where re-planning qualification later breaks the CDR buffer. Also covers sticky voiding (fixing evidence does not restore a sign-off, while drift never voids) and the workflow gate's golden journey (slip → blocked → fixed but still blocked → re-approved → allowed). |

**Typecheck:** `npx tsc --noEmit` is clean. ✅

## UI rendering: local preview harness
**What the harness is:** it uses the real engine and a mocked bridge, at `static/ui/preview/`. **What was checked:** headless Chrome screenshots of these scenarios:
- the project page, supplier-slip scenario, at 1440 px;
- the issue panel on the decision (STALE) at 760 px;
- the issue panel on the evidence issue at 760 px.

**Results:**
- ✅ Layout, states, condition rows, struck signers, graph and audit trail all render.
- **Fixed after inspection:**
  - The before/after values squeezed the labels in the narrow detail column. They now sit on their own line.
  - The remove buttons were visually noisy. They now appear only on hover.
  - Struck-through sign-offs needed an explanation. A caption now explains them.

## On-site (Forge demo site)
| Check | Status |
|---|---|
| `forge lint` clean | ⏳ (needs login) |
| Deploy to development and production | ⏳ |
| Install with `forge install --demo-site` | ⏳ |
| Schema migration on install | ⏳ |
| Load sample program in a new team-managed project | ⏳ |
| S1 supplier slip, then STALE, labels and comment | ⏳ |
| S2 new NCR issue, then STALE through the query | ⏳ |
| S3 tolerated drift, with only the strict dependent blocked | ⏳ |
| S4 what-if, with no Jira writes | ⏳ |
| Product event latency observed (seconds) | ⏳ |
| Permission check: a user without project access gets FORBIDDEN | ⏳ |
| Redaction: evidence in an issue the user cannot browse shows "Restricted" | ⏳ |
| Rovo agent answers via its actions | ⏳ |
| rovo:mcp tools callable (Rovo Studio or external client) | ⏳ |
| Install via the sharing link on a **second** site | ⏳ |
| Workflow validator "WARRANT sign-off is valid" blocks a transition (team-managed and company-managed) | ⏳ |
| `warrantState = STALE` JQL returns the decision (entity property indexed) | ⏳ |
| Stale comment @mentions the approvers, and they receive the notification | ⏳ |
| `warrant-check-before-act` returns safeToProceed=false via Rovo and MCP | ⏳ |
| Migration v013 (`voided_at`) applies on upgrade | ⏳ |

## On-site results — 22 Dec 2026, dev site one-atlas-h3m2u, space KLR (screenshots: Jira1/2, Jira_T1–T4.png)
| Check | Result |
|---|---|
| Register, lint, deploy (development), install on the Jira demo site | ✅ lint: no issues. App eligible for "Runs on Atlassian" |
| Load sample program: 9 issues and 4 decisions, all WARRANTED, audit trail PENDING→WARRANTED | ✅ |
| Map, detail panel with live values (31 Jan 2027 vs 2 Mar 2027, 16 d slack, 14 d buffer) | ✅ |
| What-if KLR-1 +20 d: KLR-6 STALE (4 d short of buffer); KLR-7/8/9 BLOCKED | ✅ matches the engine tests |
| What-if KLR-2 +20 d: KLR-6 STALE (exceeds ±7 d), KLR-7 STALE (15 d short), KLR-8/9 BLOCKED | ✅ |
| What-if JQL count → 1: KLR-6 STALE, 3 blocked | ✅ |
| What-if KLR-5 +20 d: KLR-9 STALE, KLR-7 DRIFTED, KLR-8 stays WARRANTED (tolerant dependency) | ✅ |
| Simulation calls: 0.45–1.1 s server time | ✅ (from forge logs) |
| Fixed after review: in a simulation, the map turned *every* line into a broken decision red. Lines now follow each condition's own simulated result (v2.4.0) | ✅ deployed |
| Real field change, trigger, comment with @mention, sticky re-approval, gate, JQL property | ⏳ next |

## v2.5.0 — 22 Dec 2026: plain language, expiry, "any Done status"
- **Automated tests:** 42/42 pass (`npx vitest run`).
  - New: `test/expiry-and-done.test.ts` (7 tests).
  - New: sample test "looking 31 days ahead expires only the purchase-order sign-off".
- **New check type — Expiry (REVIEW_BY):**
  - valid for N days after each sign-off, or until a fixed date;
  - warns in the last 7 days ("sign-off expires in 3 days");
  - an expired sign-off is cancelled until someone signs off again, and signing off again renews it;
  - holds dependent decisions; blocked by the workflow gate.
- **"Try a change"** has a "Today · look ahead in time" option.
- **New value for status checks — "any Done status"** (Done, Closed, Resolved…): a "Done → Closed" change is no longer reported as broken.
- **Display names now in plain language** (internal codes unchanged for JQL and agents):

  | Internal code | Shown as |
  |---|---|
  | WARRANTED | Valid |
  | DRIFTED | Changed but OK |
  | STALE | Needs review |
  | BLOCKED | On hold |
  | PENDING | Not signed |

- **Page renames:**
  - "Decision ledger" → "Sign-off tracker"
  - "What-if simulation" → "Try a change"
  - "Audit trail" → "History"
  - "Conditions" → "What this sign-off depends on"
  - "Create warrant" → "Track this sign-off"
- **Sample program:** check names rewritten; the test-rig check uses "any Done status"; the purchase order has a 30-day expiry.
- **On site:** deployed to development (v2.5.0). ⏳ Visual check by the owner. Re-load the sample to get the new checks.

## v2.8.0–v2.10.0 — 22 Dec 2026: the remaining `codegesit.md` items
- **Automated tests:** 48/48 pass.
  - New: unverifiable, rich text, original signers, evidence provider (`test/evidence-provider.test.ts`).
- **"Can't check" state (UNVERIFIABLE):**
  - shown when a fact was deleted or can't be read;
  - cancels the sign-off and puts dependent decisions on hold;
  - label `warrant-unverifiable`; purple status.
- **Deleted issues:** `avi:jira:deleted:issue` is handled instantly. A deleted decision issue removes its record, and decisions relying on it go on hold.
- **Background check:** every 5 minutes (was hourly). Confirmed running in `forge logs` (sweeps at 14:36 and 14:49 UTC).
- **Add-a-check form:** a search check shows "Finds N issues right now — this check would pass / fail".
- **Issue panel history:** a History section (last 3, "Show all").
- **Rich text (Description):** compared as words. Changes read "Text edited (19 → 19 words) — changed: “…300 thermal cycles…”".
- **After a cancellation:** only the people who signed before, or a project admin, can sign off again. The panel names them.
- **Natural-language checks:** the Rovo action and MCP tool `warrant-add-check`. Rovo's model maps a sentence to the check inputs, and the same server validation applies. Agents can't sign off. ⏳ Not yet tried in Rovo on the site.
- **Evidence-provider interface:** `src/engine/evidence.ts` (`EvidenceProvider`, `gatherFacts`); Jira is the first implementation (`jiraEvidence`).
- **Confluence evidence, deliberately not built:** a Jira-installed Forge app needs a second install in Confluence to call its API. Community reports describe "scope does not match" errors without it. That would add an install step for every judge.

## v3.1.0 — 22 Dec 2026: evidence from Confluence (and GitHub, switched off)
- **Automated tests:** 60/60 pass (`test/external-evidence.test.ts`).
  - Covered: link parsing, a Confluence spec edit → "Needs review" with a readable text diff, and a deleted source → "Can't check".
- **Confluence: built and deployed; reading a real page not yet verified.**
  - Checks: "Must not change" or "Must be" on a page's text, version, title or status.
  - Reacts instantly to `avi:confluence:updated:page`.
  - Page titles are read as the viewing user, so hidden pages stay hidden.
  - Scopes added: `read:page:confluence`, `read:confluence-content.summary`.
  - Installed in both Jira and Confluence on the demo site with `forge install`. The Jira install was upgraded to the new major version.
- **GitHub: implemented and unit-tested, but switched off** (`GITHUB_ENABLED = false`, no egress in the manifest).
  - With it on, `forge eligibility` reported "not eligible — App is egressing data".
  - Unauthenticated access is limited to public repositories and ~60 requests per hour.
  - With it off, v3.1.0 is eligible for "Runs on Atlassian" again (verified with `forge eligibility`).
- **"Page deleted" trigger: not used.** It needs `write:confluence-content`. Deleted pages are caught by the 5-minute re-check instead.

### Live run, 22 Dec 2026 (demo site): first real Confluence check
- 17:03 UTC: the "Must not change" check on KLR-17 read the real page **J3 Actuator Qualification Spec** (ENGS, page 3375105).
  - Logged: `sourceFields ok`, `readField ok in 416 ms`, `addCondition ok`.
- 17:04 UTC: the user re-signed KLR-17 (`signOff ok`).
- 17:05:54 UTC: the page was edited to version 2 (500 → 300 thermal cycles).
- 17:06:21 UTC: the 5-minute sweep reported `{"KLR":1}`, i.e. one state change in KLR, about 27 s after the edit.
- **Not observed:** an event-driven `evaluated KLR` line from `avi:confluence:updated:page`.
  - The change was caught by the scheduled re-check, not by the instant event path.
  - Likely cause, not yet verified: the Confluence installation keeps separate app storage, so it finds no decisions.
- **Confirmed result:** KLR-17 received the label `warrant-stale`, and WARRANT posted a comment that @mentioned the signer:
  > ⛔ WARRANT · This sign-off needs review — Actuator spec unchanged since sign-off: Text edited (32 → 32 words) — changed: "shall survive 300 thermal cycles between −40 °C and +85 °C w…" — changed since sign-off.
- v3.2.0 changes the comment footer from "live Jira data" to "live Jira and Confluence data". It is still eligible for Runs on Atlassian.

### Live run, 22 Dec 2026: workflow gate
- The user added the rule **WARRANT sign-off is valid** to the transition into Done in KLR's team-managed workflow (one workflow shared by all work types).
- I attempted KLR-17 → Done through the Atlassian connection, acting as the user. **Jira rejected it with HTTP 400 TRANSITION_FAILED:**
  > WARRANT: KLR-17 can't move on yet. Needs review — 1 check still failing. Actuator spec unchanged since sign-off: Text edited (32 → 32 words) — changed: "shall survive 300 thermal cycles between −40 °C and +85 °C w…" — changed since sign-off. An approver must sign off in the WARRANT panel.
- KLR-17 stayed in To Do.
- **Allow cases, verified live:**
  - KLR-19, a new task with no sign-off: To Do → Done **allowed**.
  - KLR-16, a decision with a valid sign-off: → Done **allowed**, then moved back to To Do.
  - The logs show no "gate failed open" errors, so these passes came from the gate logic and not from its error fallback.
  - The status changes re-evaluated KLR with 0 state transitions, so the demo state is unchanged.

### Live run, 22 Dec 2026: Rovo agent "Warrant Officer"
- Two "Warrant Officer" agents appear in Rovo, one per installation (Jira and Confluence). The user picked the first.
- Asked: "Is it safe to release KLR-17?" The answer was correct:
  > It is not safe to release KLR-17 because its sign-off is currently Needs review (STALE). The "Must not change" check on the Actuator spec failed because the text was edited since the sign-off was given… A human approver needs to review the changes to the spec and re-sign KLR-17 before you proceed with the release.
- The answer uses WARRANT-internal terms ("Must not change", "STALE") that don't appear in the issue's comment. This points to an action call, but v3.2 actions didn't log, so the call isn't proven from the logs.
- v3.3.0 adds an `agent action <name> ok in N ms` log line to every Rovo and MCP action.
- **Tool call proven (v3.3.0):** asked "What sign-offs in KLR need attention?", the agent answered correctly (KLR-17 needs review because the actuator spec text was edited; KLR-15, 16 and 18 are valid).
  - The log shows: `17:34:54Z agent action actionListDecisions ok in 1759 ms`.
