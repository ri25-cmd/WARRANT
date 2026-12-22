# 04: Market and competitors

Retrieved 21 Dec 2026.

Install counts come from the Atlassian Marketplace search index, retrieved through Firecrawl's Alexandria marketplace provider. Feature claims come from listing and documentation text only. None of these apps was installed.

Tags:
- **V**: verified on the listing or documentation page.
- **I**: inferred.

## Problem evidence
| Claim | Source | Tag |
|---|---|---|
| Cost to fix an error rises by project phase: requirements 1×, design 3–8×, build 7–16×, integration and test 21–78×, operations 29× to >1,500× | NASA, Stecklein et al. 2004: https://ntrs.nasa.gov/citations/20100036670 | V |
| Engineering change orders (ECOs) take ⅓–½ of engineering capacity. Lead time comes mostly from congestion and batching, not the work itself. | Loch & Terwiesch: https://faculty.wharton.upenn.edu/wp-content/uploads/2012/04/P18.pdf | V (abstract) |
| ECOs cost 13.25% of contract value in development and 5.5% in production (2,434 DoD contracts) | AFIT, Miller 2022: https://scholar.afit.edu/etd/5416/ | V |
| A supply disruption lasting a month or more happens about every 3.7 years. Over a decade, disruptions cost about 45% of one year's profit. | McKinsey via WEF: https://www.weforum.org/stories/trade-and-investment/supply-chain-disruption-digital-winners-losers | V (secondary) |
| Cost of stale decisions or assumptions | **No rigorous study found.** Do not cite a number. | — |

## Approval-drift apps on the Marketplace: crowded since Aug–Dec 2026
| App | Installs | Snapshot | Auto-invalidate | Diff | Propagation | What-if | AI/MCP |
|---|---|---|---|---|---|---|---|
| Approval Drift for JSM (ProfitSignal), https://marketplace.atlassian.com/apps/3309130465 | 0 | rebuilt from history | no (manual check) | yes, up to 12 fields | no | no | no |
| Approval Seal (Confluence, Bobook), https://marketplace.atlassian.com/apps/1423261668 | ? | page version | yes | version number only | no | no | no |
| Signet (Datum), https://marketplace.atlassian.com/apps/99417470 | 0 | no | no | no | no | no | Rovo (approve from chat) |
| Release Commitment Drift Auditor (QuantMatrix), https://marketplace.atlassian.com/apps/315347931 | ? | release scope | read-only | yes | no | no | explicitly no AI |
| **LedgerSeal (Asymm)**, https://marketplace.atlassian.com/apps/1226135152 | 5 | SHA-256 seal of fields, comments and attachments | yes, plus a validator gate | yes | no | no | no |
| **Approval Evidence for JSM (App-Sync)**, https://marketplace.atlassian.com/apps/3236894515 | 1 | yes, plus a 5-minute sweep | yes | yes | no | no | no |
| Change Decision Evidence for JSM (Bounded Signal), https://marketplace.atlassian.com/apps/3043476428 | 0 | rebuilt | no | yes | no | no | no |
| **DecisionChain (Meridaxa)**, https://marketplace.atlassian.com/apps/291389670 | 1 | version-bound evidence, immutable digest | yes | limited (stores hashes) | **yes, declared dependencies** | no | explicitly no AI |
| easeRequirements Suspect Links, https://easesolutions.atlassian.net/wiki/spaces/R4JC/pages/2234220545 | 1,802 | n/a | yes, flags suspect links | partial | one hop along links | no | no |
| Comala Document Management (Appfire) | 5,885 | page | approval resets on edit (V) | Confluence version compare | no | no | no |
| Auto Unapprove for Bitbucket DC (Atlassian) | 1,939 | PR | yes | no | no | no | no |
| Jira Automation (native) | — | possible by hand (hidden fields or entity properties) | possible, one rule per field; JQL counts only on a schedule | no UI | one hop per branch rule | no | no |

Other apps seen:
- Approval Path (246, Rovo approvals)
- STAGIL Approvals (288)
- Record Lock (prevents edits rather than detecting drift)
- Reapprove and Signoff for Confluence (0–1)
- Ketryx, enterprise medtech with "AI change impact"
- PLM tools (Teamcenter Copilot, Windchill, Arena), which work on artifact versions rather than Jira-state predicates

