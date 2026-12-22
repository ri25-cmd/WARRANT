# Devpost draft: WARRANT

**Tagline:** Sign-offs that know when they've expired.

**Category:** Apps for Specialized Industries (hardware, space and robotics engineering programs).

**Bonus prize:** Best app with Atlassian MCP. Six tools through `rovo:mcp`, including `warrant-check-before-act`, which an agent calls *before* it changes work. The same tools power the Rovo agent "Warrant Officer".

---

## Inspiration
Engineering programs run on sign-offs, and every sign-off rests on facts that keep moving:
- a supplier's delivery date;
- zero open nonconformances on a part;
- a qualification spec in Confluence;
- another decision upstream.

When one of those facts changes, nobody re-opens the approval. The error surfaces at integration and test, where NASA's cost-escalation study puts the fix at **21–78×** the cost of catching it early.

Agents make this worse. An AI can now update a due date or edit a spec page in seconds, exactly as asked, with no idea which approvals depended on it.

Existing approval apps fingerprint the approved item's **own** fields. Suspect-link tools flag a linked item one hop away. We found none that watches the **conditions a decision depends on** across issues, queries, documents and other decisions, or that lets you preview a change before making it.

## What it does
WARRANT turns any Jira work item into a **conditional sign-off**: an approval that holds only while its conditions hold.

- **Six kinds of check, on any issue or field:**
  - **date gap:** one date plus a buffer must land before another;
  - **search count:** live JQL, for example "open NCRs on the J3 actuator = 0", tested as you type;
  - **must be** a value;
  - **must not change** since sign-off;
  - **relies on another decision** (strict or tolerant);
  - **expires** after N days.
- **Confluence pages as evidence.** Paste a page link and the check watches its text, version, title or status.
  - When the spec changes, WARRANT says which words changed: *"Text edited, changed: 'shall survive 300 thermal cycles…'"*.
  - Pages are read as the viewing user, so restricted pages stay restricted.
- **Sign-off snapshots the facts.** Every value is recorded at the moment of signing.
  - Changing the checks resets the sign-off, so nobody can loosen a condition quietly.
  - Only the original signers or a project admin can sign again.
