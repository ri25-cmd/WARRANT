"""Final cut: explainer story -> 'Live on our Jira site' card -> zoomed, captioned real footage -> closing card.
Usage: python edit.py <ffmpeg.exe> <kokoro-dir>
"""
import json, os, subprocess, sys
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

FF, KDIR = sys.argv[1], sys.argv[2]
V = os.path.dirname(os.path.abspath(__file__))
LIVE, OUT = os.path.join(V, "live"), os.path.join(V, "build")
os.makedirs(OUT, exist_ok=True)
GEORGIA = "C\\:/Windows/Fonts/georgia.ttf"
SEGOE = "C\\:/Windows/Fonts/segoeui.ttf"
BG, INK = "0xf7f5f0", "0x1f2a44"
FPS = 30

def run(args):
    r = subprocess.run([FF, "-hide_banner", "-loglevel", "error", "-y", *args])
    if r.returncode: raise SystemExit("ffmpeg failed: " + " ".join(args[:8]))

def txt(name, s):
    p = os.path.join(OUT, name + ".txt"); open(p, "w", encoding="utf8").write(s)
    return p.replace("\\", "/").replace(":", "\\:")

# (src, start, end, speed, crop w,h,x,y in source px, caption, narration)
SEGS = [
 ("raw1", 1.0, 8.0, 1.0, "FULL",
  "The Sign-off tracker, live on our Jira site",
  "This is WARRANT, live on our Jira site. One sign-off needs a fresh look. Everything else is unaffected."),
 ("raw1", 20.0, 30.0, 1.0, "FULL",
  "Preview a change first. Nothing in Jira is written.",
  "Before anyone changes the plan, preview it. Nothing in Jira is written."),
 ("raw1", 50.0, 64.0, 1.0, (1380, 776, 40, 250),
  "Supplier +20 days: ECO-042 needs review, everything after it goes on hold",
  "Move the supplier twenty days, and the map shows exactly what breaks: the engineering change needs review, and everything after it goes on hold."),
 ("raw1", 66.0, 78.0, 1.0, "FULL",
  "Every decision, its checks, and a full history",
  "Every decision shows its checks, who signed, and a full history of what changed and why."),
 ("raw2", 8.0, 30.0, 2.4, "FULL",
  "Ask Rovo, then choose the Warrant Officer agent",
  "Agents can ask too. Here, Rovo's Warrant Officer."),
 ("raw2", 30.0, 52.0, 1.6, (1280, 720, 640, 200),
  "The agent calls WARRANT's own tools: check before acting",
  "Is it safe to release the purchase order? The agent calls WARRANT's own tools, check before acting, and explain."),
 ("raw2", 52.0, 64.0, 1.0, (1280, 720, 640, 190),
  "\"Not safe to release KLR-17\", answered from the engine, not a guess",
  "Not safe. The spec changed since sign-off, and a person must re-approve. Answered from the engine, not a guess."),
 ("raw2", 84.0, 95.0, 1.0, "FULL",
  "The gate: \"WARRANT sign-off is valid\" on the Done transition",
  "And the gate lives in the Jira workflow itself. In our live test, Jira refused to release the purchase order."),
 ("raw2", 123.6, 129.5, 1.0, (1120, 630, 40, 330),
  "The signer is @mentioned, with the exact sentence that changed",
  "And the person who signed is told, by name, with the exact sentence that changed."),
]

def segment(i, s):
    src, a, b, sp, box, cap, _ = s
    if box == "FULL":   # below the browser bar, full width, on an ivory frame
        framing = f"crop=1880:905:20:112,scale=3840:-2:flags=lanczos,pad=3840:2160:0:(oh-ih)/2-60:color={BG}"
    else:
        w, h, x, y = box
        framing = f"crop={w}:{h}:{x}:{y},scale=3840:2160:flags=lanczos"
    dur = (b - a) / sp
    capf = txt(f"cap{i}", cap)
    vf = (f"setpts=(PTS-STARTPTS)/{sp},fps={FPS},{framing},"
          f"zoompan=z='min(1+0.00045*on,1.07)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1920x1080:fps={FPS},"
          f"drawtext=fontfile='{GEORGIA}':textfile='{capf}':fontsize=40:fontcolor={INK}:box=1:boxcolor={BG}@0.94:boxborderw=26:x=(w-tw)/2:y=h-120,"
          f"fade=t=in:st=0:d=0.35,fade=t=out:st={dur-0.35:.2f}:d=0.35,format=yuv420p")
    out = os.path.join(OUT, f"seg{i}.mp4")
    run(["-ss", str(a), "-t", str(b - a), "-i", os.path.join(LIVE, src + ".mp4"), "-an", "-vf", vf,
         "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-r", str(FPS), out])
    return out, dur

