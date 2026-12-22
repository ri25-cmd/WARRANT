# WARRANT: architecture

```
Jira (issues, JQL)                Forge platform                                   Users / agents
─────────────────                 ─────────────────────────────────────────────    ─────────────────
avi:jira:created/updated:issue ─► trigger onIssueEvent ─► Queue warrant-eval ─┐
                                   (ignoreSelf, reverse index lookup)          │
hourly scheduledTrigger ─────────► onSchedule (sweep all projects) ───────────┤
                                                                              ▼
                                   service.evaluateProject ── fetchFacts (asApp, only the fields/queries needed)
                                        │                      └─ engine.evaluateAll (pure, deterministic)
                                        ├─ Forge SQL: CAS state update, events
                                        └─ write-back: labels warrant-stale/blocked + ADF comment
Custom UI (issue panel, project page) ─ invoke ─► resolvers ─► same service (permission-checked as user, redacted)
Rovo agent "Warrant Officer" ─────────────────► actions (GET) ─► same service
External MCP client / Rovo Studio ── rovo:mcp ─► same actions
```

## Modules (`manifest.yml`)
| Module | Purpose |
|---|---|
| `jira:issuePanel` `warrant-issue-panel` (Custom UI) | Decision view, evidence view, builder, sign-off |
| `jira:projectPage` `warrant-project-page` (Custom UI) | Ledger, graph, what-if, audit trail, sample program |
| `trigger` `warrant-issue-events` | `avi:jira:created:issue` and `avi:jira:updated:issue`, with `ignoreSelf` |
| `trigger` `warrant-installed` | `avi:forge:installed:app` and `avi:forge:upgraded:app`; enqueues the schema migration |
| `scheduledTrigger` `warrant-sweep` | Hourly safety sweep. Product events can arrive up to 3 minutes late, and JQL counts can change through issues nobody watches. |
| `consumer` `warrant-eval`, `warrant-migrate` | Async evaluation (900 s budget) and migrations |
| `sql` `main` | Forge SQL (TiDB/MySQL) store |
| `rovo:agent` `warrant-officer` + 4 `action` (GET) | Natural-language access |
| `rovo:mcp` `warrant-mcp` | The same four tools over MCP |

## Code layout
- `src/engine/`: the **pure engine** (no Forge imports), unit tested.
  - `values.ts`:
    - `canonicalize` turns any Jira field (date, datetime, number, status, user, option, array) into a comparable value.
    - Also: comparison, deltas, stable JSON, a fingerprint.
  - `evaluate.ts`:
    - `requiredEvidence`: the minimal fetch plan.
    - `observe`: what gets signed.
    - Condition evaluation, plus drift and tolerance logic.
    - `dependencyOrder`: topological order with cycle detection.
    - `evaluateAll`, `snapshotFor`, and `whatIf` (read-only, with propagation paths).
- `src/jira.ts`: the Jira gateway.
  - Evidence fetch by issue (a missing issue does not fail the batch).
  - Exact JQL counts by paging `/rest/api/3/search/jql`, capped at 1,000.
  - Permission checks (`mypermissions`), visibility checks for redaction.
  - Field catalogue, write-back, sample-data helpers.
- `src/store.ts`: Forge SQL repository with idempotent migrations and **compare-and-set** state updates.
- `src/service.ts`: orchestration, permission-aware views, mutations, simulation.
- `src/seed.ts`: the sample program.
- `src/index.ts`: resolvers, triggers, consumers, Rovo/MCP actions.
- `static/ui/`: the React Custom UI. Hand-written CSS uses Atlassian Design tokens with fallbacks, so the bundle is light: about 78 kB gzip of JS.
- `static/ui/preview/`: a **local-only** preview harness that runs the real engine behind a mocked bridge. It is used for UI inspection and is not deployed.

## Data model (Forge SQL)
| Table | Key columns |
|---|---|
| `w_decisions` | id, project_key, issue_key (unique), title, state, headline, evaluated_at, sample |
| `w_assumptions` | id, decision_id, position, spec (JSON) |
| `w_approvals` | id, decision_id, approver_id, approved_at, snapshot (JSON), fingerprint, note, revoked_at |
| `w_watch` | **reverse index**: (issue_key, assumption_id) → decision_id, project_key |
| `w_events` | audit trail: from_state → to_state, cause, detail |
| `w_meta` | key/value |

## Core algorithm
1. **Event arrives.** Ignore it if it is self-generated or only touches WARRANT's own labels. Look up the reverse index for the issue, add projects that have JQL conditions, and enqueue the work.
2. **Evaluate a project.**
   - Load the model.
   - Fetch only the evidence that `requiredEvidence` asks for.
   - Run `evaluateAll`, which walks decisions in dependency order so upstream states are known before their dependents.
3. **Each condition.**
   - Observe its value.
   - Check hard conditions (LIMIT, QUERY, DATES).
   - Compare with the snapshot in the latest active sign-off.
     - A PIN within tolerance is DRIFTED. Beyond tolerance it FAILS.
     - Any other change while the condition still holds is DRIFTED, and the slack is shown.
   - Missing or unreadable evidence never passes: it FAILS once signed off, and is UNKNOWN before that.
4. **Decision state.**
   - STALE if signed off and any own condition fails.
   - Otherwise BLOCKED if an upstream decision is not acceptable for that dependency (strict or tolerant).
   - Otherwise PENDING if nobody has signed off.
   - Otherwise DRIFTED if own evidence moved.
   - Otherwise WARRANTED.
   - Cycles are reported as STALE.
5. **Persist.**
   - Compare-and-set on state, so concurrent evaluators never post duplicate comments.
   - Record an audit event, then write labels and a comment back to Jira.
6. **What-if.** Run the same evaluation over facts with overrides applied, then diff the before and after states. Paths are rebuilt from the directly affected decisions through the decisions whose state changed. No writes.

## Security and permissions
- **Evidence reads run `asApp`.** This gives one consistent truth for every viewer and lets triggers work, since they have no user.
- **Every UI and agent entry point checks the caller's Jira permissions:**
  - BROWSE_PROJECTS to view.
  - EDIT_ISSUES on the decision issue to create, change, sign or withdraw.
- **Evidence from issues the caller cannot browse is redacted** before it leaves the backend: the label "Restricted" replaces the value.
- **What is not redacted:** a JQL count is an aggregate, so the count is shown as is. This is a known limitation.
- **The sign-off fingerprint** is a 53-bit hash of the canonical snapshot, the time and the signer. It is used for display and tamper evidence, not as a cryptographic signature.
- **No egress, no external services, no LLM calls.** No secrets are stored.

## Limits and known constraints
- **JQL counts** are exact up to 1,000.
- **Event latency** is platform-defined (up to about 3 minutes). Viewing a panel re-evaluates immediately, and there is also a "Re-check now" button.
- **Dependencies** must be within one project. This keeps evaluation per project.
- **Custom fields** work if they have a comparable schema type. The sample program uses only standard fields so it runs on any site.
