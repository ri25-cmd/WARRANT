# WARRANT: product specification

> **Conditional sign-off for engineering programs.**
> An approval is a bet that certain program facts will stay true. WARRANT records those facts at sign-off and re-checks them against live Jira data whenever Jira changes. It invalidates only the decisions that are actually affected, and it lets you simulate a change before you make it.

**Category:** Apps for Specialized Industries (hardware, space and robotics engineering programs).
**Bonus prize:** Best app with Atlassian MCP (`rovo:mcp`). The app also uses `rovo:agent` and actions.

## 1. Who it is for
- **Primary persona.** A chief engineer or engineering program manager at a hardware, space or robotics company of 50–2,000 engineers. Program execution (ECOs, supplier commitments, test campaigns, nonconformances, milestones) is tracked in Jira. PLM is kept separately.
- **Secondary personas:**
  - Quality and mission-assurance leads who own nonconformances and readiness.
  - Release managers in software teams: the engine is domain-agnostic.

## 2. The problem
- **Decisions are signed against facts that keep moving.** Examples of such decisions are "adopt Rev C", "proceed to qualification" and "release the flight purchase order". The facts behind them include supplier dates, open nonconformances, test-rig readiness and milestone dates.
- **Nobody re-checks a sign-off after it is given.** When a fact changes, the error shows up later, at integration or test. NASA's cost-escalation study puts the cost of fixing an error found at integration and test at 21–78× the cost in the requirements phase (https://ntrs.nasa.gov/citations/20100036670).
- **Change orders are expensive in their own right.** Loch & Terwiesch report that engineering change orders consume ⅓–½ of engineering capacity, and that their lead time is dominated by congestion and lost visibility.

## 3. What exists today, and the gap (detail in `research/04-market-and-competitors.md`)
- **Approval-integrity apps that watch the approved item's own content:**
  - LedgerSeal, Approval Evidence for JSM, Approval Drift, Comala and Approval Seal.
  - DecisionChain adds declared dependencies.
  - Suspect-link tools (easeRequirements, Jama) flag linked items one hop away.
- **What none of them claim (WARRANT's gap):**
  1. Conditions over **aggregate and cross-issue** Jira state:
     - JQL counts.
     - Cross-issue date ordering with a buffer.
     - Thresholds and pins with tolerances, on any field.
  2. **Selective multi-hop invalidation.** Each dependent chooses whether it tolerates upstream drift.
  3. **Read-only what-if simulation** over the same engine.
  4. **AI-native access:** Rovo agent and MCP tools that explain and simulate on top of a deterministic engine.

## 4. Concepts
| Concept | Definition |
|---|---|
| Decision | A Jira issue carrying a warrant (ECO, go/no-go, waiver, purchase release) |
| Condition | A machine-checkable assumption. Five kinds: **PIN**, **LIMIT** (threshold), **QUERY** (JQL count), **DATES** (date order), **DEPENDS** (another decision) |
| Sign-off | Approver, time, and an **evidence snapshot** of every condition's observed value, with a fingerprint. Re-signing supersedes your previous sign-off. Editing conditions resets all sign-offs, so conditions cannot be loosened quietly. |
| States | **WARRANTED**: signed off, all conditions hold, evidence unchanged. **DRIFTED**: evidence moved but within tolerance, or a condition still holds with less slack. **STALE**: a condition broke or a pin moved beyond tolerance; the sign-off is invalid. **BLOCKED**: the decision's own conditions hold, but an upstream decision is not acceptable. **PENDING**: not signed off. |
| Selective invalidation | A DEPENDS condition either *accepts upstream drift* (blocks only when upstream is STALE or BLOCKED) or is *strict* (blocks on any drift) |

## 5. Surfaces (all implemented)
1. **Jira issue panel "WARRANT":**
   - On a **decision**: the verdict, the conditions with *at sign-off → now* values, sign-offs (struck through when superseded), the condition builder, sign-off/re-sign/withdraw, and decisions that rely on this one.
   - On an **evidence issue** (for example a supplier commitment): "Evidence for N sign-offs", each relying condition's live status, and an inline what-if ("if this date moves N days").
   - On any other issue: "Create warrant".
2. **Jira project page "WARRANT · Decision ledger":**
   - State KPIs.
   - A dependency and evidence map: layered graph of evidence issues, queries and decisions, with an animated cascade during simulation.
   - The what-if simulator: shift any date that is used as evidence, or override any query count.
   - The decision table, a detail pane, an audit trail, and a states legend.
   - Load / remove sample program.
3. **Native write-back:**
   - The labels `warrant-stale` and `warrant-blocked` on decision issues, which are JQL-searchable and show on boards.
   - An explanatory comment when a decision goes STALE or BLOCKED, or recovers.
4. **Rovo agent "Warrant Officer"** with four GET actions:
   - list decisions
   - explain a decision
   - decisions relying on an issue
   - what-if
5. **`rovo:mcp` server "WARRANT"** exposing the same four tools to Rovo Studio agents and to external MCP clients such as Claude Code or Codex.

## 6. Non-goals
- Owning the BOM or replacing PLM.
- Cost modelling.
- Forge LLM: the app has no LLM cost.
- External services.
