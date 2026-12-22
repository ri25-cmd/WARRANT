# 01: Official rules and submission requirements

Retrieved 21 Dec 2026.

Sources:
- https://codegeist2026.devpost.com/
- https://codegeist2026.devpost.com/rules
- https://codegeist2026.devpost.com/details/dates
- Update #47935, the submission checklist: https://codegeist2026.devpost.com/updates/47935-one-week-left-your-codegeist-submission-checklist
- The launch post: https://community.developer.atlassian.com/t/heads-up-developers-codegeist-2026-is-officially-open/103506

Note: in a second session, a free fetcher got 403 errors from the Devpost pages. The text below was read in the first research session, which retrieved them successfully.

## Deadline
- **Submission period:** 27 Oct 2026, 9:00 am PT to **22 Dec 2026, 12:00 pm PT**, which is **23 Dec 2026, 01:30 IST**. [V]
- **Judging:** 5 Jan to 3 Feb 2027. **Winners:** about 15 Feb 2027. [V]
- On the overview page, 12,302 people were registered. [V]

## Theme
"Build with context. Ship with confidence."

The brief asks for a Forge app that uses organisational context to help teams by:
- "surfacing the right knowledge at the right moment",
- "connecting work across silos", or
- "turning organizational data into a decision that actually moves work forward".

Update #47688 lists six context types: knowledge, work, people, communication, code and assets. [V]

## Hard requirements [V]
- The app is built on Forge and integrates with at least one of: Jira, Confluence, JSM, Bitbucket, Teamwork Graph or Rovo.
- It installs on a judge's test site via an install link. It "must run consistently" and "function as depicted in the video".
- **Video:** under 5 minutes, public, on YouTube only. It shows the app working on its platform and uses no unlicensed music or trademarks.
- **Testing instructions:** detailed steps for every configuration and integration.
- **Submission fields:**
  - App ID from the Developer Console
  - How the app meets the technology requirement
  - Category with a short explanation
  - Bonus prize claimed, with a Marketplace link if one applies
  - Project start date
  - The Forge feedback, AI tools and survey questions
  - Eligibility checkboxes
- **Existing apps:** must have been substantially updated during the period. Ours is new, started 21 Dec 2026.
- **Lock:** the submission is locked once the deadline passes.
- **Egress:** no 2026 rule bans it. "Runs on Atlassian" is no longer a bonus prize. Third-party integrations must be authorised.

## Judging [V]
- **Stage 1 (pass/fail):** fits the theme and reasonably applies the required APIs.
- **Stage 2:** five criteria, each worth 20%. **Ties are broken in this order:**
  1. Technological Implementation: "genuine, working, non-trivial … not a shallow wrapper or single hardcoded demo path"
  2. Design: "complete, coherent product experience"
  3. Potential Impact: "credible, specific case … real problem for a real audience"
  4. Innovation: "differ from existing concepts"
  5. Presentation: "video clearly demonstrates … end-to-end; problem, who, why"

## Prizes [V]
- In each of three categories (Software Teams, Business Teams, Specialized Industries): 1st $15k, 2nd $8k, 3rd $5k.
- **Bonus prizes:** $1,500 each, with up to 6 winners per bonus.
  - **Best Agents.** Requires rovo:agent, rovo:agentConnector, or reusable rovo:skill or rovo:action.
  - **Best app with Atlassian MCP.** Exposes tools via `rovo:mcp`, optionally with skill.md.
  - **Best Teamwork Graph.** Ingests via a connector or consumes the Teamwork Graph API.
  - **Best Marketplace published app.** Requires a listing or review-ticket link.
- **A submission can win at most one Grand Prize plus one Bonus Prize.** Sponsors may move a project to another category or bonus.

## Implications for WARRANT
- **Category:** Specialized Industries (hardware, space and robotics engineering programs).
- **Bonus to claim:** Best app with Atlassian MCP (`rovo:mcp`). The app also qualifies for Best Agents through `rovo:agent` and actions.
- **Seeded sample data and a single golden journey are essential.** Judges verify the video's flow on a fresh demo site.
- **Freeze permissions before submitting.** Staff encourage submitting with every scope you might need.
