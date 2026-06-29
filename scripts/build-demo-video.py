#!/usr/bin/env python3
"""Build a cinematic (Ken Burns) walkthrough video from the demo screenshots.

Eases a smooth zoom in/out onto the key integrity signals in each screenshot,
then crossfades the scenes together. Source shots are 3200x2000, rendered through
a 2400x1500 work canvas (lanczos) and down to 1600x1000 so zooms stay crisp.
"""
import os
import subprocess
import tempfile

SHOTS = os.path.join(os.path.dirname(__file__), "..", "demo-artifacts", "screenshots")
OUT = os.path.join(os.path.dirname(__file__), "..", "demo-artifacts", "video", "integrity-walkthrough-cinematic.mp4")

FPS = 30
DUR = 4.0          # seconds per scene
T = 0.6            # crossfade duration
WORK = (2400, 1500)
FINAL = (1600, 1000)

# Each scene: file, focus point (fx, fy) as fraction of the image, zoom max, direction
# direction "in" eases from full frame into the focus; "out" starts tight and pulls back.
SCENES = [
    ("01-runs-list-all.png",            0.42, 0.22, 1.50, "in"),   # red "broke at step 6" chips
    ("02-runs-list-tampered-filter.png",0.42, 0.10, 1.55, "out"),  # the 3 tampered rows
    ("03-run-rail-peek.png",            0.90, 0.28, 1.62, "in"),   # rail: chain broke at step 6
    ("04-run-detail-verdict-timeline.png",0.30,0.22, 1.45, "out"), # verdict header + broken row
    ("05-verified-step-detail.png",     0.88, 0.30, 1.52, "in"),   # verified step inputs/outcomes
    ("06-broken-step-detail.png",       0.88, 0.26, 1.58, "out"),  # tampered verdict + causal link
    ("07-broken-step-raw-focus.png",    0.88, 0.42, 1.52, "in"),   # raw payload + red causal link
]


def z_expr(zmax, direction):
    D = int(round(DUR * FPS))
    t = f"(on/{D - 1})"
    ease = f"(3*pow({t},2)-2*pow({t},3))"  # smoothstep
    if direction == "in":
        return f"'1+({zmax}-1)*{ease}'"
    return f"'{zmax}-({zmax}-1)*{ease}'"


def scene_filter(zmax, fx, fy, direction):
    iw, ih = WORK
    z = z_expr(zmax, direction)
    x = f"'max(0,min({fx}*iw*zoom-ow/2,iw*zoom-ow))'"
    y = f"'max(0,min({fy}*ih*zoom-oh/2,ih*zoom-oh))'"
    return (
        f"scale={iw}:{ih}:flags=lanczos,"
        f"zoompan=d=1:fps={FPS}:s={iw}x{ih}:z={z}:x={x}:y={y},"
        f"scale={FINAL[0]}:{FINAL[1]}:flags=lanczos,setsar=1,format=yuv420p"
    )


def build_scene(scene, dst):
    fn, fx, fy, zmax, direction = scene
    src = os.path.join(SHOTS, fn)
    vf = scene_filter(zmax, fx, fy, direction)
    cmd = [
        "ffmpeg", "-y", "-loop", "1", "-framerate", str(FPS), "-t", str(DUR),
        "-i", src, "-vf", vf, "-c:v", "libx264", "-preset", "medium",
        "-crf", "19", "-pix_fmt", "yuv420p", dst,
    ]
    subprocess.run(cmd, check=True, capture_output=True)


def main():
    tmp = tempfile.mkdtemp()
    clips = []
    for i, scene in enumerate(SCENES):
        dst = os.path.join(tmp, f"scene_{i:02d}.mp4")
        print("building", scene[0])
        build_scene(scene, dst)
        clips.append(dst)

    # xfade chain
    inputs = []
    for c in clips:
        inputs += ["-i", c]

    n = len(clips)
    step = DUR - T
    parts = []
    prev = "[0:v]"
    for k in range(1, n):
        offset = round(k * step, 3)
        label = f"[x{k}]" if k < n - 1 else "[xf]"
        parts.append(
            f"{prev}[{k}:v]xfade=transition=fade:duration={T}:offset={offset}{label}"
        )
        prev = label
    total = round(n * DUR - (n - 1) * T, 3)
    filtergraph = ";".join(parts) + f";[xf]fade=t=in:st=0:d=0.5,fade=t=out:st={round(total-0.6,3)}:d=0.6[v]"

    cmd = ["ffmpeg", "-y"] + inputs + [
        "-filter_complex", filtergraph, "-map", "[v]",
        "-c:v", "libx264", "-preset", "slow", "-crf", "20",
        "-movflags", "+faststart", "-pix_fmt", "yuv420p", OUT,
    ]
    print("compositing", n, "scenes ->", total, "s")
    subprocess.run(cmd, check=True)
    print("wrote", OUT)


if __name__ == "__main__":
    main()
