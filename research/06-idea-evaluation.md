# 06: Idea evaluation (second pass, 21 Dec 2026, 17:30 IST)

The first-pass ranking of 10 ideas is in `../CODEGEIST_2026_STRATEGY.md`, section 4. Its top three were WARRANT (87), GO/NO-GO (79) and CUTLINE (77).

## What changed in the second pass
1. **Competitor scan.** It found at least 6 Forge apps from Aug–Dec 2026 that make an approval go stale when a field changes. DecisionChain also does evidence-bound decisions with propagation. Taking these into account, WARRANT's Innovation score drops from 18 to 15 unless it is reframed. See `04-market-and-competitors.md`.
2. **Build session (Adam Moore).** He said judges value **gates that fit the existing workflow** over chat-first apps, **one golden journey**, MCP exposure, and **going deep on one persona or industry**. GO/NO-GO and gating gain weight. See `03-judges-and-guidance.md`.

## Rescored options (5 criteria × 20 points; these are assessments, not win probabilities)
| Option | Tech | Design | Impact | Innov. | Pres. | Total | Notes |
|---|---|---|---|---|---|---|---|
| **A. WARRANT reframed: conditional sign-off with aggregate and cross-issue conditions, cascade, what-if, gate, Rovo/MCP (Specialized: hardware programs)** | 18 | 16 | 16 | 16 | 18 | **84** | Keeps the built engine. Its unique points are the ones no competitor claims. |
| B. WARRANT as first pitched ("approvals that go stale") | 17 | 16 | 16 | 12 | 16 | 77 | A commodity framing |
| C. GO/NO-GO readiness board only | 15 | 17 | 15 | 13 | 17 | 77 | Gate-friendly, but reads as "a JQL dashboard". **Folded into A** as the milestone gate view. |
| D. CUTLINE (full ECO simulator) | 13 | 14 | 18 | 15 | 16 | 76 | Needs data that is not in Jira, so the demo path is hardcoded |
| E. Pivot to something new (e.g. a Teamwork Graph-based "who must re-sign") | 13 | 13 | 14 | 15 | 14 | 69 | About 31 h left. A new idea means new research, and the Teamwork Graph Preview adds risk. |

**Tie-breaker check:** A leads on Technological Implementation. The event-driven incremental re-evaluation, the predicate engine over any field, multi-hop propagation with cycle handling, and pure what-if simulation are non-trivial and work on any data.

## Adversarial review of A
| Lens | Strongest objection | Resolution |
|---|---|---|
| Senior Atlassian engineer | "Automation plus hidden fields does this." | Automation cannot do JQL-aggregate conditions reactively, cross-issue date ordering, a signed snapshot diff, multi-hop selective propagation, or what-if. Show all of them within 2 minutes of the video. |
| Forge PM | "Does it use the platform well?" | Product events with `ignoreSelf`, a queue consumer, Forge SQL, a project page, an issue panel, rovo:agent, actions, rovo:mcp, a scheduled sweep, and native write-back (labels and comments, which are JQL-searchable). |
| Enterprise customer | "Who writes conditions?" | Templates. The default "pin current value" works in 3 clicks. Sample program. Conditions are written once per decision type. |
| Product designer | "Too many states?" | Five states with one colour each. A headline sentence, then evidence rows with before → now. Atlassian Design tokens. |
| Innovation judge | "Already exists (LedgerSeal, DecisionChain)." | Name them in the write-up. The difference: they watch one artifact's content; WARRANT watches the program conditions a decision depends on, and simulates. |

**Can a judge reproduce it?** Yes: Load sample program, then edit one due date, then watch the cascade. Every condition kind works on the judge's own issues too.

**Can it be finished in time?** Yes if scope is cut in this order:
1. Confluence macro
2. Workflow validator
3. Realtime
4. Teamwork Graph
