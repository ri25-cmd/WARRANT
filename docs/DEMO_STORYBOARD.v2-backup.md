# Demo storyboard (target 4:20, hard limit < 5:00)

**Principles:**
- Use one golden journey (judges verify the video's journey on their own site).
- Show only what ships.
- Never show a wait longer than 2 s: cut it.

**Recording setup:**
- Use a 1080p browser with the Jira UI at 110% zoom.
- Load the sample program in a fresh project named **KST "Kestrel Lunar Rover"**.
- Issue keys in the script assume a new project, so KST-1 to KST-9 are created in order. Adjust if they differ.

## Working scenarios (all reproducible from "Load sample program")

| # | Action in Jira | Expected result | Proves |
|---|---|---|---|
| S1 | Supplier slip: set **KST-1** Due date +20 days | KST-6 **STALE** (DATES: "4 d short with 14 d buffer"); KST-7, KST-8, KST-9 **BLOCKED**; label `warrant-stale` and comment on KST-6 | Cross-issue date condition, multi-hop cascade, native write-back |
| S2 | Quality escape: create any issue with labels `ncr` and `j3-actuator` | KST-6 **STALE** (QUERY: "1 violates = 0") and the cascade | Aggregate JQL condition: nobody touched KST-6 or its linked issues |
| S3 | Edge case, tolerated drift: move **KST-2** Due date +5 days | KST-6 **DRIFTED** (PIN within ±7 d; slack 16 → 21 d); KST-7 **DRIFTED** (slack 5 → 0 d, still met); **KST-8 BLOCKED** (strict: no drift allowed); **KST-9 stays WARRANTED** (tolerant) | Selective invalidation: the engine distinguishes drift from breach and strict from tolerant. Not hardcoded. |
| S4 | What-if: on the ledger, simulate KST-1 +7 d, then +21 d | +7 d: the buffer absorbs it. Only KST-6 drifts, so only the strict purchase order (KST-8) is held. +21 d: 1 invalidated, 3 blocked, animated cascade. Nothing changes in Jira. | Read-only simulation on the same engine; proportional response |
| S5 | Recovery: after S1, set the supplier date back | KST-6 **stays STALE, "Needs re-approval"**. After a human re-signs: WARRANTED, the chain unblocks, and the voided sign-off is kept struck through | Human in the loop; no silent restoration |
| S8 | Gate: add the "WARRANT sign-off is valid" validator to the Done transition, then after S1 try to move KST-8 to Done | Jira blocks the transition with the reason | A native workflow gate |
| S6 | Judge's own data: create a warrant on any issue, add "Field limit: status = Done" on another issue, sign off, then move that issue back | STALE | Works on arbitrary issues and fields |
| S7 | Rovo or MCP: "Which sign-offs in KST are no longer valid, and why?" and "What breaks if KST-1 slips two weeks?" | The agent calls `warrant-list-decisions` and `warrant-what-if` | AI over the deterministic engine |

## Storyboard (v2, 22 Dec: agent-era framing, gate as the climax)

| Time | Shot | Voice-over (draft) |
|---|---|---|
| 0:00–0:10 | Black card: **"Approved."** Fade to KST-6, green WARRANTED, two signers | "Agents now change Jira faster than any human can re-review it. So which of your sign-offs are still true?" |
| 0:10–0:25 | KST-6 panel: three conditions with live values | "This engineering change was approved on three facts: the Rev C drives arrive two weeks before qualification, zero open nonconformances on the actuator, and a fixed qualification date." |
| 0:25–0:45 | Rovo or Claude Code via MCP, asked to "update the supplier commitment to the new delivery date". The agent moves KST-1 +20 d | "Today an agent updates the supplier's delivery date, exactly as asked. Nobody touches the change order." |
| 0:45–1:05 | KST-6: **STALE**, "4 d short with 14 d buffer", signers struck through, @mention comment, label | "WARRANT catches it. The sign-off is void, both approvers are notified by name, and the reason is written into Jira." |
| 1:05–1:20 | Ledger graph: cascade to KST-7, KST-8, KST-9 (BLOCKED) | "And it finds everything that decision was holding up." |
| 1:20–1:45 | **Climax.** Try to move KST-8 "Release flight PO" to Done. Jira refuses: *"depends on KST-6, which is stale"* | "Now try to release the purchase order. Jira itself says no. No new habit, no chat window: the gate sits in the workflow you already use." |
| 1:45–2:05 | Problem slide: NASA 21–78× cost at integration and test; persona: chief engineers in hardware manufacturing | "An error that reaches integration costs up to 78 times more to fix. WARRANT is for the engineers who sign those decisions." |
| 2:05–2:30 | Move KST-1 back. KST-6 **stays STALE: "Needs re-approval"**. The approver re-signs; the chain turns green; the voided sign-off stays struck on record | "Fixing the date doesn't quietly restore the approval. A human looks again and re-signs under today's facts. Human in the loop, not near it." |
| 2:30–2:55 | S3: qualification +5 d. KST-6 DRIFTED, strict PO held, CDR decision stays valid | "Not every change is a breach. Inside tolerance it only drifts, and only what's actually affected is held." |
| 2:55–3:20 | S2: a new NCR anywhere in the project makes the sign-off go STALE through the live JQL condition | "Conditions can be whole queries: one new nonconformance anywhere breaks the sign-off." |
| 3:20–3:45 | What-if: KST-1 +7 d (absorbed) vs +21 d (cascade animates). "Simulation only" | "Before you change the plan, simulate it. Nothing in Jira changes." |
| 3:45–4:05 | Agent asks `warrant-check-before-act` before progressing KST-8; gets safeToProceed=false with reasons. JQL `warrantState = STALE` in the issue navigator | "And agents can ask first. Through MCP, any agent checks whether a sign-off still holds before it acts, and every stale sign-off is one JQL query away." |
| 4:05–4:20 | Architecture slide: events → reverse index → Forge SQL → engine → gate, property, comment; Rovo and MCP; no egress | "Forge events, a deterministic engine, a workflow gate, indexed properties, Rovo and MCP. Nothing leaves Atlassian." |
| 4:20–4:30 | Close: "WARRANT: sign-offs that know when they've expired." | |

## Recording checklist
- [ ] Fresh demo site; project KST created; sample program loaded; zoom 110%.
- [ ] Pre-record S1 with "Re-check now" if event latency is visible. Viewing the panel already re-evaluates immediately.
- [ ] Rovo agent conversation recorded on the same site.
- [ ] MCP tools enabled in admin; the client shown is connected.
- [ ] Burn in captions. No music with lyrics. Show no personal data or email addresses.
