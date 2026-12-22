"""Narration lines for the explainer (start second, text)."""
LINES = [
    (0.6,  "Approved. Every engineering program runs on sign-offs. But the facts underneath them keep moving."),
    (8.5,  "This purchase order was approved on four facts: a supplier date, a Confluence spec, a live search for open defects, and an earlier decision. WARRANT records each one at sign-off."),
    (20.2, "Then someone quietly edits the spec. No ticket. No meeting."),
    (24.3, "WARRANT notices. The sign-off now needs review. It quotes the sentence that changed, and tells the person who signed."),
    (35.6, "Now an AI agent moves the supplier date, exactly as asked. Nobody touched the engineering change, but its safety buffer is gone. WARRANT flags it, and puts everything that relied on it on hold."),
    (50.2, "In hardware, an error found at integration and test can cost up to seventy-eight times more to fix."),
    (57.8, "How it works. Every change in Jira or Confluence reaches a deterministic engine with one question: is every condition still true? The answer is written back into Jira, as a comment, a label, a workflow gate, and tools for AI agents. AI explains. The engine decides."),
    (79.3, "Try to release the purchase order anyway, and Jira itself refuses, and says why."),
    (85.4, "Fixing the facts never restores a sign-off on its own. A person reviews, and signs again, on today's facts."),
    (93.8, "WARRANT. Sign-offs that know when they've expired."),
]
