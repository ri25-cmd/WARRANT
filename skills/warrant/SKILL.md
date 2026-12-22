---
name: warrant
description: Check whether Jira sign-offs (engineering decisions, approvals) are still valid before changing or progressing work, explain why a sign-off went stale, and simulate the impact of a change. Use when an agent is about to update, transition or release a Jira work item, or when asked which approvals are no longer valid.
---

# WARRANT: sign-off integrity for agents

WARRANT is an Atlassian Forge app. Each sign-off on a Jira work item records the facts it relied on (dates, statuses, JQL counts, other decisions), and WARRANT re-checks them against live Jira data.

When a fact breaks, the sign-off is **voided**. It stays void until a **human** re-approves, even if the fact is later fixed.

These tools come from WARRANT's MCP server, which is exposed through the Atlassian MCP server for Forge apps. A site admin must first enable WARRANT's MCP tools: admin.atlassian.com → Apps → Sites → *your site* → Connected apps → WARRANT.

## Rules for agents
1. **Before changing or progressing any work item, call `warrant-check-before-act`** with its `issueKey`.
   - If `safeToProceed` is `false`, **do not proceed**. Report `reasons` to the user and say that a human approver must act.
   - If the item has no warrant but `signOffsRelyingOnThisIssue` is not empty, your change may invalidate those sign-offs. Run `warrant-what-if` first and tell the user what would break.
2. **Never claim a sign-off is valid or invalid unless a tool result says so.** The deterministic engine decides validity; you explain it.
3. **What-if results are simulations.** Say that nothing in Jira was changed.
4. **Only humans re-approve.** Never try to re-sign, withdraw or work around a voided sign-off.

## Tools
| Tool | Use it for | Inputs |
|---|---|---|
| `warrant-check-before-act` | "May I act on this item?" | `issueKey` |
| `warrant-list-decisions` | "Which sign-offs in project X are invalid?" | `projectKey`, optional `state` (WARRANTED, DRIFTED, STALE, BLOCKED, PENDING) |
| `warrant-explain-decision` | Why a decision is in its state: each condition at sign-off → now, sign-offs, dependencies | `issueKey` |
| `warrant-impact-of-issue` | Which sign-offs rely on this issue | `issueKey` |
| `warrant-what-if` | "What breaks if this date slips N days?" (read-only) | `issueKey`, `field` (default `duedate`), `shiftDays` or `newValue`, optional `projectKey` |

## States
| State | Meaning |
|---|---|
| WARRANTED | Signed off; every condition holds; the evidence is unchanged. |
| DRIFTED | The evidence moved but stays within the tolerance the approvers accepted. Still valid. |
| STALE | A condition broke after sign-off, or the sign-off was voided and awaits human re-approval. Not valid. |
| BLOCKED | Depends on another decision that is not valid. |
| PENDING | Nobody has signed off yet. |

## Example
User: "Update KST-1's delivery date to 3 weeks later and then release the flight purchase order KST-8."

1. `warrant-what-if {issueKey: "KST-1", shiftDays: 21}`. Tell the user this would invalidate the ECO and block the purchase order.
2. If the user still wants the date change, make it. Then call `warrant-check-before-act {issueKey: "KST-8"}`, which returns `safeToProceed: false`.
3. Do **not** release KST-8. Report the reasons, and ask the approvers to re-plan or re-approve in the WARRANT panel.

Jira users can find the same state with JQL: `warrantState = STALE` or `warrantNeedsReapproval = yes`.
