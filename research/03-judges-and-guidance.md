# 03: Judges and judging guidance

Retrieved 21 Dec 2026.

## Who the judges are
- **2026 confirmed:** no named roster. The rules say "a qualified panel of judges". [V]
- **Confirmed in a judging role:** Adam Moore, Group Product Manager for Forge. In the 17 Nov 2026 build session he says this is "my fifth Codegeist" and speaks for the judges. He also answers judging questions on the developer forum. [V: transcript and forum]
- **Historical only:**
  - 2025 lists "A qualified panel of judges" with no names. [V, https://codegeistxawr.devpost.com/]
  - Tim Pettersen and Allyce Mardesich are listed as judges at https://marketplace.atlassian.com/codegeist, but the year is unclear. [secondary]
  - Shana Rusonis is quoted as a "Codegeist judge". [secondary]
- I make no claims about any individual's preferences.

## 2026 build session
"Atlassian Forge: Build AI Workflows in Jira With Rovo and Coding Agents", 17 Nov 2026: https://www.youtube.com/watch?v=6h-utBbScWE

Full auto-caption transcript: `research/build-session-transcript-2026-11-17.txt`. Auto-captions mishear names: "Robo" means Rovo and "Code Guys" means Codegeist.

### 27:30 What judges look for (Adam Moore, caption text)
- "how does your app understand a real problem that a customer has on our platform and use the context from the products in our platform"
- "really target one of those categories … and go deep on it … a particular persona or … company of particular industry"
- "we've moved well beyond just like summarize this Jira ticket for me or build a generic dashboard"
- "You can expose the features of your app via the Atlassian MCP server so that people can actually interact with it from Claude Code or Codex."
- "look at our changelog for Forge … that should give you some good clues as to where we think the platform is hitting"
- "apps that are going to resonate with customers and … be successful on the marketplace"
- "this app only won because it has a really good video … but that's a huge part of it … having that pitch really crisp and clear is going to go a long way"

### 36:15 Product versus proof of concept
- "something that more seamlessly fits into the way that someone already works is probably better … **those gates** … are good because people don't really need to change anything about their habits or their workflow"
- "If … people need to pull up a chat window and then choose the right agent … it's a lot harder to get adoption."
- "that one sort of **golden journey** that hits that really resonant use case in the demo"
- "as judges … we are just verifying that what they showed in the video could be true"

### 40:15 How judges test apps
- Judges use the same demo sites, with **Rovo and Teamwork Graph enabled**. **MCP tools must be switched on** by the judge in app settings. Mention this in the submission, but detailed steps aren't needed.
- **Judges are org admins.**
- Teamwork Graph data appears seconds after it is written, so don't wait on it synchronously.
- AI-written text is fine, but "AI slop" is obvious, and the quality of the end output is what gets judged.
- The YouTube description FAQ adds: "They check that the journey in your video is possible, so make that one journey clear."

## Forum answers from staff
- **Judges' test sites:** https://community.developer.atlassian.com/t/codegeist-2026-will-judges-test-sites-have-rovo-enabled-and-is-the-forge-llm-module-available-on-them/103823 (AdamMoore, 11 Nov). The sites include Rovo, Forge LLM works, the **install link is site-agnostic**, and judges install on their own sites.
- **Judges' sites and rules:** https://community.developer.atlassian.com/t/codegeist-2026-questions-about-judges-sites-and-rules-access-review-app/104621 (AdamMoore, 9 Dec).
  - Judges test on One Atlassian demo sites pre-populated with users and teams.
  - **Creating clearly labelled practice data on the judge's site is "fine".**
  - Teamwork Graph is available on those sites.
  - Project settings is acceptable as an entry point.
  - Submit with all the permissions you might need.
- **Rovo skill on judges' sites:** https://community.developer.atlassian.com/t/can-judges-install-a-codegeist-app-that-uses-rovo-skill-eap-development-environments-only/104416. Sharing links install the **production** environment.

## Implications for WARRANT
1. **The workflow gate matters.** A stale warrant must block or flag *in the place people already work*: the issue panel, a label, a comment, and optionally a workflow validator. The demo must not be chat-first.
2. **One golden journey**, reproducible in under 2 minutes on a fresh demo site via "Load sample program".
3. **MCP is a first-class surface.** Mention in the submission that admins need to enable the app's MCP tools.
4. **Go deep on one persona and industry:** hardware or space engineering program leads.
5. **Deploy to production and test the sharing link on a different site.**
