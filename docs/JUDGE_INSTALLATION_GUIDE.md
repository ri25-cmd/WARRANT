# WARRANT: installation and testing guide for judges

Expect about 5 minutes. WARRANT needs no external accounts, no API keys and no configuration, and runs entirely on Atlassian Forge ("Runs on Atlassian" eligible).

## 1. Install
1. Open the install link (also in the Devpost submission):
   https://developer.atlassian.com/console/install/6649d0d9-bcb9-4884-bb24-2e06357a95d8?signature=AYABeK6Uv9JjBHF2jK0NvgKXtqMAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBI0k24574Kp3jqScH%2FGtqjwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDKmDKCmrCArlsF71OgIBEIA7F3wzTVwCuLYfVssWzLft9uAAk5ToyURE6QtOREPpAV676oSHWSvPJ4msmHnSHibNNCR%2BISjomPs4AngAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEpvjj%2BR6w3Ul7lKHJxmCcrAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM4EBz%2BF5Ne27S1gsGAgEQgDvPoTqdEk1j1jc56ozQ%2BliDk5NvmE%2BIcAQkda3p8uNSCC6eDljSneJuY0KtsvjBfoGtOOzAV%2Fsx7Ih82wAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAd3%2BDC%2Fmx%2B%2BDffhl6AbYAYQAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxVw3HODjwJ12gt6QgCARCAO4lKdd5IfE41MQoI%2BDSlb%2BRfAYhDAomPaX5SnMzYDTvbwcL0OKO8fR8UaJon7fDA6J%2BfwY1m86%2FF5sngAgAAAAAMAAAQAAAAAAAAAAAAAAAAAG6K6BSm4Hh7gN7jYf5MHD3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLmE0MS8A6%2BfyESilRTOhQqQ%2BvImB2Q5tyqC5EdC7ho5QW8Ru%2FyQZZJV2KSsEzQNEbuTriMIlEsgmjNFhN9Yls8s1U%3D&product=confluence&product=jira
2. Pick your test site and install into **Jira**.
3. *(Optional, for Confluence page checks)* Open the link again and install into **Confluence** on the same site.
4. *(Optional, for MCP)* Go to **admin.atlassian.com → Apps → Sites → your site → Connected apps → WARRANT** and enable the app's MCP tools.

## 2. Load the sample program (1 click)
1. Use a **team-managed** Jira project, or create one.
2. In the project sidebar, open **WARRANT · Sign-off tracker**.
3. Click **Load sample program**. This creates practice issues labelled `warrant-sample`:
   - 5 facts: the supplier commitment, qualification campaign, test rig, a closed NCR, and the CDR milestone;
   - 4 decisions, each signed off by you:
     - **ECO-042** (adopt Rev C drive);
     - proceed to qualification;
     - **release flight purchase order** (strict);
     - present at CDR.

All four show **Valid**. The map shows what each decision depends on.

## 3. Golden journey (about 2 minutes)
| Step | Do | You should see |
|---|---|---|
| 1 | On the tracker, under **What if**, pick the supplier commitment and click **Preview** with +7 days, then +21 days | +7 d: absorbed; only the strict purchase order would be held. +21 d: the whole chain. **Nothing in Jira changes.** |
| 2 | Open the supplier commitment issue and set its **Due date 20 days later** | — |
| 3 | Open **ECO-042** (the WARRANT panel is under the description; if it's hidden, open it from the apps button under the title) | **Needs review**, with the reason in plain words. The issue gets the label `warrant-stale` and a comment @mentioning the signer. |
| 4 | Open the tracker | 1 needs review; the 3 decisions that rely on it are **On hold** |
| 5 | Set the supplier date back | ECO-042 **still needs review**. Fixing the facts doesn't silently restore a sign-off. |
| 6 | On ECO-042, click **Sign off again with today's facts** | **Valid** again; the chain clears. The old sign-off is kept under **History**. |

Jira changes usually appear within seconds. Product events can take up to about 3 minutes, so click **Check now** to see a change immediately.

## 4. A Confluence page as evidence (needs step 1.3)
1. Create a Confluence page, for example: *"The actuator shall survive 500 thermal cycles."*
2. On a sample decision, click **+ Add a check → Must not change**. Paste the page link into **Issue or Confluence page**. The field switches to **Page text** and shows the current value. Click **Add check**, then **Sign off again with today's facts**.
3. Edit the page (500 → 300) and publish.
4. Within 5 minutes, or straight away with **Check now**, the decision shows **Needs review**, with the changed sentence quoted.

## 5. The workflow gate (about 1 minute; needs project admin)
1. Go to **Project settings → Work types → Task → Edit workflow**.
2. Click **Done**, then **+ Add rule**, and choose **WARRANT sign-off is valid**. Apply it to all work types and save.
3. Try to move a decision that needs review to **Done**. Jira refuses, with WARRANT's reason. Valid decisions and ordinary issues pass.

## 6. Rovo and agents
- Open **Ask Rovo**, choose **Warrant Officer** (if two are listed, the first is the Jira one), and ask:
  - "What sign-offs in <PROJECT> need attention?"
  - "Is it safe to release <purchase order key>?"
  - "What breaks if <supplier key> slips two weeks?"
- With step 1.4 done, the same tools are available over MCP, including `warrant-check-before-act`, which an agent calls before changing work.

## 7. Search with JQL
- `labels = warrant-stale` or `labels = warrant-blocked`
- `warrantState = STALE`, from an indexed property that label edits can't remove

## 8. Clean-up
On the tracker, click **Remove sample**. The practice issues stay in Jira (`labels = warrant-sample`).

## Troubleshooting
| Symptom | Fix |
|---|---|
| "Due date can't be set on create" | Use a team-managed project, or add Due date to the create screen |
| No WARRANT panel on an issue | Click the WARRANT button in the row under the issue title |
| A Confluence link is rejected | Install WARRANT in Confluence on the same site (step 1.3) |
| Agent not visible | Rovo must be enabled on the site |