## Verdict: what is not unique, and what is defensible
**Not unique.** None of these alone sets WARRANT apart:
- snapshot at sign-off
- marking an approval stale when a field changes
- a before/after diff on one item
- one-hop suspect propagation

**Defensible.** No competitor claims these:
1. **Conditions over aggregate, cross-issue Jira state.**
   - JQL counts, such as open nonconformances on J3 = 0.
   - Cross-issue date ordering, such as supplier ETA plus 14 days ≤ qualification start.
   - Thresholds with tolerances.

   Every competitor watches the approved item's *own* content.
2. **A read-only what-if simulation** across all decisions: "if SUP-12 slips 3 weeks, what breaks?"
3. **Multi-hop selective propagation:** a dependent decision can tolerate upstream drift but not upstream staleness.
4. **AI-native access:** a Rovo agent and MCP tools explain and simulate, over a deterministic engine.
5. **The combination in one Forge app**, gated inside the Jira workflow.

**Reframe.** Not "approvals that go stale" but **"conditional sign-off: approvals that hold only while the program conditions they were granted on remain true."**
- Lead with an aggregate or cross-issue breach, then the cascade, then the what-if.
- Treat the single-field diff as table stakes.
- **Name the competitors in the Devpost write-up** to pre-empt "this already exists".

## Re-scan, 22 Dec 2026 (Marketplace index via Firecrawl/Alexandria)
New or newly found apps. **These close the gap on two of WARRANT's newer features.**

| App | Active installs | What it claims (listing text) | Overlap with WARRANT |
|---|---|---|---|
| **Signoff: Provable Approval Workflow for Jira** (avakode), https://marketplace.atlassian.com/apps/2691457282 | 0 | Workflow-validator gate. Each signature carries a fingerprint of the fields it covered; editing one makes the approval stale and closes the transition again. | **Gate, own-field snapshot, staleness, re-approval** |
| **Approval Gate for Jira** (Ballon Apps), https://marketplace.atlassian.com/apps/21996072 | 0 | Sign-off step plus a validator that hard-blocks chosen transitions; "approvals expire when the scope changes". | **Gate, scope-change expiry** |
| Stepwise Approvals: Workflow Approval & Sign-off for Jira, https://marketplace.atlassian.com/apps/974389938 | 1 | Named reviewers, quorum, a workflow gate, re-review | Gate, required approvers |
| Approval Flow: Required Sign-Offs for Jira, https://marketplace.atlassian.com/apps/1065963381 | 3 | Multi-approver sign-offs that block the transition; separation of duties | Gate, required approvers |
| Group Sign-Off (202), STAGIL Approvals (289), Approval Path (246, Rovo agent), Approvals Advanced Issue Acceptance (149) | — | Established approval-workflow apps | Approval workflow, not validity |
| LinkMap: Dependency Graph, Blockers & Schedule Conflicts, https://marketplace.atlassian.com/apps/1216384 | 139 | Dependency chain and **date conflicts** across links | Cross-issue date conflicts, but no sign-offs |
| Simple Decision Log (5), Decisions Helper (255), Teamcision (32) | — | Decision registers | Static records |

**What this changes:**
- **Commodity now (do not pitch as novel):**
  - workflow gate on approval;
  - fingerprint of the approved item's own fields;
  - stale on edit;
  - re-approval required;
  - required approvers.
- **Still unclaimed by any listing:**
  1. Conditions over **other** issues and aggregate state: JQL counts, cross-issue date order with buffer, tolerances.
  2. **Decision-to-decision dependencies** with strict versus tolerant propagation.
  3. A **read-only what-if** across all sign-offs.
  4. An **agent pre-check over MCP** (`warrant-check-before-act`) plus a skill.md.
  5. A **domain-specific** program model (ECO, qualification, NCR, CDR).
- **Market signal:** the approval-integrity apps launched since July 2026 have 0–3 active installs each. Demand for "approval goes stale on edit" alone is unproven. Lead with the program-level, cross-issue problem instead.
