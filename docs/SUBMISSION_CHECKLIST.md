# Submission checklist

**Deadline:** 22 Dec 2026, 12:00 PT, which is **23 Dec, 01:30 IST**. Internal target: submitted by **22 Dec, 22:00 IST**.

## Build and install
- [x] Engine and unit tests pass (30/30).
- [x] UI builds (`npm run build:ui`).
- [ ] `forge login` (user action), then `forge register`. This writes the real app id into `manifest.yml`.
- [ ] `forge lint` is clean.
- [ ] `forge deploy`, then `forge install --demo-site`, then run every on-site check in `TEST_RESULTS.md`.
- [ ] `forge deploy -e production`.
- [ ] Developer Console → Distribution → **Sharing** → copy the install link. **Do not** add `licensing`.
- [ ] Install the link on a second site and repeat the golden journey.
- [ ] Freeze the manifest. Any scope change after this forces judges to upgrade.

## Devpost fields (`docs/DEVPOST_DRAFT.md`)
- [ ] Title, tagline, description sections.
- [ ] **Category:** Apps for Specialized Industries, with a one-line reason.
- [ ] **Bonus:** Best app with Atlassian MCP (`rovo:mcp`). Mention `rovo:agent` and actions too.
- [ ] **App ID** from the Developer Console.
- [ ] **Installation link** plus testing instructions (`JUDGE_INSTALLATION_GUIDE.md`). Note that judges must **enable the MCP tools** in admin.
- [ ] Description of how it meets the technology requirement (Forge, Jira, Rovo).
- [ ] **Project start date:** 21 Dec 2026, inside the submission period.
- [ ] Forge feedback, AI tools used (Claude Code; disclose honestly), survey answers, eligibility checkboxes.
- [ ] Screenshots: ledger, STALE panel, evidence panel, what-if, Rovo answer.
- [ ] Public GitHub repo link, with an MIT licence, the tests, and `skills/warrant/SKILL.md`. The MCP bonus text explicitly mentions open-source skill.md files. Publishing the repo needs the owner's OK.
- [ ] After `forge login`: run `forge site provision` (free 90-day site with Jira, Confluence, JSM, Rovo and Studio).

## Video
- [ ] Under 5:00. Public on **YouTube**.
- [ ] Shows the real app in Jira. Calls out Forge, Rovo and MCP.
- [ ] Every feature shown is in the submitted install.
- [ ] No unlicensed music or third-party trademarks. Captions on.

## Final audit
- [ ] Re-read the rules and the updates page in a browser. A free fetcher was blocked by 403s.
- [ ] Confirm the bonus claim is functional on the production install.
- [ ] Submission saved before 22:00 IST and checked once more before 01:00 IST.
- [ ] Nothing submitted externally without the owner's explicit go-ahead.
