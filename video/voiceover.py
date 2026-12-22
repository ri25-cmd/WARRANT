"""Generates the narration track for WARRANT-explainer.mp4 with Kokoro (local, open-source TTS).
Each line starts at a fixed time that matches its scene in explainer.html.
Usage: python voiceover.py <kokoro-dir> <out.wav>
"""
import sys, os
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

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
TOTAL = 101.0
VOICE, SPEED = "af_heart", 1.0

d, out = sys.argv[1], sys.argv[2]
k = Kokoro(os.path.join(d, "kokoro-v1.0.onnx"), os.path.join(d, "voices-v1.0.bin"))
sr = 24000
track = np.zeros(int(TOTAL * sr), dtype=np.float32)
for i, (start, text) in enumerate(LINES):
    audio, sr = k.create(text, voice=VOICE, speed=SPEED, lang="en-us")
    end = start + len(audio) / sr
    nxt = LINES[i + 1][0] if i + 1 < len(LINES) else TOTAL
    print(f"line {i+1}: {start:5.1f}s -> {end:5.1f}s (next at {nxt:5.1f}s){'  OVERLAP' if end > nxt - 0.2 else ''}")
    a = int(start * sr)
    track[a:a + len(audio)] += audio[: max(0, len(track) - a)]
peak = np.max(np.abs(track)) or 1
sf.write(out, (track / peak * 0.89).astype(np.float32), sr)
print("wrote", out)
