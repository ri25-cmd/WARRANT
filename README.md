# WARRANT: sign-offs that know when they've expired

An Atlassian Forge app for Codegeist 2026, entered in Apps for Specialized Industries.

WARRANT turns Jira issues into **conditional sign-offs**. Each sign-off records the program conditions it depends on:
- supplier dates
- counts of open nonconformances
- test status
- other decisions

It then re-checks them against live Jira data. Only the affected decisions are invalidated, the result is written back into Jira, and you can simulate a change before you make it. A Rovo agent and `rovo:mcp` tools give AI agents the same capabilities.

## Repository map
| Path | What |
|---|---|
| `manifest.yml` | Forge modules (issue panel, project page, triggers, queues, SQL, Rovo agent and actions, MCP) |
| `src/engine/` | Pure deterministic engine (unit tested) |
| `src/{jira,store,service,seed,index}.ts` | Forge backend |
| `static/ui/` | React Custom UI. Its `preview/` folder is a local-only harness with a mocked bridge. |
| `prompts/agent-prompt.txt` | Rovo agent instructions |
| `test/` | Vitest suites (30 tests) |
| `docs/` | Spec, architecture, tests, judge guide, storyboard, checklist, Devpost draft |
| `research/` | Rules, winners, judging guidance, competitors, platform, evaluation, decision, evidence register |
| `CODEGEIST_2026_STRATEGY.md` | First-pass idea ranking |

## Develop
Forge CLI 16 needs Node 22.23.4 or later, or 24.22.1 or later. A portable Node 24 is at `C:\Users\Ridhi\tools\node-v24.24.0-win-x64`.

```bash
export PATH="/c/Users/Ridhi/tools/node-v24.24.0-win-x64:$PATH"
npm install && npm --prefix static/ui install
npm test                    # engine tests
npm run build:ui            # Custom UI → static/ui/build
forge login                 # once (Atlassian API token)
forge register              # once: writes the app id into manifest.yml
forge deploy && forge install --demo-site
# UI preview without Jira:
cd static/ui && npx vite --config preview/vite.preview.config.js   # http://localhost:5199/?mode=project&scenario=supplier
```

## Status (update every session)
**Last updated:** 22 Dec 2026.

**Done:**
- Everything listed on 21 Dec.
- **22 Dec:**
  - Sticky voiding: a broken sign-off needs human re-approval, and fixing the evidence does not restore it.
  - Workflow gate (`jira:workflowValidator`, team- and company-managed).
  - Indexed issue property (`warrantState`, `warrantNeedsReapproval` in JQL).
  - @mention of approvers in the stale comment.
  - `warrant-check-before-act` Rovo action and MCP tool for agents.
- 34/34 tests pass. Storyboard v2 (agent-era framing).
- Analysis is in `docs/CODEGESIT_GAP_ANALYSIS.md` and `research/09-build-session-revalidation.md`.

**Blocked:** `forge login` must be run by the owner. Nothing has been deployed or tested on a site yet, so none of the 22 Dec manifest modules have been through `forge lint`.

**Next actions:**
1. `forge register`, `forge lint`, `forge deploy`, `forge install --demo-site`.
2. Run the on-site checks in `docs/TEST_RESULTS.md`, including adding the validator to a workflow.
3. Production deploy, sharing link, second site.
4. Record the video from storyboard v2. Fill in the Devpost draft.

**Remaining gaps (optional):**
- A separate UNVERIFIABLE state.
- REVIEW_BY expiry.
- Deleted-issue events and a 5-minute sweep.
- Confluence document condition.

**Risks:**
- Preview modules: rovo:mcp, workflow validator.
- The validator needs an admin to add it to a workflow transition.
- Product-event latency (mitigated: the gate re-checks live with an 8 s bound).
