I would approach this as building a **small decision-integrity engine with Jira as its first integration**, rather than building a comprehensive approval management platform.

The official deadline is **December 23, 2026, at 1:30 AM IST**. You have approximately 25 hours. [codegeist2026.devpost.com](https://codegeist2026.devpost.com/rules?utm_source=chatgpt.com)

## Step 1: Get Forge running first — 45 minutes

Don't write the predicate engine before confirming that you can deploy and install a Forge application.

1. Register on [Codegeist Devpost](https://codegeist2026.devpost.com/?utm_source=chatgpt.com).
2. Create a personal Atlassian developer account and generate a scoped API token.
3. Install Forge on your machine.

```bash
npm install -g @forge/cli

forge login
forge create
```

Name your app `premise`. Choose a Jira issue panel with UI Kit if offered, or create a blank app and run `forge module add` to add `jira:issuePanel`.

```bash
cd premise
forge deploy
forge install --demo-site
forge tunnel
```

Forge can now provision a demo development site with seeded data, so you don't necessarily need to manually configure a Jira organization. [developer.atlassian.com](https://developer.atlassian.com/platform/forge/build-a-jira-app-with-the-module-command/?utm_source=chatgpt.com)

**Milestone:** Open a Jira ticket and see your own application panel inside it.

Documentation: [Build your first Forge Jira application](https://developer.atlassian.com/platform/forge/build-a-hello-world-app-in-jira/?utm_source=chatgpt.com).

## Step 2: Define the domain model — 1 hour

Keep the core engine independent of Forge. Atlassian should be an adapter, not the foundation of your entire design.

I'd define four entities:

| Entity | Responsibility |
|---|---|
| Decision | What is being approved |
| Approval | Who approved it, when and why |
| Premise | A condition or assumption supporting the approval |
| Evaluation | Whether a premise still holds, with supporting evidence |

An approval could be represented as:

```json
{
  "id": "approval-001",
  "subject": "DEPLOY-42",
  "approver": "account-id",
  "reason": "Deployment is safe",
  "status": "VALID",
  "premises": [
    {
      "type": "FIELD_EQUALS",
      "issue": "SEC-12",
      "field": "status",
      "expected": "Done"
    },
    {
      "type": "NO_MATCHES",
      "jql": "project = PAY AND priority = Highest AND statusCategory != Done"
    },
    {
      "type": "FIELD_UNCHANGED",
      "issue": "ARCH-10",
      "field": "description"
    }
  ]
}
```

Each premise should have an immutable baseline captured when the approval is created, a latest evaluation and a record of any detected violations.

## Step 3: Implement the predicate engine — 2 hours

Don't build a parser or general-purpose DSL yet. JSON is sufficient as an intermediate representation.

Implement four predicate types:

| Predicate | Semantics |
|---|---|
| `FIELD_EQUALS` | A field must retain a specified value |
| `FIELD_UNCHANGED` | A field must remain identical to its approval-time value |
| `NO_MATCHES` | A JQL query must return no matching issues |
| `REVIEW_BY` | Approval must be reassessed after a specified time |

An evaluator's interface could look like this in TypeScript:

```typescript
interface Evaluator {
  evaluate(premise: Premise): Promise<Evaluation>;
}

interface Evaluation {
  result: "SATISFIED" | "VIOLATED" | "UNKNOWN";
  observed: unknown;
  explanation: string;
  evaluatedAt: string;
}
```

Crucially, adding new predicate types later should not require changes to the approval lifecycle.

Write unit tests for the following cases:

- An unchanged premise remains satisfied.
- A supporting ticket is reopened.
- A newly created ticket violates a JQL condition.
- A supporting document changes.
- Evidence becomes inaccessible.
- A violated premise becomes satisfied again, but the approval still requires human reassessment.

That last case differentiates this from an ordinary monitoring system.

## Step 4: Build the Jira adapter — 2 hours

Your engine needs only two core operations initially:

```typescript
interface EvidenceProvider {
  getField(
    resourceId: string,
    field: string
  ): Promise<unknown>;

  search(query: string): Promise<Resource[]>;
}
```

Implement these using Jira REST APIs.

| Operation | API |
|---|---|
| Read issue fields | `GET /rest/api/3/issue/{issueIdOrKey}` |
| Execute JQL | `POST /rest/api/3/search/jql` |
| Persist approvals | `@forge/kvs` |

Use enhanced JQL search rather than deprecated search endpoints. Also, don't use approximate issue counts to establish whether an approval remains valid. Jira search can be eventually consistent. [developer.atlassian.com](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/?utm_source=chatgpt.com)

Required initial manifest scopes:

```yaml
permissions:
  scopes:
    - read:jira-work
    - storage:app
```

Keep the adapter generic enough that you can eventually implement Confluence, GitHub or external evidence providers.

## Step 5: Build the approval interface — 3 hours

This is roughly what the Jira issue panel should look like:

```text
┌──────────────────────────────────────────────┐
│ PREMISE                         ● VALID     │
│                                              │
│ Approved by: Alex                            │
│ Last verified: 2 minutes ago                 │
│                                              │
│ Approval conditions                          │
│                                              │
│ ✓ Security review SEC-12 is complete         │
│ ✓ No outstanding critical bugs              │
│ ✓ Architecture proposal remains unchanged   │
│                                              │
│ [+ Add premise]      [View history]          │
└──────────────────────────────────────────────┘
```

For creating an approval, provide a structured form with a reason, predicate type, evidence selector, expected value and a **Test premise** button.

Only allow an approval to be created when all its selected premises are satisfied.

Do not make users write JSON. Let them construct predicates using dropdowns and input fields. Advanced users can supply JQL directly.

## Step 6: Implement automatic drift detection — 3 hours

Subscribe to these Forge events:

```yaml
trigger:
  - key: evidence-change-trigger
    function: evidence-change-handler
    events:
      - avi:jira:created:issue
      - avi:jira:updated:issue
      - avi:jira:deleted:issue

scheduledTrigger:
  - key: reconciliation-trigger
    function: reconciliation-handler
    interval: fiveMinute
```

All three issue events and five-minute scheduled reconciliation are supported by Forge. [developer.atlassian.com](https://developer.atlassian.com/platform/forge/events-reference/jira/?utm_source=chatgpt.com)

The overall flow:

```text
           Jira issue changes
                   │
                   ▼
          Find affected approvals
                   │
                   ▼
           Re-evaluate premises
                   │
          ┌────────┼─────────┐
          ▼        ▼         ▼
       Satisfied Violated  Unknown
          │        │         │
          ▼        ▼         ▼
        Valid    Review    Unverifiable
                required
```

For the hackathon, scanning a bounded number of approvals within the affected project is acceptable. You do not need a sophisticated reverse dependency index yet.

The scheduled trigger handles missed events, time-based predicates and eventual consistency.

One important implementation detail: background evaluations run under the application's permissions. Avoid exposing evidence to users who cannot access the underlying Jira issues. Restrict the MVP to a single project with shared visibility. [developer.atlassian.com](https://developer.atlassian.com/platform/forge/apis-reference/fetch-api-product.requestjira/?utm_source=chatgpt.com)

## Step 7: Implement the approval lifecycle — 1 hour

Keep the historical approval separate from its current validity.

```text
 APPROVED
    │
    ▼
  VALID ────────► REVIEW_REQUIRED
    │                    │
    ▼                    │
 UNVERIFIABLE            │
    │                    ▼
    └──────────► Human reassessment
                         │
                    ┌────┴────┐
                    ▼         ▼
                REAPPROVED  WITHDRAWN
```

Reapproval creates a new approval revision and captures a new baseline. It doesn't overwrite the historical decision.

Use server-side authorization to ensure only the original approver can reapprove or withdraw their approval.

## Step 8: Add notifications and audit history — 2 hours

The application should proactively surface drift. Otherwise, you are back to relying on people to revisit approvals manually.

A Jira comment on the approved ticket would be sufficient for the MVP. This would require the additional Jira write scope.

> **Premise: Approval requires reassessment**
>
> The security review supporting this approval was reopened.
>
> Previous evidence: Done  
> Current evidence: In Progress
>
> Please reassess the deployment approval.

Deduplicate notifications so repeated evaluations of the same violation don't produce spam.

## Step 9: Deploy and submit — 3 hours

Deploy to production:

```bash
forge lint
forge deploy -e production
```

Enable distribution through the Atlassian Developer Console, generate the installation link and test it on a separate Jira site if possible.

Record a three-minute demonstration using this sequence:

| Time | Demonstration |
|---|---|
| 0:00–0:30 | Explain the problem of permanently recorded approvals |
| 0:30–1:00 | Create an approval with three premises |
| 1:00–1:30 | Reopen a supporting security ticket |
| 1:30–2:00 | Show automatic invalidation |
| 2:00–2:30 | Resolve the security ticket but show that reassessment is still required |
| 2:30–3:00 | Reapprove and show the preserved audit history |

Submit the public YouTube video, installation link, description and testing instructions to Devpost. [codegeist2026.devpost.com](https://codegeist2026.devpost.com/rules?utm_source=chatgpt.com)

## Recommended project structure

```text
premise/
├── manifest.yml
├── src/
│   ├── domain/
│   │   ├── approval.ts
│   │   ├── premise.ts
│   │   └── evaluation.ts
│   ├── engine/
│   │   ├── evaluator.ts
│   │   └── lifecycle.ts
│   ├── adapters/
│   │   ├── jira.ts
│   │   └── storage.ts
│   ├── triggers/
│   │   ├── events.ts
│   │   └── reconcile.ts
│   ├── resolvers/
│   └── frontend/
├── tests/
└── README.md
```

## Priority breakdown

| Feature | Priority |
|---|---|
| Approval creation and snapshots | P0 |
| Predicate evaluation | P0 |
| Event-driven drift detection | P0 |
| Human reapproval | P0 |
| Installation link and demo | P0 |
| Notifications | P1 |
| Audit timeline | P1 |
| Global approval dashboard | P2 |
| Natural-language predicate generation | P2 |
| Rovo integration | P2 |
| Cross-platform evidence | P3 |

The plan is approximately **18 hours of work**, assuming no major Forge integration blockers. The architecture and time estimates are my proposed choices, not competition requirements, and the implementation has not yet been tested.

I'd deliberately avoid AI until the core lifecycle is working. The innovation here is not artificial intelligence; it is **continuous referential integrity between decisions and the facts that justify them.**
