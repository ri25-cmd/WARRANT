# Gap analysis: `codegesit.md` plan vs what is built

**Reviewed:** 22 Dec 2026. Each claim was checked against the source (`src/engine`, `src/service.ts`, `manifest.yml`).

## Verdict
- **Same direction.** Both describe "continuous referential integrity between decisions and the facts that justify them": approvals with premises, a baseline at sign-off, event-driven re-checking, re-approval with history.
- **We went further** on dependent decisions, what-if, the reverse index, the ledger, the graph, and Rovo/MCP.
- **We deviate in two important places.**

## The two deviations
1. **Order of work.** The file's first rule is to deploy to Forge before writing the engine. We built the engine and UI first, and **nothing is deployed yet**. This is the biggest risk.
2. **Re-assessment after a fix.** The file says that a violated premise which becomes satisfied again must still require human reassessment, and calls this "the thing that differentiates this from monitoring". **Our engine auto-restores to WARRANTED** (test S5b and the judge guide assert this). We should adopt the file's rule.

## Feature by feature
| codegesit.md | Built? | Notes |
|---|---|---|
| Decision / Approval / Premise / Evaluation | ✅ | Evaluations are computed and logged as events |
| Immutable baseline at approval | ✅ | Snapshot plus fingerprint for each sign-off |
| FIELD_EQUALS | ✅ | Field limit, = |
| FIELD_UNCHANGED | ✅ / ⚠️ | Pin with tolerance. Rich text (e.g. Description) is compared as raw JSON, so the display is unreadable |
| NO_MATCHES (JQL), exact counts, enhanced search | ✅ | Paged `/rest/api/3/search/jql` |
| REVIEW_BY (time-based expiry) | ❌ | Not implemented |
| SATISFIED / VIOLATED / UNKNOWN | ⚠️ | Missing or unreadable evidence is folded into STALE; there is no separate UNVERIFIABLE state |
| REVIEW_REQUIRED persists until a human re-assesses | ❌ | Auto-restores (deviation 2) |
| Re-approval creates a new revision; history is kept | ✅ | Superseded sign-offs are shown struck through |
| Only the original approver can withdraw | ✅ | Withdrawing removes only the caller's own sign-off |
| Approve only when the premises hold | ✅ | Pins are the exception |
| Structured form, no JSON, raw JQL for advanced users | ✅ | Live preview of current values |
| Events: created, updated, deleted | ⚠️ | No subscription to `avi:jira:deleted:issue` |
| Reconciliation every 5 minutes | ⚠️ | Hourly |
| Reverse index: not needed for the MVP | Exceeded | Built anyway |
| Permission safety | ✅ / ⚠️ | Per-user redaction is in place, but JQL counts are not redacted |
| Comment notification with previous vs current evidence, deduplicated | ✅ | Compare-and-set prevents duplicates |
| Audit history | ✅ / ⚠️ | On the ledger, but there is no history view in the issue panel |
| Generic evidence-provider interface | ⚠️ | The Jira gateway is separate from the engine, but not behind a generic interface |
| Lint, production deploy, sharing link, second site | ❌ | Blocked on `forge login` |
| Demo beat "fixed, but reassessment still required" | ❌ | Cannot be shown until deviation 2 is fixed |
| Rovo as P2 | Exceeded | Built early for the bonus prize |

## Actions (in order)
1. Deploy and verify (needs the user's `forge login`).
2. Sticky invalidation: stay in REVIEW_REQUIRED/STALE until someone re-signs or withdraws.
3. A separate UNVERIFIABLE state for deleted or unreadable evidence.
4. Subscribe to `avi:jira:deleted:issue`; reconcile every 5 minutes.
5. REVIEW_BY expiry condition.
6. Readable "Description changed since sign-off" for rich-text fields.

## Three-way comparison: codegesit.md vs the 17 Nov build session vs WARRANT (added 22 Dec)
| Build-session guidance | codegesit.md | WARRANT |
|---|---|---|
| Human in the loop, not near it (Danny) | ✅ Sticky REVIEW_REQUIRED until re-approved | ❌ Auto-restores |
| Provision a site and test early | ✅ Deploy first | ❌ Not deployed |
| Go deep on a persona or industry (Adam) | ❌ Generic "deployment is safe" example, which is the crowded approval-integrity niche | ✅ Hardware or manufacturing chief engineer |
| Workflows changing with AI and agents; MCP and Rovo; changelog | ❌ Rovo is P2, avoid AI | ✅ rovo:agent, actions, rovo:mcp (the framing still needs to be about agents) |
| Context from Atlassian products | ⚠️ Confluence and GitHub only at P3; a "supporting document changes" test | ❌ Jira only |
| Gates rather than chat | ❌ Comments only | ❌ Labels and comments only |
| Non-trivial and not a dashboard (tie-break: Tech) | ⚠️ Four simple predicates; no reverse index needed | ✅ Cascade, tolerance, what-if, reverse index |
| One golden journey | ✅ Tight 3-minute demo | ✅ Storyboard |

**Conclusion:**
- codegesit.md is closer on **lifecycle discipline** (human reassessment, unverifiable state, deploy-first).
- WARRANT is closer on **depth, persona, and agents/MCP**.
- Merge them: adopt the file's lifecycle, and keep WARRANT's engine, domain and MCP.

## How natively we use Jira (audit)
**Used well:**
- Issue panel and project page.
- Product events with a queue and a sweep.
- JQL as a condition language users already know.
- Write-back of labels and comments, which are visible in JQL, boards, filters and Automation.
- Jira permission checks.
- Rovo agent, actions and MCP.

**Under-used, ranked:**
1. **Workflow transitions are not gated.** Use a Forge workflow validator to block Approve/Release while a warrant is stale.
2. **State is stored as labels.** Users can edit labels, so they are fragile. Use an issue entity property indexed for JQL (Forge `jira:entityProperty`), e.g. `warrant.state = STALE`. Keep the labels for visibility.
3. **Approvers are not @mentioned** in the stale comment, so they may never be notified. This is cheap to fix.
4. **Decision dependencies live only in our SQL.** Mirror them as Jira issue links, so they are visible in the issue view and Plans.
5. **No Confluence.** Add a "design document unchanged since sign-off" condition (page version).
6. **No status on board cards or list views.** A Forge custom field "Warrant" would show it. Larger effort; optional.
7. **Teamwork Graph is not used.** Skip it (Preview; no time).

Verify each module's manifest key in the Forge docs before building.