- **Live re-checking, written back into Jira.**
  - Each decision shows one of: **Valid**, **Changed but OK** (moved within tolerance), **Needs review**, **On hold** (something it relies on isn't valid), **Not signed**, or **Can't check** (the evidence was deleted or can't be read).
  - When a sign-off breaks, the signers are @mentioned in a comment that lists "at sign-off → now".
  - Labels `warrant-stale` and `warrant-blocked` work on boards and in JQL, and an indexed property allows `warrantState = STALE`.
- **Selective, not noisy.** A slip inside tolerance only *changes* a decision. Strict dependants pause; tolerant ones carry on.
- **A real workflow gate.** The validator "WARRANT sign-off is valid" stops a transition, such as releasing a purchase order, while its sign-off needs review.
- **Preview.** "If the supplier slips 21 days, what breaks?" uses the same engine, writes nothing, and animates the chain on the decision map.
- **Agents ask first.** Through MCP or Rovo, an agent can:
  - list decisions;
  - explain a decision;
  - find what relies on an issue;
  - preview a change;
  - add a check;
  - ask `check-before-act`.

  AI explains and explores; **the deterministic engine decides what's valid**.
- **One-click sample program.** A lunar-rover actuator change with its supplier, test campaign, NCR and design review, so the whole journey can be tested in two minutes.

## How we built it
- **Forge modules:**
  - `jira:issuePanel` and `jira:projectPage` (Custom UI, React);
  - `jira:workflowValidator`;
  - `jira:entityProperty` (JQL aliases);
  - Jira and Confluence product-event triggers;
  - queue consumers and a 5-minute `scheduledTrigger`;
  - **Forge SQL**;
  - `rovo:agent` with actions, and `rovo:mcp`.
- **The engine is pure TypeScript with no platform imports.** It covers:
  - field canonicalisation (including rich text, with word-level change descriptions);
  - checks with tolerances;
  - dependency ordering with cycle detection;
  - evidence snapshots;
  - a read-only preview.

  Evidence comes in through a small `EvidenceProvider` interface: Jira, Confluence, and a GitHub provider that is built and tested but switched off in this build.
- **60 automated tests**, including every demo scenario and a Confluence spec edit.
- **Permissions.** Evidence is read as the app for one consistent truth. Every user-facing entry point checks Jira permissions as the user, and evidence the user can't see is hidden.
- **Runs on Atlassian:** no external services, no egress and no LLM costs (confirmed with `forge eligibility`).

## Challenges
- **Making "changed" meaningful.** We separated drift within tolerance from a real breach, and strict dependencies from tolerant ones, so a small slip doesn't flood a program with alarms.
- **Events across products.** Jira events are near-instant. In our live test, a Confluence edit was picked up by the 5-minute re-check rather than the page-updated event, so we say "within 5 minutes" and offer **Check now**.
- **Staying inside Atlassian.** GitHub evidence worked, but it needed egress, costing the Runs on Atlassian badge, and it could read only public repositories. We kept the provider in the code and switched it off.

## Accomplishments (observed live on our test site, 22 Dec 2026)
- A real Confluence spec edit (500 → 300 thermal cycles) moved the purchase-order sign-off to **Needs review**, added `warrant-stale`, and @mentioned the signer in a comment quoting the changed sentence.
- Sample program load and remove, the scheduled re-check, and sign-off all worked through the Forge resolvers on the live site.
- **Workflow gate:** an attempt to move KLR-17 to Done was refused by Jira with WARRANT's reason, *"can't move on yet. Needs review — Actuator spec unchanged since sign-off: Text edited …"*.
- **Rovo agent:** asked "What sign-offs in KLR need attention?", Warrant Officer called WARRANT's `list-decisions` action (confirmed in the app logs) and correctly named KLR-17 as needing review because the actuator spec was edited, with the other three decisions valid.
- *[Add the MCP tool call only if verified before submission.]*

## What's next
- A GitHub and Bitbucket evidence provider, signed in with OAuth so private repositories work.
- Instant Confluence reactions across installations.
- A Teamwork Graph connector for PLM change orders.
- A Marketplace listing.

## Built with
Atlassian Forge · Jira Cloud · Confluence Cloud · Rovo · Atlassian MCP (`rovo:mcp`) · Forge SQL · TypeScript · React · Vite · Vitest

## Testing instructions
**Install link (Jira and Confluence):** https://developer.atlassian.com/console/install/6649d0d9-bcb9-4884-bb24-2e06357a95d8?signature=AYABeK6Uv9JjBHF2jK0NvgKXtqMAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBI0k24574Kp3jqScH%2FGtqjwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDKmDKCmrCArlsF71OgIBEIA7F3wzTVwCuLYfVssWzLft9uAAk5ToyURE6QtOREPpAV676oSHWSvPJ4msmHnSHibNNCR%2BISjomPs4AngAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEpvjj%2BR6w3Ul7lKHJxmCcrAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM4EBz%2BF5Ne27S1gsGAgEQgDvPoTqdEk1j1jc56ozQ%2BliDk5NvmE%2BIcAQkda3p8uNSCC6eDljSneJuY0KtsvjBfoGtOOzAV%2Fsx7Ih82wAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAd3%2BDC%2Fmx%2B%2BDffhl6AbYAYQAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxVw3HODjwJ12gt6QgCARCAO4lKdd5IfE41MQoI%2BDSlb%2BRfAYhDAomPaX5SnMzYDTvbwcL0OKO8fR8UaJon7fDA6J%2BfwY1m86%2FF5sngAgAAAAAMAAAQAAAAAAAAAAAAAAAAAG6K6BSm4Hh7gN7jYf5MHD3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLmE0MS8A6%2BfyESilRTOhQqQ%2BvImB2Q5tyqC5EdC7ho5QW8Ru%2FyQZZJV2KSsEzQNEbuTriMIlEsgmjNFhN9Yls8s1U%3D&product=confluence&product=jira

See `docs/JUDGE_INSTALLATION_GUIDE.md`. Judges install WARRANT in **Jira**, and also in **Confluence** to try page checks. Enable the MCP tools under admin.atlassian.com → Apps → Sites → Connected apps.
