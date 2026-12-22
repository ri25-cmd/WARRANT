# 08: Evidence register

**Tags:**
- **V**: verified on a primary page.
- **V-c**: Atlassian community or staff forum post.
- **S**: secondary source.
- **U**: unverified.

All items were retrieved on 2026-12-21.

| # | Fact | Source | Tag | Implication | Open question |
|---|---|---|---|---|---|
| E1 | Deadline 22 Dec 2026, 12:00 PT (23 Dec, 01:30 IST) | https://codegeist2026.devpost.com/rules | V | Target submission by 22 Dec, 22:00 IST | — |
| E2 | 5 criteria × 20%; ties broken by criterion order, Tech first | rules | V | Engine depth matters most | — |
| E3 | Max one Grand Prize plus one Bonus per submission | rules | V | Claim MCP; Rovo is a fallback | — |
| E4 | Video < 5 min, public YouTube; app must work "as depicted" | rules | V | Show only features that ship | — |
| E5 | Bonuses: rovo:agent/action, rovo:mcp, Teamwork Graph, Marketplace | rules | V | — | — |
| E6 | Judges use demo sites with Rovo and Teamwork Graph; judges are org admins; MCP tools must be switched on by the judge | build session 40:15; YouTube FAQ | V | Note the MCP enable step in testing instructions | — |
| E7 | "those gates … people don't need to change their habits" | build session 36:15 | V (captions) | Make write-back and a gate central | — |
| E8 | "one golden journey" | build session 36:15 | V (captions) | One clear demo path, reproducible | — |
| E9 | Labelled practice data on the judge's site is fine | https://community.developer.atlassian.com/t/codegeist-2026-questions-about-judges-sites-and-rules-access-review-app/104621 | V-c (AdamMoore) | One-click seeder is allowed | — |
| E10 | Install link is site-agnostic; sharing links install production | forum threads 103823, 104416 | V-c | Deploy to production before sharing | — |
| E11 | Forge CLI 16.2 needs Node ≥ 22.23.4 or ≥ 24.22.1 | local CLI error; getting-started page | V | Portable Node 24 installed | — |
| E12 | `jira:fullPage` removed 21 Dec 2026 | https://developer.atlassian.com/platform/forge/changelog/ | V | Use `jira:projectPage` | — |
| E13 | Product events may arrive up to 3 min late; `ignoreSelf` filter exists | https://developer.atlassian.com/platform/forge/manifest-reference/modules/trigger/ | V | Provide a "Re-check now" button; don't promise instant updates in the video unless observed | Measure real latency on the demo site |
| E14 | `rovo:mcp` Preview; tools are action keys; `app.rovo` metadata mandatory from 5 Jan 2027 | https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/ | V | Add `app.rovo` now | External-client OAuth on a free plan untested |
| E15 | Forge LLM has no free allowance | https://developer.atlassian.com/platform/forge/runtime-reference/forge-llms-api-pricing/ | V | Do not use it | — |
| E16 | Approval-drift apps: LedgerSeal, Approval Evidence for JSM, Approval Drift, DecisionChain, Approval Seal, Comala | Marketplace listings (see 04) | V | Reframe; name competitors | — |
| E17 | No competitor claims JQL-aggregate or cross-issue date conditions, what-if, or AI/MCP drift | Marketplace scan | V (by absence; listing text only) | Core differentiators | Absence of evidence is not proof |
| E18 | NASA cost escalation 1× → 21–78× → up to >1,500× | https://ntrs.nasa.gov/citations/20100036670 | V | Impact framing in the video | — |
| E19 | ECOs consume ⅓–½ of engineering capacity | Loch & Terwiesch | V (abstract) | Impact framing | — |
| E20 | Forge SQL: no foreign keys, one statement per query, migrations via `migrationRunner` | https://developer.atlassian.com/platform/forge/storage-reference/sql-api/ | V | Schema design | — |
| E21 | `/rest/api/3/search/jql` returns no total; paged with `nextPageToken` | Jira REST docs | U | Count by paging, capped at 1,000 | Verify on site |
| E22 | Codegeist 2026 Devpost updates page returned 403 to the free fetcher in session 2 | — | — | Re-read the updates in a browser before submitting | Any late rule clarifications? |
