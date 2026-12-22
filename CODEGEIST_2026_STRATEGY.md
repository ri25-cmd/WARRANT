# Codegeist 2026: strategy, idea ranking and build plan

*Prepared 21 Dec 2026 (IST). Deadline: **22 Dec 2026, 12:00 PM PT = 23 Dec 2026, 01:30 AM IST**. That leaves about 34 hours from this afternoon, so plan for 24 hours of build time and 8 or more hours of buffer, video and submission work.*

The evidence tags used throughout:
- **[V]**: verified on a primary page during this research.
- **[V-c]**: comes from an Atlassian developer-community post, not official docs.
- **[A]**: my assumption or judgement.
- **[P]**: proposed functionality, not something that exists today.

---

## 0. Summary

**Build WARRANT: a decision and approval validity engine for Jira and Confluence.** Wedge it into hardware engineering change (space and robotics) and submit it to **Apps for Specialized Industries**. Target the **Best app with Atlassian MCP** bonus. Include a Rovo agent as well, which gives a second eligible bonus that sponsors can reassign you to.

In one sentence: *every engineering decision and sign-off in Jira records the live facts it depended on. When a supplier date slips, a test fails or a nonconformance reopens, WARRANT marks the decision and its approval stale, shows exactly what changed since sign-off, and traces the effect through every dependent decision and milestone.*

How it relates to CUTLINE:
- WARRANT is CUTLINE's single most novel element, **approval validity**, generalised and turned into a real engine.
- The research found **no Marketplace app that does this**.
- The rest of CUTLINE (cost modelling, manufacturing-constraint simulation) is cut. Those parts would need invented data and would look like "a single hardcoded demo path". That is the exact failure the new Technological Implementation criterion is written to punish.

---

## 1. What the rules actually reward (research pass 1)

### Verified facts
Sources: https://codegeist2026.devpost.com/, /rules, /updates.

**Theme.** "Build with context. Ship with confidence." The brief asks for a Forge app that uses Teamwork Graph-style context to help teams with "surfacing the right knowledge at the right moment, connecting work across silos, or turning organizational data into **a decision that actually moves work forward**." Update #47688 adds six context types: knowledge, work, people, communication, code and assets. [V]

**Hard requirements** [V]:
- The app must run on Forge and integrate at least one of: Jira, Confluence, JSM, Bitbucket, Teamwork Graph or Rovo.
- It must install in a judge's site via an install link.
- It must "function as depicted in the video".
- The video must be under 5 minutes, public, on **YouTube only**.
- Include the App ID from the Developer Console.
- Name your category and your bonus prize.

**Egress.** "Runs on Atlassian" is **no longer a bonus prize**, and the 2026 rules do not ban egress. [V] Keep the app Forge-native anyway: it makes installation zero-config, and judges notice.

**Judging.** Stage 1 is pass/fail on theme and API fit. Stage 2 weights five criteria at 20% each. Ties are broken in criterion order, so **Technological Implementation goes first**. [V] The criteria, in the rules' own wording:
- **Tech:** "genuine, working, non-trivial … not just a shallow wrapper or a single hardcoded demo path".
- **Design:** "complete, coherent product experience — not just a technical proof of concept".
- **Impact:** "credible, specific case … real problem for a real audience".
- **Innovation:** "differ from existing concepts".
- **Presentation:** "working end-to-end … problem, who it's for, why it matters".

**Prizes.** First place is $15k per category, in three categories. There are four bonus prizes of $1,500 each, with up to 6 winners per bonus:
- Rovo agents (rovo:agent, agentConnector, or actions/skills)
- rovo:mcp
- Teamwork Graph connector or API
- Marketplace-published

**A submission can win at most one grand prize plus one bonus.** [V]

**Competition size.** 12,302 registered, against 3,495 in 2025 and 3,704 in 2024. [V] Registrations are not submissions; historically only a small share submit. [A]

**Dev environment.** Use `forge site provision` to get the free Rovo-enabled demo site, then `forge install --demo-site`. Rovo may be missing on ordinary trials and on the free dev site. [V] A community answer says judges' sites have Rovo and Forge LLM. [V-c]

### What past first-place winners had in common
Sources: winners pages for 2023, 2024 and 2025, linked in the appendix.

| Trait | Evidence |
|---|---|
| Built on native Atlassian objects, not a parallel system | Frank (employees as Jira work items), FleetOps (vehicles in Assets), Capable Images (Confluence custom content), Gomood (custom fields) |
| A specific user and a specific pain | Frank interviewed HR staff. FleetOps targeted fleet incident teams. Runbook Rabbit targeted JSM agents. |
| AI inside a workflow with a human in the loop, never a bare chatbot | Runbook Rabbit highlights source sentences. Tably output is editable. |
| Trust, security and governance made visible | Secure Notes (2025 Software winner), Compliant Workflows, Immutable Ledger |
| Looks like a Marketplace product: docs, onboarding, sample-data generator | Frank auto-creates its project and space and seeds data. FleetOps hosts an install guide on Confluence. |
| One deterministic engine plus an AI explanation layer | Compass Whiteboard won with no AI at all, using real graph analysis |
| Usually also won a bonus | Most 2024 and 2025 first-place winners also took Rovo or Runs on Atlassian |

**The uncomfortable part:** many winners came from **established Marketplace vendors** (Deiser won in both 2023 and 2025, plus Capable and Apwide). A solo developer with one day cannot match their surface area. A solo developer *can* win with a **sharper idea and a more memorable single moment**, as Runbook Rabbit (solo, 2024) and Tably (solo, 2023) did.

---

## 2. Platform reality (research pass 4: what you can rely on in 24 hours)

