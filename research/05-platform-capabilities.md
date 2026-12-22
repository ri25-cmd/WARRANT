# 05: Platform capabilities (verified for the build)

Checked 21 Dec 2026 against developer.atlassian.com.

**Tags:** [V] = verified on the page; [U] = unverified or from memory.

## Toolchain
- **Forge CLI:** 16.2.0. It requires Node `^22.23.4 || ^24.22.1 || >=26.12.1`. [V: confirmed locally, CLI refuses Node 22.18]
  - **Local setup:** portable Node 24.24.0 at `C:\Users\Ridhi\tools\node-v24.24.0-win-x64`. Prepend it to `PATH` before running `forge`.
- **Tunnel bug:** in CLI 16.2.0, `forge tunnel` crashes when a Custom UI resource sets `tunnel.port`. [V changelog]
- **Runtimes:** `nodejs22.x`, `nodejs24.x`, and `nodejs26.x` (recommended). [V]
- **Demo site:** `forge install --demo-site` provisions or reuses a Rovo-enabled demo site that lasts 90 days. [V]

## Modules used by WARRANT
| Module | Status | Notes |
|---|---|---|
| `jira:issuePanel` (Custom UI) | [V] | Context provides `extension.issue.key` and `extension.project.key` |
| `jira:projectPage` (Custom UI) | [V] | `jira:fullPage` was **removed on 21 Dec 2026** [V], so use projectPage |
| `trigger` on `avi:jira:updated:issue` and `avi:jira:created:issue` | [V] | Needs `read:jira-work`. `filter.ignoreSelf: true` exists. Events can arrive **up to 3 min late**. Payload has `changelog`, `selfGenerated`, `atlassianId`. |
| `scheduledTrigger` | [V] | `fiveMinute`, `hour`, `day` or `week`. Maximum 5 per app. No user context. |
| `consumer` + `@forge/events` v2 Queue | [V] | `queue.push({ body })`. Consumer uses `function:`. Up to 900 s. |
| `sql` (`engine: mysql`, TiDB) | [V] | No foreign keys. One statement per query. Dates come back as strings. Run DDL via `migrationRunner` from the install/upgrade trigger plus a backstop. Adding the module is a major-version change. |
| `@forge/realtime` | [V] | `publish` works only from resolvers. Triggers must use `publishGlobal` plus a token from `signRealtimeToken`. UI side uses `realtime.subscribe` or `subscribeGlobal`. **Decision: use polling (5 s) as the primary update path; realtime is optional.** |
| `rovo:agent` + `action` | [V] | GET verbs are the most reliable. Response ≤ 1 MB. Community reports Rovo gives up after about 20 s. |
| `rovo:mcp` (Preview) | [V] | Tools are action keys, max 50, one module per app. Needs `app.rovo` (tag ≤ 8 chars, description, keywords), which is mandatory from 5 Jan 2027. Usable in Rovo Studio. External clients connect at `https://mcp.atlassian.com/forge/<appId>` once an admin enables it. |
| `macro` (Confluence) | [V] | Optional stretch goal |
| Workflow validator | Preview [U] | Stretch goal. The gate is shown in the panel and through labels/JQL. |

## APIs
- **Search:** `POST /rest/api/3/search/jql` with `{ jql, fields, maxResults, nextPageToken }`. Returns `{ issues, nextPageToken, isLast }` with **no total**, so counts need paging. [U]
  - The approximate-count endpoint `POST /rest/api/3/search/approximate-count` exists [U]. Use exact paging for counts up to 500.
- **Comment:** `POST /rest/api/3/issue/{key}/comment` with an ADF body. **Labels:** `PUT /rest/api/3/issue/{key}` with `update.labels[].add/remove`.
- **Issue fields:** `GET /rest/api/3/issue/{key}?fields=...`. Bulk reads use search with `key in (...)`.
- **Field metadata:** `GET /rest/api/3/field` lists ids, names and schema types. Used by the condition builder.

## Quotas and cost
- The Forge free tier covers this app: SQL compute 1 h/month, 100k requests. [V]
- **No Forge LLM** is used, so there is no LLM cost.
- Rovo usage is billed to the customer in Rovo credits; the developer pays only Forge compute. [V]

## Teamwork Graph
- The Teamwork Graph API is in Preview with no allow-list.
- It is `asUser` only, and a missing scope returns an empty result with no error. [V]
- **Not used in the MVP**, because it adds risk and the core does not need it. It is a possible stretch goal: owners and teams of affected work.