def card(name, title, sub, dur=3.2):
    t, u = txt(name + "t", title), txt(name + "s", sub)
    out = os.path.join(OUT, name + ".mp4")
    vf = (f"drawtext=fontfile='{GEORGIA}':textfile='{t}':fontsize=84:fontcolor={INK}:x=(w-tw)/2:y=(h/2)-90,"
          f"drawtext=fontfile='{SEGOE}':textfile='{u}':fontsize=28:fontcolor=0x6b7280:x=(w-tw)/2:y=(h/2)+30,"
          f"fade=t=in:st=0:d=0.5,fade=t=out:st={dur-0.5}:d=0.5,format=yuv420p")
    run(["-f", "lavfi", "-i", f"color=c={BG}:s=1920x1080:r={FPS}:d={dur}", "-vf", vf, "-c:v", "libx264", "-crf", "16", out])
    return out, dur

EXPL = os.path.join(V, "WARRANT-explainer.mp4")
STORY_END, CLOSE_START, TOTAL_EXPL = 92.4, 92.4, 101.0
story = os.path.join(OUT, "story.mp4"); close = os.path.join(OUT, "close.mp4")
run(["-i", EXPL, "-t", str(STORY_END), "-an", "-vf", f"fade=t=out:st={STORY_END-0.4}:d=0.4,format=yuv420p", "-c:v", "libx264", "-crf", "16", "-r", str(FPS), story])
run(["-ss", str(CLOSE_START), "-i", EXPL, "-an", "-vf", "fade=t=in:st=0:d=0.5,format=yuv420p", "-c:v", "libx264", "-crf", "16", "-r", str(FPS), close])

parts = [(story, STORY_END)]
parts.append(card("livecard", "Live on our Jira site", "Real footage · recorded 23 Dec 2026 · Kestrel Lunar Rover test project"))
seg_starts = []
for i, s in enumerate(SEGS):
    seg_starts.append(sum(d for _, d in parts))
    parts.append(segment(i, s))
close_at = sum(d for _, d in parts)
parts.append((close, TOTAL_EXPL - CLOSE_START))

lst = os.path.join(OUT, "list.txt")
open(lst, "w").write("".join(f"file '{p.replace(chr(92), '/')}'\n" for p, _ in parts))
video = os.path.join(OUT, "video.mp4")
run(["-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", video])
total = sum(d for _, d in parts)

# Narration: the explainer's own lines, then one line per live segment, then the closing line.
import importlib.util
spec = importlib.util.spec_from_file_location("vo", os.path.join(V, "voiceover_lines.py")); vo = importlib.util.module_from_spec(spec); spec.loader.exec_module(vo)
lines = [l for l in vo.LINES if l[0] < STORY_END]
lines.append((STORY_END + 0.4, "Now, the real thing."))
for st, s in zip(seg_starts, SEGS): lines.append((st + 0.5, s[6]))
lines.append((close_at + 1.2, "WARRANT. Sign-offs that know when they've expired."))
k = Kokoro(os.path.join(KDIR, "kokoro-v1.0.onnx"), os.path.join(KDIR, "voices-v1.0.bin"))
sr = 24000; track = np.zeros(int((total + 1) * sr), dtype=np.float32)
for i, (st, text) in enumerate(lines):
    audio, sr = k.create(text, voice="af_heart", speed=1.0, lang="en-us")
    end = st + len(audio) / sr; nxt = lines[i + 1][0] if i + 1 < len(lines) else total
    print(f"{st:6.1f} -> {end:6.1f} (next {nxt:6.1f}){'  OVERLAP' if end > nxt - 0.15 else ''}  {text[:50]}")
    a = int(st * sr); track[a:a + len(audio)] += audio[:max(0, len(track) - a)]
track = track / (np.max(np.abs(track)) or 1) * 0.89
wav = os.path.join(OUT, "narration.wav"); sf.write(wav, track, sr)
final = os.path.join(V, "WARRANT-demo-final.mp4")
run(["-i", video, "-i", wav, "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-shortest", "-movflags", "+faststart", final])
print(f"wrote {final}  ({total:.1f} s)")
