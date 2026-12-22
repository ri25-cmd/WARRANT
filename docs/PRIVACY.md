# WARRANT: privacy policy

WARRANT is an Atlassian Forge app for Jira and Confluence. It runs entirely on Atlassian's infrastructure ("Runs on Atlassian"). It sends no data to any external server and uses no third-party services.

## What WARRANT stores
- **Account IDs of people who sign off** on a decision, with the time of each sign-off. They are used to show who signed and to @mention signers when a sign-off needs review.
- **The checks you configure and the values they had at sign-off.** These can include field values from Jira issues, and the text, version, title or status of Confluence pages you choose as evidence.
- **A history of status changes** for each tracked decision.

All of this is kept in Forge storage (Forge SQL) inside your Atlassian site's app environment.

## What WARRANT writes to Jira
Labels (`warrant-stale`, `warrant-blocked`), comments explaining a change, and an issue property used for JQL search. This happens only on issues tracked as decisions.

## What WARRANT does not do
- It doesn't sell, share or transfer data to third parties.
- It doesn't send data outside Atlassian.
- It doesn't use the data to train AI models. The Rovo agent uses Atlassian's own Rovo service.

## Retention and deletion
Data stays until you stop tracking a decision, remove the sample program, or uninstall the app. Uninstalling removes the app's Forge storage according to Atlassian's platform policy.

## Contact
[support contact, as given on the installation page]
