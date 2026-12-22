# WARRANT: installation and testing guide for judges

Expect about 5 minutes. WARRANT needs no external accounts, no API keys and no configuration. It runs only on Atlassian Forge.

## 1. Install
1. Open the installation link from the Devpost submission: **[INSTALL LINK, to be added after production deploy]**.
2. Pick your test site and approve the permissions. WARRANT reads and writes Jira work items: labels and comments on decision issues only.
3. *(Optional, for the MCP bonus)* Go to **admin.atlassian.com → Apps → Sites → your site → Connected apps → WARRANT** and enable the app's MCP tools.

## 2. Load the sample program (1 click)
1. Create a Jira project, or use any existing one where you can create issues. A new **team-managed** project is the safest choice.
2. In the project sidebar, open **WARRANT · Decision ledger**.
3. Click **Load sample program**. This creates 9 practice issues labelled `warrant-sample`:
   - 5 evidence issues: supplier commitment, qualification campaign, test rig, a closed nonconformance (NCR), and the CDR milestone.
   - 4 decisions, which you sign off as the sample approver.

   The ledger then shows 4 **WARRANTED** decisions and a "Try this" card.

## 3. Golden journey (about 2 minutes)
| Step | Do | You should see |
|---|---|---|
| 1 | Open the supplier commitment issue. Its WARRANT panel shows "Evidence for 1 sign-off". | The live condition: "16 d slack with 14 d buffer" |
| 2 | **Simulate first.** Use the panel's what-if, or the ledger's **What-if**: supplier date +7 d, then +21 d | +7 d: ECO-042 only drifts, so only the strict purchase-order decision would be held. +21 d: the full cascade. **Nothing in Jira changes.** |
| 3 | Now really change it: set the supplier **Due date 20 days later** | — |
| 4 | Open the **ECO-042** issue | **STALE**: "4 d short with 14 d buffer". The signer is struck through. The issue has the label `warrant-stale` and a WARRANT comment. |
| 5 | Open the ledger | 1 stale, 3 blocked. The graph and audit trail show the cascade and its cause. |
| 6 | Set the supplier date back | ECO-042 **stays STALE: "Needs re-approval"**. A broken sign-off is voided for good; fixing the evidence does not silently restore it. The approvers were @mentioned in the comment. |
| 7 | On ECO-042, click **Re-sign under current facts** | WARRANTED again, with a new fingerprint. Dependents unblock and a "Warrant restored" comment is posted. The voided sign-off stays on record, struck through. |

Panels re-check whenever they are opened, and the ledger refreshes every few seconds. Jira product events can take up to about 3 minutes to arrive, so use **Re-check now** to see a change immediately.

## 4. The workflow gate (optional, about 1 minute; you are an org admin)
WARRANT ships a workflow validator, **"WARRANT sign-off is valid"**. To try it:
1. Open **Project settings → Workflows** and edit the workflow used by the sample issues.
2. Pick the transition to *Done* (or your "Approved" or "Released" transition) and add the rule **WARRANT sign-off is valid**.
3. Save.

Repeat step 3 of the golden journey (the supplier slip), then try to move the purchase-order decision to Done. **Jira refuses**, and the error message gives the reason: "depends on ECO-042, which is stale". Work items without a warrant are never affected.

## 5. Search it in JQL
WARRANT also writes the state into an indexed issue property:
- `warrantState = STALE` lists every invalid sign-off.
- `warrantNeedsReapproval = yes` lists every sign-off waiting for a human.

Both work in filters, boards and Jira Automation, and they can't be removed by editing labels.

## 6. More scenarios
- **Aggregate condition:** create any issue in the project with the labels `ncr` and `j3-actuator`. ECO-042 goes STALE through its live JQL query, even though nobody touched it.
- **Tolerated drift (the edge case):** move the qualification campaign Due date by +5 days. You should see:
  - ECO-042: DRIFTED (within ±7 d).
  - Purchase-order decision: BLOCKED (strict dependency).
  - CDR decision: stays WARRANTED (tolerant).
- **Your own data:** on any issue, click **Create warrant** and add a condition. For example, use **Field limit** with another issue's status = Done, or **Query count** with your own JQL. Sign off, then change the evidence.
- **Rovo:** open Rovo chat, choose **Warrant Officer**, and ask: "Which sign-offs in <PROJECT> are no longer valid, and why?" or "What breaks if <supplier issue key> slips two weeks?"
- **Agent pre-check:** ask the agent "Is it safe to release the purchase order?" It calls `warrant-check-before-act` and refuses with the reasons while the sign-off is invalid.
- **MCP:** after step 1.3, connect an MCP client such as Claude Code to Atlassian's MCP server endpoint for Forge apps, `https://mcp.atlassian.com/forge/<appId>`. Then call `warrant-what-if` with `issueKey` and `shiftDays`.

## 7. Clean-up
On the ledger, click **Remove sample warrants**. The practice issues remain in Jira; find them with `labels = warrant-sample`.

## Troubleshooting
| Symptom | Fix |
|---|---|
| "This project does not allow setting Due date on create" | Use a new team-managed project, or add the Due date field to the create screen |
| No panel on an issue | Open the issue's apps menu or the **WARRANT** panel button on the issue view |
| Agent not visible | Rovo must be enabled on the site. The Codegeist demo sites include it. |
