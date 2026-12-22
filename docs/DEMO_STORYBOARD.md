# Video script: WARRANT (target 4:30, hard limit under 5:00)

Recorded on the demo site, project **KLR "Kestrel Lunar Rover"**. Everything shown here was observed live on 22 Dec 2026 or is covered by unit tests (see `TEST_RESULTS.md`).
**Never show a wait longer than 2 s; cut it.** If an automatic re-check hasn't landed yet, click **Check now**.

**Cast (sample program):**
- KLR-10: Supplier commitment (HD-20 Rev C drive)
- KLR-11: Qualification campaign
- KLR-14: CDR milestone
- KLR-15: **ECO-042, adopt the Rev C drive** (decision 1)
- KLR-16: Proceed to qualification
- KLR-17: **Release flight purchase order** (strict)
- KLR-18: Present at CDR
- Confluence: **J3 Actuator Qualification Spec** (ENGS)

**Plain state names on screen:**
- Valid
- Changed but OK
- Needs review
- On hold
- Not signed
- Can't check

| Time | Shot | Voice-over |
|---|---|---|
| 0:00–0:12 | Black card: **"Approved."** Then fade to KLR-17 showing **Valid**, signed by Riddhi | "Every engineering program runs on sign-offs. But a sign-off is a snapshot, and the facts underneath it keep moving." |
| 0:12–0:35 | KLR-17 panel, "What this sign-off depends on": the Confluence spec check plus the decision it relies on (KLR-15), with live values | "This purchase order was approved on two facts: the actuator spec in Confluence says 500 thermal cycles, and the engineering change it relies on is still valid. WARRANT recorded both at the moment of sign-off." |
| 0:35–1:00 | **Moment 1.** Confluence: an engineer edits the spec page from **500 → 300** and publishes | "Today someone quietly edits the spec. No ticket, no meeting." |
| 1:00–1:25 | Back on KLR-17: **Needs review**. Reason: *"Text edited, changed: 'shall survive 300 thermal cycles…'"*. Label `warrant-stale`. A comment @mentioning the signer | "WARRANT notices. The sign-off now needs review, it shows exactly which sentence changed, and it tells the person who signed, by name, inside Jira." |
| 1:25–1:45 | Problem card: errors found at integration and test cost 21–78× more to fix (NASA cost-escalation study). Persona: chief engineers in hardware programs | "In hardware, a decision built on stale facts doesn't fail at the desk. It fails at integration, where it costs up to 78 times more to fix." |
| 1:45–2:15 | **Moment 2.** Rovo or an MCP agent updates the supplier due date (KLR-10) by +20 days, as asked. Cut to the tracker: KLR-15 **Needs review**; KLR-16, 17 and 18 **On hold**; the map lights up the chain | "Now an AI agent moves the supplier date, exactly as asked. Nobody touched the engineering change, but its buffer is gone, and WARRANT puts everything that relied on it on hold." |
| 2:15–2:35 | **Climax: the gate.** Try to move KLR-17 to Done. Jira refuses, with the reason | "Try to release the purchase order anyway. Jira itself says no. The gate sits in the workflow you already use." |
| 2:35–2:55 | Agent asks `warrant-check-before-act` on KLR-17 and gets *safe to proceed: no*, with reasons | "And agents can ask first. Through MCP, any agent checks whether a sign-off still holds before it acts." |
| 2:55–3:20 | Set the supplier date back. KLR-15 **still needs review**. The signer clicks **Sign off again with today's facts**; the chain turns valid; the old sign-off stays on record in History | "Fixing the date doesn't quietly restore the approval. A person looks again and signs off on today's facts. Human in the loop, not near it." |
| 3:20–3:45 | **Preview.** Supplier +7 days: only the strict purchase order is held. +21 days: the full chain. Banner: "Preview only, nothing in Jira changes" | "Before you change the plan, preview it. A one-week slip is absorbed; three weeks breaks the chain. Same engine, nothing written." |
| 3:45–4:05 | **Add a check** in one click: paste a Confluence link, or write a JQL count ("open NCRs on the actuator = 0") and see *"Finds 0 issues right now, this check would pass"* | "Checks are plain: a date gap, a JQL count, a field that must not change, a Confluence page, or another decision. Each is tested live as you write it." |
| 4:05–4:20 | Architecture card: Jira and Confluence events plus a 5-minute re-check → a deterministic engine → labels, comments, workflow gate and JQL property; Rovo agent and MCP tools. "Runs on Atlassian, no data leaves" | "Forge events, a deterministic engine, a native workflow gate, Rovo and MCP. Nothing leaves Atlassian." |
| 4:20–4:30 | Close: **"WARRANT: sign-offs that know when they've expired."** | |

## Before recording
- [ ] Reset the demo: **Remove sample**, then **Load sample program**. Recreate the Confluence check on KLR-17 and sign off.
  - Keys may change after a reset; update the cast list above.
- [ ] Put the spec page back to **500** *before* signing off, so the 500 → 300 edit is live on camera.
- [x] Gate added to KLR (all work types → Done) and verified live: Jira refused KLR-17 → Done with WARRANT's reason.
- [ ] Record the Rovo or MCP agent call on the same site. *Not yet verified live.*
- [ ] Use a 1080p browser at 110 % zoom. Burn in captions, use no music with lyrics, and show no email addresses.

## Honesty notes (what to say, and what not to)
- Confluence edits are caught by the **5-minute re-check**, or immediately by **Check now**. The instant Confluence event path did **not** fire in the live test. Don't say "instantly" for Confluence.
- Jira changes are event-driven. They usually arrive within seconds, and Jira can take up to about 3 minutes.
- GitHub evidence is built and unit-tested but **switched off** in the submitted build. Mention it only as "next".