| Capability | Status | Use it? |
|---|---|---|
| `rovo:agent` and `action` | No preview label, effectively GA [V]. Community reports: Rovo gives up after about 20 s, and non-GET actions are flaky [V-c]. | **Yes.** Use GET actions only and return in under 5 s. |
| `rovo:mcp` | **Preview** [V]. Exposes your actions as MCP tools to Rovo Studio agents and external clients at `mcp.atlassian.com/forge/<appId>`. An admin must enable external access per install. | **Yes.** This is the primary bonus target. You are the admin on the demo site. |
| Teamwork Graph API | **Preview** [V]. Runs as the user only, uses curated queries, and returns empty results with no error if a scope is missing [V-c]. | **Optional, stretch.** Use it for people and goal context on affected work. |
| `graph:connector` | GA [V]. Too heavy to build in 24 hours. | No |
| Forge LLM | GA, Claude models only, **no free allowance**, $1 per hour per-app quota [V]. | **Avoid.** Rovo provides the language layer for free. |
| Forge SQL | Treated as GA. Development environment limit is 128 MiB [V]. | **Yes**, as the core store |
| Forge Realtime | Appears GA [V/U] | **Yes**, with a polling fallback |
| Jira product events (`avi:jira:updated:issue` etc.) | Long-standing Forge trigger [A: verify scopes at https://developer.atlassian.com/platform/forge/events-reference/jira/] | **Yes**: this is the engine's heartbeat |
| `jira:fullPage` | **Removed 21 Dec 2026** [V] | **No.** Use `jira:projectPage` and `jira:issuePanel` |
| `jira:dashboardGadget` | Deprecated May 2027 [V] | No |
| Forge CLI 16.2.0 | Needs Node 22.x or 24.x. Tunnel crashes when Custom UI sets `tunnel.port` [V] | Use `npx @forge/cli@16.1.0 tunnel` |
| Distribution | Deploy to production, open Developer Console → Distribution, choose **Sharing**, copy the install link. Do **not** add `licensing` to the manifest, because licensed apps cannot be shared by link. [V] | Required |

---

## 3. The problem evidence behind the shortlist (research pass 2)

| Claim | Source | Tag |
|---|---|---|
| Error-fix cost escalates through the lifecycle: requirements 1×, design 3–8×, build 7–16×, integration and test 21–78×, operations 29× to over 1,500× | NASA, Stecklein et al. 2004, https://ntrs.nasa.gov/citations/20100036670 | [V] |
| Engineering changes take ⅓ to ½ of engineering capacity and 20–50% of tooling cost. ECO lead time is mostly congestion and batching, not the work itself. | Loch & Terwiesch, https://faculty.wharton.upenn.edu/wp-content/uploads/2012/04/P18.pdf | [V, abstract] |
| ECO reserves should be about 13.25% of contract value in development and 5.5% in production (2,434 DoD contracts) | AFIT thesis, 2022, https://scholar.afit.edu/etd/5416/ | [V] |
| Supply disruptions of a month or longer occur about every 3.7 years and cost about 45% of one year's profit per decade | McKinsey via WEF, https://www.weforum.org/stories/trade-and-investment/supply-chain-disruption-digital-winners-losers | [V, secondary] |
| NASA major projects show cumulative overruns and launch delays of about 12 months | GAO coverage, https://www.govtech.com/products/nasa-projects-exceed-estimates-by-almost-3b-this-year | [V direction; check the exact year before citing] |
| A rigorous study of the cost of stale decisions or assumptions | **None found** | Do not invent a number. Use NASA escalation as the proxy. |

---

## 4. The 10 ideas

Scores are my comparative judgement against the official rubric: five criteria, 20 points each. They are not win probabilities.

### 1. WARRANT: decision and approval validity engine ⭐ recommended
- **One sentence:** every decision and sign-off records the live Jira facts it depended on. When those facts change, the approval goes stale automatically, with a diff and the downstream impact.
- **Category and customer:** Specialized Industries. The customer is the **engineering program manager or chief engineer at a space, robotics or hardware company with 50–2,000 engineers** that runs program execution in Jira and Confluence, with PLM kept separate.
- **Problem:** decisions such as "ship Rev C", "accept the supplier deviation" or "proceed to qualification" are signed off against facts that then change. Nobody re-checks them, so the error surfaces at integration or test, where NASA puts the fix cost at 21–78× the requirements-phase cost. Loch & Terwiesch show that ECO delay comes from congestion and lost visibility, not from the work itself.
- **Why existing tools fall short:**
  - The Jira ADR and decision-log apps (Decisions Helper 255 installs, DecisionChain 1, about 6 others with 0–32) record decisions statically.
  - Confluence page-staleness apps (Pulse, Evergreen) are **date-based, not assumption-based**.
  - PLM tools (Teamcenter Copilot, Windchill, Arena, Propel) evaluate a change *before* approval, inside PLM. None watches an approval *after* sign-off against schedule and supplier reality in Jira.
  - Jira Automation can alert on a field change. It cannot snapshot evidence at sign-off, diff it, propagate through a decision graph, or answer what-if questions.
- **Atlassian integration:**
  - Jira issue panel for the decision and its evidence.
  - Jira project page for the ledger and blast-radius graph.
  - Jira product events.
  - Jira comments and issue properties.
  - Confluence macro: a live "warrant badge" on design-review pages.
  - Rovo agent and actions.
  - `rovo:mcp`.
  - Optional Teamwork Graph for owners and goals.
- **Core innovation:**
  - A deterministic **predicate engine with an evidence snapshot at approval time**: approval validity = hash(evidence at sign-off) == hash(evidence now).
  - A **reverse index** from issue to warrants, so re-evaluation is event-driven.
  - **Graph propagation** across dependent decisions.
  - **What-if evaluation**: the same predicates evaluated over overridden values. This is CUTLINE's simulation, done honestly.
- **Three moments that impress judges:**
  1. Changing a supplier date in Jira turns a signed-off decision red **live**, with the reason "you approved when ETA was 3 Feb; it is now 17 Mar".
  2. The blast-radius graph lights up three dependent decisions and one milestone.
  3. Claude Desktop or Rovo answers "what breaks if SUP-12 slips two weeks?" using the app's own MCP tools, **without writing anything**.
- **First 60 seconds:**
  - Cold open on the line "This approval is lying to you."
  - Show a Jira ECO with a green "Warranted · 4/4 assumptions hold · approved by 2" badge.
  - Cut to the supplier issue and change the committed date. Two seconds later the ECO badge turns **red: STALE**, showing a struck-through approval and a diff.
  - Cut to the graph: the qualification decision and the "CDR" milestone turn amber.
  - Closing line: "WARRANT. Approvals that know when they've expired."
- **Feasibility, solo in 24 hours:** **Good.** The core engine is about 600–900 lines of TypeScript. The risk sits in polish, not in unknown APIs.
- **Bonus:** MCP (primary), with the Rovo agent as secondary.
- **Commercial potential:**
  - Per-user Marketplace pricing.
  - The design is horizontal: the same engine fits software architecture decision records, finance sign-offs and legal approvals.
  - Upsell: an audit trail for AS9100 and ISO 9001 records. [A]
- **Risks and why it might lose:**
  - (a) A judge reads it as "just Jira Automation". *Mitigation:* say so in the video and show the diff, the propagation and the what-if.
  - (b) Authoring assumptions takes effort. *Mitigation:* a point-and-click predicate builder, plus a Rovo-drafted assumptions stretch goal.
  - (c) The impact case for generic decisions is soft. *Mitigation:* the engineering-change wedge plus NASA data.
  - (d) The space and robotics framing could feel artificial if the sample data looks fake. *Mitigation:* make the sample program realistic.
- **Scores:**

  | Tech | Design | Impact | Innovation | Presentation | **Total** |
  |---|---|---|---|---|---|
  | 18 | 16 | 17 | 18 | 18 | **87** |

  - Tech: event-driven engine, SQL, propagation, MCP. It is not one demo path, because any project and any field works.
  - Design depends on execution.
  - Innovation: no competitor found that does post-sign-off validity.

### 2. GO/NO-GO: evidence-computed readiness reviews (FRR, TRR, CDR) for space and robotics
- **One sentence:** a review board in Jira where readiness is computed from evidence (open nonconformances, unverified requirements, unexpired waivers, failed tests), not ticked by hand.
- **Category and customer:** Specialized Industries. The customer is mission assurance or the systems engineering lead at a new-space or robotics company.
- **Problem:** NASA NPR 7123.1 and ECSS-M-ST-10 mandate formal reviews. In practice these are Confluence slides and spreadsheets. NASA escalation data and GAO launch delays support the impact case.
- **Why existing tools fall short:** no Jira app is specific to FRR or TRR. The checklist apps (HeroCoders, 29k installs) are manual. Epsilon3 and First Resonance are separate platforms.
- **Integration:** Jira project page, JQL-driven criteria, a Confluence review-package macro, and a Rovo "review secretary".
- **Innovation:** rule-based readiness scoring with evidence links and a frozen review baseline. Moderately novel: this is "a dashboard plus rules".
- **Three moments:** a countdown-style GO/NO-GO board; a criterion flips to NO-GO live; Rovo writes the review minutes with evidence links.
- **First 60 seconds:** a launch-control aesthetic in which a nonconformance reopens and the board flips.
- **Feasibility:** good.
- **Bonus:** Rovo.
- **Commercial potential:** a niche buyer pool (new-space and robotics) and few Jira-native buyers.
- **Risks:** judges see "a JQL dashboard"; buyers are few; the visual polish carries too much of the weight. *Note:* this can be a **feature of WARRANT**, where a milestone is GO only if every warrant on it holds.
- **Scores:**

  | Tech | Design | Impact | Innovation | Presentation | **Total** |
  |---|---|---|---|---|---|
  | 15 | 17 | 15 | 14 | 18 | **79** |

### 3. CUTLINE: the original candidate, a Jira-native engineering change decision simulator
- **One sentence:** simulate an ECO's impact across supplier commitments, manufacturing constraints, cost, milestones and approval validity before deciding.
- **Category and customer:** Specialized Industries. The customer is the manufacturing or hardware program office.
- **Problem:** strong (NASA, Loch & Terwiesch, AFIT).
- **Competitors:** thin on the Marketplace (PROSTEP Arena integration 14 installs, TECHNIA 7, ChangeBlast 1). **Strong and moving in enterprise:** Siemens Teamcenter Copilot markets "what should I know before approving this change" (https://blogs.sw.siemens.com/teamcenter/ai-in-plm-teamcenter/). Duro syncs ECOs to Jira.
- **Integration:** Jira and Assets.
- **Innovation:** the multi-dimension simulation is mostly **arithmetic over data that does not live in Jira**: unit costs, line capacity, BOM. You would have to invent the data model and the numbers.
- **Three moments:** a cost waterfall, a milestone shift, an approval-validity flag.
- **Feasibility:** **poor in 24 hours.** It has five subsystems, and each is shallow.
- **Bonus:** Rovo.
- **Commercial potential:** real, but it collides with PLM vendors, who own the change object.
- **Why it loses:**
  - A judge testing it with their own data finds nothing to simulate. That is exactly the "single hardcoded demo path" the rubric names.
  - Being broad and shallow lowers Tech and Design together.
  - Its best idea, approval validity, is better served on its own as idea 1.
- **Scores:**

  | Tech | Design | Impact | Innovation | Presentation | **Total** |
  |---|---|---|---|---|---|
  | 13 | 14 | 18 | 16 | 16 | **77** |

### 4. PROOF-OF-PROBABLE: ASU 2025-06 software capitalisation evidence log
- **One sentence:** under FASB ASU 2025-06's "probable-to-complete" model, keep a per-epic, Jira-sourced evidence trail for the capitalisation judgement.
- **Category and customer:** Business Teams. The customer is the controller or technical accounting lead at a SaaS company.
- **Problem:** the new standard replaces the stage model with a judgement that needs evidence. [V, secondary: https://www.ggi.com/news/accounting/us-gaap-new-guidance-for-internal-use-software]
- **Competitors:** CapRadar (1 install), Budgeting by Zen (7), Tempo Financial Manager (2,872), and the DevFinOps platforms Jellyfish, LinearB and Swarmia.
- **Innovation:** a timely regulatory hook.
- **Feasibility:** medium. The risk is accounting accuracy, and you would need to verify the standard's text.
- **Bonus:** Rovo.
- **Commercial potential:** good, because CFO budgets are large.
- **Risks:** judges are engineers, the demo is not visual, and errors on the accounting would be fatal.
- **Scores:**

  | Tech | Design | Impact | Innovation | Presentation | **Total** |
  |---|---|---|---|---|---|
  | 14 | 13 | 16 | 16 | 12 | **71** |

### 5. SLIPSTREAM: supplier commitment slip propagation
- **One sentence:** model supplier commitments as Jira work and propagate a slip through dependencies to milestones.
- **Category:** Specialized Industries.
- **Problem:** McKinsey's disruption cost (above).
- **Competitors:** Arribatt Vendor (29 installs), generic risk registers, plus Jira's own dependency and timeline features and Advanced Roadmaps (now Plans), which already shift dates.
- **Innovation:** low. Plans plus dependencies already do most of this.
- **Feasibility:** good.
- **Risks:** "Jira Plans already does this". It is better as an input to WARRANT.
- **Scores:**

  | Tech | Design | Impact | Innovation | Presentation | **Total** |
  |---|---|---|---|---|---|
  | 14 | 15 | 15 | 11 | 15 | **70** |

### 6. PROMISEKEEPER: customer commitment ledger
- **One sentence:** promises made to customers in JSM and Confluence (dates, features) are linked to delivery work and flagged when the roadmap breaks them.
- **Category:** Business Teams (customer success and sales).
- **Competitors:** Jira Product Discovery insights, Productboard, Aha!, Salesforce. The space is crowded with adjacent tools.
- **Innovation:** medium. It is really WARRANT applied to customer promises.
- **Feasibility:** good.
- **Risks:** generic, and the value overlaps with JPD.
- **Scores:**

  | Tech | Design | Impact | Innovation | Presentation | **Total** |
  |---|---|---|---|---|---|
  | 14 | 15 | 14 | 12 | 15 | **70** |

### 7. RE-VERIFY: suspect-link re-verification for safety-critical requirements (DO-178C, ECSS, IEC 62304)
- **Category:** Specialized Industries.
- **Competitors:** **saturated**. Xray (24,682 installs), easeRequirements/R4J (1,802), Deviniti (1,929), Ketryx (281), 4Spec, plus Jama and Polarion. Suspect-link flagging is a standard feature.
- **Innovation:** low.
- **Feasibility:** good.
- **Why it loses:** it would be judged "Innovation: differ from existing" and fail.
- **Scores:**

  | Tech | Design | Impact | Innovation | Presentation | **Total** |
  |---|---|---|---|---|---|
  | 15 | 14 | 16 | 7 | 13 | **65** |

### 8. CLAUSESHIFT: impact of a standard revision
- **One sentence:** when a standard changes (for example AS9100 or ECSS), map the changed clauses to affected Confluence procedures and Jira requirements.
- **Category:** Specialized Industries.
- **Problem:** real, but episodic.
- **Competitors:** QMS vendors and consultancies.
- **Innovation:** medium.
- **Tech:** LLM-heavy, which brings **generic AI wrapper risk**, Forge LLM cost with no free tier, and copyrighted standard text (an IP problem for the demo).
- **Feasibility:** medium.
- **Scores:**

  | Tech | Design | Impact | Innovation | Presentation | **Total** |
  |---|---|---|---|---|---|
  | 12 | 13 | 15 | 13 | 13 | **66** |

### 9. HIL-AGENT: a remote hardware-in-the-loop test agent assignable in Jira
- **One sentence:** an A2A agent registered via `rovo:agentConnector` is assigned a Jira test work item, runs a simulated robot test, and posts the telemetry and verdict.
- **Category:** Specialized Industries.
- **Innovation:** high, because agentConnector is new.
- **Feasibility:** **poor.** It needs an external host, A2A 1.0, the contributor-only gotcha in non-production apps [V], and a judge install path that depends on your server.
- **Risks:** the server is down during judging (judging runs 5 Jan – 3 Feb), and the setup becomes a judge's chore.
- **Scores:**

  | Tech | Design | Impact | Innovation | Presentation | **Total** |
  |---|---|---|---|---|---|
  | 13 | 12 | 12 | 17 | 15 | **69** |

### 10. LOOPCLOSER: postmortem action follow-through
- **Category:** Software Teams.
- **Problem:** Uptime Institute reports 57% of major outages cost more than $100k.
- **Competitors:** **crowded**. JSM's native post-incident reviews, incident.io (1,013 installs), Rootly, FireHydrant, PagerDuty.
- **Innovation:** low.
- **Scores:**

  | Tech | Design | Impact | Innovation | Presentation | **Total** |
  |---|---|---|---|---|---|
  | 14 | 14 | 13 | 7 | 14 | **62** |

**Eliminated outright, not in the 10:**
- Deployment change risk: Atlassian ships Rovo Ops change-risk natively. https://support.atlassian.com/jira-service-management-cloud/docs/assess-potential-risks-to-your-changes-with-rovo-ops/
- SOC 2 evidence: more than 10 tiny Marketplace clones, plus Vanta and Drata.
- Fleet incident AI: FleetOps won with it in 2025.
- AI code review: Rovo Dev Code Reviewer.
- Generic "Rovo knows who to ask": Rovo does this natively.

---

## 5. Ranking

| Rank | Idea | Score |
|---|---|---|
| 1 | **WARRANT** | **87** |
| 2 | GO/NO-GO | 79 |
| 3 | CUTLINE (original) | 77 |
| 4 | PROOF-OF-PROBABLE | 71 |
| 5 | SLIPSTREAM | 70 |
| 6 | PROMISEKEEPER | 70 |
| 7 | HIL-AGENT | 69 |
| 8 | CLAUSESHIFT | 66 |
| 9 | RE-VERIFY | 65 |
| 10 | LOOPCLOSER | 62 |

### Head-to-head of the top three

| | WARRANT | GO/NO-GO | CUTLINE |
|---|---|---|---|
| A judge installs it and uses their own data | **Works on any project and field** | Works if they write JQL criteria | **Mostly fails**: needs costs, capacity and BOM |
| Closest competitor | None for post-sign-off validity | Manual checklist apps, Epsilon3 | Teamcenter Copilot, Duro |
| Memorable moment | A live approval goes stale with a diff | The board flips to NO-GO | A cost waterfall |
| AI story | Rovo and MCP explain and run what-ifs; the engine decides deterministically | Rovo writes minutes | Rovo explains the simulation |
| Solo, 24-hour risk | Medium-low | Low | **High** |
| Bonus fit | MCP and Rovo | Rovo | Rovo |
| Theme fit ("what's already been decided") | **Literal match** | Good | Good |

**Verdict:**
- WARRANT wins on the Tech tie-breaker, on Innovation, and on theme fit.
- GO/NO-GO is safer but less novel. **Fold it into WARRANT as the "milestone gate" view** if time allows.
- CUTLINE's breadth is a liability under this rubric.

### Adversarial pass: the best case against WARRANT
1. **"Jira Automation plus a JQL condition does this."** Only partly. Automation cannot:
   - store an evidence snapshot per approver,
   - show a before/after diff,
   - propagate across decision dependencies,
   - evaluate hypotheticals.

   **The video must show all four within 90 seconds.**
2. **"Nobody will write predicates."** This is real. Defend it with three things:
   - a 3-click builder (pick an issue, pick a field, choose "must not change" or "≤ value");
   - **"Pin current value" as the default**, so zero thinking is needed;
   - templates for ECOs (supplier ETA, open nonconformance count, test status).
3. **"Specialized Industries judges want domain depth."** Use real terminology: ECO, CDR, qualification, NCR, MRB, supplier deviation. Cite NASA. Keep it in one coherent program: a robotic arm actuator for a lunar rover.
4. **"Small surface vs vendor teams."** Win on a single moment executed perfectly, plus an onboarding and sample-data button. Vendors rarely nail the narrative.
5. **Name collision.** Search the Marketplace for "Warrant" before you commit. Alternatives: **STILLTRUE**, **HOLDFAST**. [A]

---

## 6. Final project specification: WARRANT

### 6.1 Product spec
**Objects:**
- **Decision.** Anchored to a Jira work item, for example the ECO-42 "Adopt Rev C harmonic drive for J3 actuator". It has an owner, a status (Draft → Approved → **Stale** → Re-approved / Revoked), and approvers.
- **Assumption (predicate).** A machine-checkable condition over live Jira data. Types:
  1. `FIELD_PIN`: issue X's field F still equals the value pinned at approval. This is the default.
  2. `FIELD_CMP`: issue X's field F op value, where op is ≤, ≥, = or ≠. Works on dates, numbers and status.
  3. `JQL_COUNT`: count(JQL) op N, for example `labels = NCR AND component = J3 AND statusCategory != Done` = 0.
  4. `DATE_ORDER`: issue A's date ≤ issue B's date minus a buffer of d days. Example: supplier ETA at least 14 days before the qualification test start.
  5. `DECISION_VALID`: another decision must be Warranted. This creates the dependency graph.
- **Approval.** Approver, timestamp, and an **evidence snapshot** (the evaluated values of every assumption) plus its hash.
- **Milestone gate** (stretch): a Jira issue or version is GO only if every decision linked to it is Warranted.

**States:**
- **Warranted:** all assumptions hold and the evidence matches the approval snapshot.
- **Drifted:** all assumptions hold, but evidence changed since sign-off. Shown amber: "approved under different facts".
- **Stale:** an assumption fails. Shown red.
- **Blocked:** an upstream decision is Stale.

**Surfaces:**
1. **Jira issue panel "Warrant".**
   - Status badge, the assumption list with live values, and approvals with before/now diffs.
   - Buttons: Approve, Re-approve, Add assumption.
   - "What-if" drawer.
2. **Jira project page "Decision Ledger".**
   - A table of all decisions, filterable by state.
   - A **blast-radius graph** (React Flow) of decisions, assumptions, evidence issues and milestones.
   - A timeline of state changes.
   - A "Load sample program" button.
3. **Confluence macro "Warrant badge".** A live status chip plus assumptions, embedded in design-review pages.
4. **Rovo agent "Warrant Officer".** It explains why a decision is stale, lists which decisions depend on an issue, runs what-ifs, and drafts re-approval notes.
5. **`rovo:mcp` server.** The same tools for Rovo Studio agents and external agents such as Claude Desktop or Cursor.
6. **Automatic Jira comment and label on state change** (`warrant-stale`), so it shows in boards, JQL and filters. This is the native-object principle.

### 6.2 Forge modules and APIs

| Need | Module / API | Status |
|---|---|---|
| Issue UI | `jira:issuePanel` (Custom UI) | [V] available |
| Ledger and graph | `jira:projectPage` (Custom UI) | [V] available; `jira:fullPage` is removed |
| Confluence badge | `macro` (UI Kit) | [A] long-standing; verify the manifest key |
| Re-evaluation trigger | `trigger` on `avi:jira:updated:issue`, `avi:jira:created:issue` | [A] verify at events-reference/jira |
| Periodic sweep for `JQL_COUNT` | `scheduledTrigger` (hourly), plus an "Evaluate now" button | [V] |
| Heavy fan-out | `@forge/events` async queue (up to 900 s) | [V] |
| Storage | Forge SQL (`@forge/sql`) with a migration runner | [V] |
| Live UI push | `@forge/realtime`, with 5 s polling fallback | [V/U] |
| Jira data | `api.asApp().requestJira` (search/jql, issue GET, comment POST, labels PUT) | [V] standard |
| Rovo | `rovo:agent` and `action` (GET verbs only) | [V] |
| MCP | `rovo:mcp` exposing the action keys | [V] Preview |
| Teamwork Graph (stretch) | `api.asUser().requestTeamworkGraph()`, curated query for owners and goals of affected work, per-object `read:graph:*` scopes | [V] Preview |
| Scopes | `read:jira-work`, `write:jira-work`, `read:confluence-content.summary` (macro), plus graph scopes if used | [A] |

**Not used:** Forge LLM (cost, and no free tier), Forge Remote (judging reliability), and `licensing` (it blocks share links).

### 6.3 Data model (Forge SQL)
```sql
decisions(id PK, issue_key, project_key, title, state, state_reason, owner_account_id,
          created_at, updated_at, milestone_key NULL)
assumptions(id PK, decision_id FK, kind, issue_key NULL, field NULL, op NULL,
            expected_json, jql NULL, ref_issue_key NULL, buffer_days NULL,
            upstream_decision_id NULL, label, last_value_json, last_ok, last_eval_at)
approvals(id PK, decision_id FK, approver_account_id, approved_at,
          snapshot_json, snapshot_hash, superseded_at NULL)
watch_index(issue_key, assumption_id)          -- reverse index: issue -> assumptions
evaluations(id PK, decision_id, at, from_state, to_state, cause_issue_key, diff_json)
```
- **Indexes:** `watch_index(issue_key)`, `decisions(project_key, state)`, and `assumptions(upstream_decision_id)` for propagation.

### 6.4 Core algorithm
```
onIssueEvent(issueKey, changelog):
  if event.actor == app && changelog only touches warrant-* labels: return  // loop guard
  ids = watch_index[issueKey]; if none: return
  enqueue(evaluateDecisions(distinct decisions of ids))

evaluateDecision(d):
  values = batchFetch(all issue/field refs of d)          // 1 JQL search: key in (...)
  for a in d.assumptions: a.ok, a.value = PRED[a.kind](a, values)
  hold  = all(a.ok)
  drift = latestApproval(d) && hash(canonical(values of d)) != approval.snapshot_hash
  up    = all(upstream decisions Warranted)
  state = !up ? BLOCKED : !hold ? STALE : drift ? DRIFTED : WARRANTED
  if state != d.state:
      record evaluation(diff = snapshot vs now)
      write label + comment on d.issue_key ; realtime.publish(project, d.id)
      for child in decisions where assumption.upstream_decision_id = d.id:
          evaluateDecision(child)            // BFS with visited-set; cycle -> STALE "cycle"

whatIf(overrides: [{issueKey, field, value}]):
  same as above but values = fetched ⊕ overrides, no writes, return per-decision
  {before, after, failedAssumptions, downstream[]}  // pure function = unit-testable
```
- **Canonicalisation:**
  - Dates become ISO dates.
  - Status is compared by status *id* and shown by name.
  - Users are compared by accountId.
  - The snapshot hash is SHA-256 of stably sorted JSON.
- **Why this is non-trivial:** event-driven incremental re-evaluation over a reverse index, transitive propagation with cycle handling, a pure what-if path shared with the live path, and evidence hashing per approval.

### 6.5 Zero-upfront-cost plan
- Use the Forge demo site (`forge site provision`), which is free for 90 days and includes Rovo. [V]
- The Forge free tier covers it: 1 SQL compute-hour and 100k requests per month [V]. No Forge LLM.
- Tools:
  - React, Vite, React Flow (MIT), and `@atlaskit` tokens for the Atlassian look.
  - OBS Studio and DaVinci Resolve or Clipchamp for video. YouTube hosting.
  - A GitHub public repo (optional, but it adds credibility).
- Claude Desktop free tier for the MCP demo. **Check whether external MCP needs OAuth on a paid client [A].** Otherwise demo MCP in **Rovo Studio**: create a custom agent and add WARRANT's MCP tools.

### 6.6 UI and UX direction
- **Atlassian Design System first:** `@atlaskit/tokens`, Lozenge, DynamicTable and Badge, so it feels native. **This scores on Design.**
- **One signature visual:** the approval card with a **struck-through approver avatar** and an inline diff, for example `Supplier ETA  3 Feb → 17 Mar (+42 d)` in red mono text.
- **Blast-radius graph:**
  - Dark canvas, nodes coloured by state.
  - A pulse animation on newly stale nodes, plus an edge "ripple" as propagation reaches each node (about 300 ms stagger per hop).
  - This is the money shot.
- **Empty states and onboarding:** "No decisions yet → Load sample program (creates 14 issues in this project) → Take the 60-second tour."
- **Microcopy voice:** precise and calm. Write "Approved under different facts", not "Error!".

### 6.7 Hour-by-hour roadmap
Starting **Dec 21, about 16:00 IST** (T0). Hard stop is 23 Dec, 01:30 IST. Target submission is **22 Dec, 22:00 IST**.

| T+ | Work | Exit criteria |
|---|---|---|
| 0–1 | `npm i -g @forge/cli` (Node 22+), `forge login`, `forge site provision`. Create the app (Custom UI template). Create the Jira project **KST "Kestrel Lunar Rover"**. | Hello-world panel visible on the demo site |
| 1–3 | SQL migrations; predicate library as **pure TS functions plus unit tests** (vitest) for all 5 kinds; canonicalise and hash | 20+ tests green |
| 3–5 | Resolvers: create decision, add assumption, approve, evaluate now; batch Jira fetch | Approve and evaluate works from a resolver |
| 5–7 | Product-event trigger, reverse index, async queue, propagation BFS, label and comment write-back, loop guard | Editing a supplier issue flips the ECO state with no UI open |
| 7–10 | **Issue panel UI:** badge, assumptions list, builder (Pin current value / Compare / JQL count / Date order / Depends on), approvals with diff | The full loop works in the browser |
| 10–11 | **Sleep** (do not skip; the video needs a clear head) | |
| 11–14 | **Project page:** ledger table and React Flow blast-radius graph, timeline, realtime or polling | Live red-flip visible without refresh |
| 14–15 | **Sample program seeder** (idempotent) | Fresh project → one click → full scenario |
| 15–17 | Rovo agent, 4 GET actions (`listDecisions`, `explainDecision`, `dependentsOf(issueKey)`, `whatIf(issueKey, field, value)`), `rovo:mcp` exposing them; test in Rovo chat and Rovo Studio | The agent answers "what breaks if SUP-12 slips to 2027-03-17?" correctly |
| 17–18 | Confluence macro badge (UI Kit, read-only) | The badge renders on the CDR page |
| 18–19 | Polish pass, `forge deploy -e production`, sharing link, **install on a second clean site** using the link | A clean install works by following the README only |
| 19–21 | Record and edit the video (script in 6.9); upload to YouTube as **public** | Video live |
| 21–22 | Devpost write-up, screenshots and GIFs, App ID, install guide, testing instructions; **submit** | Submitted by 22 Dec, 22:00 IST |
| 22–33 | Buffer. Fix bugs, then re-deploy to production (the link stays the same unless you regenerate it). Stretch: Teamwork Graph owner and goal context; milestone GO/NO-GO gate. | |

**Cut order if behind:**
1. Teamwork Graph
2. Confluence macro
3. Realtime (use polling)
4. Graph animation (use a static coloured graph)

**Never cut:** the live stale-flip with diff, what-if, the MCP/Rovo action, and the seeder.

### 6.8 Testing and validation
- **Unit tests** (vitest) on the pure engine:
  - every predicate kind × pass, fail and missing-issue cases;
  - date timezone edges;
  - status renames (compare by id);
  - hash stability under key reordering;
  - propagation chains of depth 3;
  - cycles;
  - what-if must never write (assert no Jira calls).
- **Integration on the demo site:**
  - 10 scripted edits, each with an expected state.
  - Measure event-to-UI latency. Target under 5 s; Forge events are async, so it can be slower [A].
- **Clean-site install test** using the sharing link from an incognito browser with a different account. This is the judges' path.
- **Rovo latency:** every action returns in under 5 s with a payload under 50 KB (community reports a ~20 s give-up).
- **Failure handling:**
  - Deleted issue → assumption shown as "evidence missing" (Stale).
  - No permission → explicit message.
  - SQL error → banner, never a blank panel.
- **Dogfood check:** ask two people (any engineer) to create a decision from scratch with no help. If it takes longer than 90 s, simplify the builder.

### 6.9 First-minute demo script (0:00–1:00)
| Time | Visual | Voice-over |
|---|---|---|
| 0:00 | Black screen, then the text "Approved." | "In hardware programs, the most dangerous document is a signed approval." |
| 0:06 | Jira ECO-42 "Adopt Rev C harmonic drive, J3 actuator", green **WARRANTED** badge, 2 approvers | "This change was approved on the 9th: supplier on time, zero open nonconformances, qualification test on schedule." |
| 0:18 | Switch to SUP-12, Harmonic drive supplier commitment. Change the committed date from 3 Feb to 17 Mar. | "Today the supplier slipped six weeks. In most companies, nobody connects that to the approval." |
| 0:28 | Back to ECO-42. **Within seconds**, the badge turns red **STALE**, the approver avatars are struck through, and the diff `3 Feb → 17 Mar (+42 d)` violates "ETA ≥ 14 d before QT-7 start". | "WARRANT did, in seconds. The approval is stale, and here's exactly what changed since sign-off." |
| 0:42 | Project page graph: the ripple reaches DEC-7 "Proceed to qualification" (Blocked) and milestone CDR (NO-GO). | "And it shows everything that decision was holding up." |
| 0:52 | Title card: **WARRANT: approvals that know when they've expired.** Built on Forge · Rovo · MCP. | "NASA data shows an error found at integration costs up to 78 times more to fix. WARRANT finds it the day it happens." |

### 6.10 Full storyboard, under 5:00 (aim for 4:15)
1. **0:00–1:00:** cold open (above).
2. **1:00–1:35, Who and why.**
   - The persona: Priya, chief engineer at a 300-person robotics company. [A: fictional persona, say so]
   - The cost evidence: NASA escalation 1× → 21–78× (on screen, with citation), and Loch & Terwiesch's finding that change delay is congestion and lost visibility.
   - One sentence on why PLM doesn't cover this: PLM checks a change *before* approval. Nobody watches it *after*.
3. **1:35–2:25, How you use it.**
   - Create a decision on a new issue.
   - Add assumptions with the builder in 3 clicks: **Pin current value**, then a JQL count of open NCRs on J3 equal to 0.
   - Approve; show the snapshot.
   - Show the Confluence CDR page with a live badge.
4. **2:25–3:05, Propagation and what-if.**
   - Reopen an NCR, and two decisions go stale.
   - In the what-if drawer, ask "if QT-7 moves +10 days?" and see the preview with nothing written.
   - Re-approve with a reason, and the audit trail appears.
5. **3:05–3:45, AI and agents.**
   - In Rovo chat, ask "Which approvals in KST are no longer valid, and why?"
   - Then Claude Desktop or a Rovo Studio agent via **MCP** calls `whatIf`.
   - The point: "the AI never decides validity; the engine does. AI explains and explores."
6. **3:45–4:10, Under the hood** (one architecture slide):
   - Forge product events, reverse index, SQL, propagation, Realtime, `rovo:agent`, `rovo:mcp`.
   - Forge-native, zero external services.
7. **4:10–4:25, Close.**
   - "Beyond hardware, the same engine fits architecture decisions, finance sign-offs and supplier deviations."
   - Then the install link callout.

**Production rules:**
- 1080p.
- Zoom in on every important click.
- No music with lyrics; use YouTube Audio Library tracks only.
- Captions burned in.
- Never show a loading wait longer than 2 s; cut it.
- **Everything shown must be real and reproducible.** The rules require the app to "function as depicted".

### 6.11 Devpost submission strategy
- **Title:** "WARRANT: Approvals that know when they've expired".
- **Category:** Specialized Industries. Explain why: aerospace, robotics and hardware engineering change control.
- **Bonus:** Best app with Atlassian MCP. Also state that it uses `rovo:agent` and actions. Sponsors can reassign you, and each submission can win one bonus.
- **Sections:**
  - Inspiration
  - What it does: lead with the four things Automation can't do
  - How we built it: architecture diagram, modules table, algorithm
  - Challenges: event loops, hashing canonical evidence, Rovo latency
  - Accomplishments
  - What's next: Marketplace listing, PLM connectors, Teamwork Graph connector for ingesting PLM ECOs
- **Visuals:**
  - 5 or more annotated screenshots.
  - 2 GIFs: the stale flip and the graph ripple.
  - The cited NASA figure.
- **Required fields:**
  - App ID.
  - Project start date (during the submission period).
  - AI tools used: Claude Code, disclosed honestly.
  - Forge feedback.
  - Survey.
- **Credibility extras:**
  - A public GitHub repo with an MIT licence, the README and tests.
  - The test-count badge.
- **Marketplace bonus:** submitting a listing is possible but needs a vendor account, listing assets and a privacy policy. It is optional. **Only do it if you are done by hour 22.**

### 6.12 Judge installation and reproducibility
1. The README and Devpost "Testing instructions" cover these steps:
   - (1) Open the install link, pick your site, choose Jira and Confluence.
   - (2) Create any Jira project, or use an existing one.
   - (3) Open **Project → WARRANT → Load sample program**, which seeds 14 issues, 4 decisions, assumptions and approvals.
   - (4) Follow the "Try this" card: change the SUP-12 due date to any date after 2027-03-01, then open ECO-42.
2. **The seeder is idempotent**, uses only standard fields (due date, labels, status, links) and the default issue types, and needs **no custom-field setup and no admin configuration**.
3. To enable MCP externally, the steps are: Atlassian Administration → Apps → WARRANT → enable MCP access. Include screenshots. This is optional; Rovo chat demonstrates the same tools.
4. **Freeze the manifest before submission.** A scope change after judges install forces an upgrade approval.
5. Keep the demo site alive: it expires 90 days after provisioning, which covers judging through 3 Feb. Do not regenerate the sharing link.

### 6.13 Backups if optional parts fail

| Failure | Fallback |
|---|---|
| `rovo:mcp` (Preview) misbehaves | Keep the Rovo agent and actions, and switch the bonus claim to **Best Rovo Agent** |
| External MCP client blocked by OAuth or admin | Demo the MCP tools through a Rovo Studio custom agent |
| Rovo slow or unavailable | The what-if drawer in the issue panel gives the same function. Show Rovo in a short clip. |
| Forge Realtime fails | 3–5 s polling of the decision state endpoint. Cut the wait in the video and be honest that it is near-real-time. |
| Product events delayed | The "Re-evaluate" button and the hourly scheduled sweep; the video uses the button if needed |
| Forge SQL issues | Switch the store to KVS with the same repository interface. **Write the repository interface first** for this reason. |
| Teamwork Graph empty or unscoped | Skip it; it is a stretch goal only |
| React Flow bundle or CSP issues | A plain SVG layered layout (BFS levels), which is about 80 lines |
| The demo site pool is full | The free dev site for everything except Rovo; retry `forge site provision` later |

---

## 7. What to do in the next 30 minutes
1. Install Node 22 or later and Forge CLI 16.x, then run `forge login` and `forge site provision`.
2. Search the Marketplace for "Warrant", "StillTrue" and "Holdfast" to confirm the name is free.
3. Check the Jira product event names and scopes at https://developer.atlassian.com/platform/forge/events-reference/jira/ and the `rovo:mcp` hello world at https://developer.atlassian.com/platform/forge/build-a-hello-world-rovo-mcp/.
4. Start the Devpost submission draft now, so the fields don't surprise you at hour 21.

## Appendix: key sources
- Codegeist 2026: https://codegeist2026.devpost.com/ · rules https://codegeist2026.devpost.com/rules · checklist https://codegeist2026.devpost.com/updates/47935-one-week-left-your-codegeist-submission-checklist
- Winners:
  - 2025: https://www.atlassian.com/blog/development/meet-the-winners-of-codegeist-2025-atlassian-williams-racing-edition
  - 2024: https://www.atlassian.com/blog/development/codegeist-2024-winners
  - 2023: https://www.atlassian.com/blog/development/codegeist-unleashed-2023-winners
- Forge:
  - rovo:mcp https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/
  - rovo:agent https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-agent/
  - action https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/
  - SQL https://developer.atlassian.com/platform/forge/storage-reference/sql/
  - limits https://developer.atlassian.com/platform/forge/limits-invocation/
  - changelog https://developer.atlassian.com/platform/forge/changelog/
  - distribution https://developer.atlassian.com/platform/forge/distribute-your-apps/
  - demo site https://developer.atlassian.com/platform/forge/provision-a-demo-development-site/
  - LLM pricing https://developer.atlassian.com/platform/forge/runtime-reference/forge-llms-api-pricing/
  - Teamwork Graph API https://developer.atlassian.com/platform/forge/call-the-teamwork-graph-api/
- Community gotchas: https://community.developer.atlassian.com/t/reading-the-teamwork-graph-api-from-a-forge-rovo-agent-the-failures-that-return-http-200-or-an-empty-list/103629
- Evidence: NASA https://ntrs.nasa.gov/citations/20100036670 · Loch & Terwiesch https://faculty.wharton.upenn.edu/wp-content/uploads/2012/04/P18.pdf · AFIT https://scholar.afit.edu/etd/5416/ · Siemens Teamcenter AI https://blogs.sw.siemens.com/teamcenter/ai-in-plm-teamcenter/
