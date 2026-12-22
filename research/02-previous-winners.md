# 02: Previous winners (2023–2025)

Retrieved 21 Dec 2026. Sources:
- Atlassian winners blogs:
  - 2025: https://www.atlassian.com/blog/development/meet-the-winners-of-codegeist-2025-atlassian-williams-racing-edition
  - 2024: https://www.atlassian.com/blog/development/codegeist-2024-winners
  - 2023: https://www.atlassian.com/blog/development/codegeist-unleashed-2023-winners
- Devpost project pages: read in the first session, and returned 403 in the second.

## 2025 (categories match 2026: Software, Business, Specialized)
| Winner | Category | What it is | Tech | Why it won (my analysis) |
|---|---|---|---|---|
| Secure Notes for Jira (https://devpost.com/software/secure-notes-for-jira-coegvb) | Software | Zero-trust, burn-after-read encrypted notes in Jira; admin audit; a Rovo agent answers audit questions | Custom UI in several contexts, Forge SQL + Drizzle, kvs secrets, realtime, scheduled cleanup; fully Forge-native, MIT | Clear trust problem, deep technical work, entirely platform-native |
| Frank. (https://devpost.com/software/mystery-nt6xau) | Business (+ Best Rovo) | HR onboarding: employees are Jira work items, policies in Confluence, permission-aware Rovo agent | rovo agent and actions, UI Kit + Custom UI, KVS, SQL, async events | User research with HR staff. **Setup auto-creates a project and space and seeds sample employees.** |
| FleetOps (https://devpost.com/software/fleetops-smart-incident-reporting-for-fleet-operations) | Specialized (+ Best Rovo) | JSM fleet incidents: AI reads photos, classifies, links the vehicle in Assets, Rovo analytics | UI Kit 2, TypeScript, hexagonal architecture, external GPT-4o Vision | Domain depth, native Assets objects, 50+ realistic sample vehicles, install guide on Confluence |

## 2024
| Winner | Category | Note |
|---|---|---|
| Capable Images | Teamwork Foundations | Images stored as Confluence custom content, no S3; polished vendor docs |
| Compass Whiteboard | Software (+ Runs on Atlassian) | **No AI.** React Flow dependency graph and graph analysis won on real algorithmic depth. |
| Runbook Rabbit | Service Mgmt (+ Rovo) | Solo developer. Rovo suggests next steps from runbooks and **highlights the source sentence** (human in the loop). |
| Campaign Analyser | Exec Strategy (+ Rovo) | Google Analytics + Jira effort data, recommendations from a Rovo agent |

## 2023
| Winner | Note |
|---|---|
| Ada AI | Bitbucket PR review using the linked Jira context; LangChain on Vercel |
| Tably | Solo. Confluence pages become tables with AI columns. |
| Gomood | Sentiment on JSM tickets, written back to custom fields; idea chosen with RICE scoring |

## Patterns
1. **They build on native objects** (work items, Assets, custom content, custom fields) rather than standing up a parallel system.
2. **They name a specific persona and pain.** Some did real user research.
3. **AI sits inside the workflow with a human in the loop.** Deterministic engines also won (Compass Whiteboard).
4. **Trust and governance are made visible** (Secure Notes, Compliant Workflows).
5. **Onboarding looks like a real product:** sample-data generators, install guides, docs.
6. **Most 2024–25 first-place winners also took a bonus prize.**
7. **Several winners came from established vendors** (Deiser, Capable, Tempo team). Solo winners exist (Runbook Rabbit, Tably), and they won with a sharp idea and one memorable moment.

## Implications for WARRANT
- Write warrant state back into **native Jira objects**: labels, comments, a JQL-searchable state.
- Provide a **one-click sample program**.
- Include a deterministic engine, with AI used only for explanation.
- Make the trust story visible: signed evidence snapshots and an audit trail.
