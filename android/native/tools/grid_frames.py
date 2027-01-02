"""Measure only the isolated grid fixture. Optional FrameTimeline stays in memory."""
import argparse
from collections import Counter
import csv
import io
import os
import statistics
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor

APP = "app.tastelog.mobile.benchmark"


def adb(*args):
    return subprocess.check_output([opts.adb, "-s", opts.serial, *args], timeout=15).decode().strip()


def require_fixture():
    windows = adb("shell", "dumpsys", "window", "displays")
    if not any("mCurrentFocus=" in line and APP + "/" in line and "GridBenchmarkActivity" in line
               for line in windows.splitlines()):
        raise RuntimeError("Leave the isolated benchmark in the foreground")


def swipe(back=False):
    require_fixture()
    x = int(width * .55)
    top, bottom = int(height * .32), int(height * .75)
    start, end, duration = (top, bottom, 135) if back else (bottom, top, 435)
    adb("shell", "input", "swipe", str(x), str(start), str(x), str(end), str(duration))
    time.sleep(1.4 if back else .755)


def frames():
    dump = adb("shell", "dumpsys", "gfxinfo", APP, "framestats").splitlines()
    cols = next(line for line in dump if line.startswith("Flags,")).rstrip(",").split(",")
    rows = csv.DictReader((line for line in dump if line.startswith("0,")), fieldnames=cols)
    return [r for r in rows if 0 < int(r["FrameCompleted"]) - int(r["IntendedVsync"]) < 2_000_000_000]


def timeline():
    # Only SurfaceFlinger frame timings. No screenshots, input, application logs or call stacks.
    config = b"""buffers { size_kb: 4096 fill_policy: RING_BUFFER }
data_sources { config { name: "android.surfaceflinger.frametimeline" } }
duration_ms: 6500
"""
    return subprocess.run([opts.adb, "-s", opts.serial, "shell", "-T", "perfetto", "--txt",
                           "-c", "-", "-o", "-"], input=config, stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE, check=True, timeout=14).stdout


def analyze(data):
    # Windows adb shell sometimes expands every LF in the binary stream to CRLF.
    if os.name == "nt" and data.startswith(b"\r\n"):
        data = data.replace(b"\r\n", b"\n")
    from perfetto.trace_processor import TraceProcessor
    pid = int(adb("shell", "pidof", APP))
    with TraceProcessor(trace=io.BytesIO(data)) as proc:
        query = f"""SELECT a.surface_frame_token AS token,a.jank_type AS jank,
                   a.present_type AS present, a.on_time_finish AS timely
                   FROM actual_frame_timeline_slice a JOIN process p ON p.upid=a.upid
                   WHERE p.pid={pid} AND a.dur > 0"""
        results = list(proc.query(query))
        if not results:
            raise RuntimeError("No matching benchmark frames in local trace")
        print("Matched app timeline frames", len(results))
        print("All app frames", Counter((r.jank,r.present,r.timely) for r in results))
        matched = [r for r in results if r.token in first_ids]
        if not matched:
            raise RuntimeError("No opening frame IDs in trace")
        print("Opening frames", Counter((r.jank, r.present, r.timely) for r in matched))


def elapsed(r, metric):
    return (int(r[metric]) - int(r["IntendedVsync"])) / 1e6


def late(r):
    return int(r["FrameCompleted"]) > int(r["FrameDeadline"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--adb", default="adb")
    parser.add_argument("--serial", required=True)
    parser.add_argument("--rounds", type=int, choices=range(1, 11), default=4)
    parser.add_argument("--trace", action="store_true", help="Measure SurfaceFlinger timings once with local Perfetto")
    opts = parser.parse_args()
    width, height = map(int, adb("shell", "wm", "size").splitlines()[-1].split(":")[-1].split("x"))
    if width >= height:
        raise RuntimeError("Use portrait orientation")
    require_fixture()
    if "Offline scrolling test" not in adb("exec-out", "uiautomator", "dump", "/dev/tty"):
        raise RuntimeError("Expected the 1,300-title test fixture")
    swipe(back=True)
    samples, starts, early, first_ids = [], [], [], set()
    presentation_gaps, second_frames = [], []
    with ThreadPoolExecutor(max_workers=1) as pool:
        for index in range(opts.rounds):
            last = max(int(r["FrameTimelineVsyncId"]) for r in frames())
            trace = None
            if opts.trace and index == 0:
                trace = pool.submit(timeline)
                time.sleep(.6)
            for _ in range(3):
                swipe()
                rows = frames()
                if not any(int(r["FrameTimelineVsyncId"]) == last for r in rows):
                    raise RuntimeError("Frame history rolled over during a gesture")
                rows = [r for r in rows if int(r["FrameTimelineVsyncId"]) > last]
                if len(rows) < 5:
                    raise RuntimeError("Insufficient motion frames")
                last = int(rows[-1]["FrameTimelineVsyncId"])
                samples.extend(rows)
                early.extend(rows[:5])
                starts.append(rows[0])
                # The first application frame can precede motion. Track subsequent
                # presentation cadence separately from the rendering deadline.
                second_frames.append(rows[1])
                for before, after in zip(rows[:4], rows[1:5]):
                    gap = (int(after["DisplayPresentTime"]) - int(before["DisplayPresentTime"])) / 1e6
                    if 0 < gap < 500:
                        presentation_gaps.append(gap)
                first_ids.add(int(rows[0]["FrameTimelineVsyncId"]))
                print("Start", len(starts), " / deadline, submit, GPU, end, second (ms)",
                      *(round(elapsed(rows[0], m), 2) for m in ("FrameDeadline","CommandSubmissionCompleted","GpuCompleted","FrameCompleted")),
                      round(elapsed(rows[1], "FrameCompleted"),2), "frames",len(rows),flush=True)
            if trace:
                analyze(trace.result())
                del trace
            swipe(back=True)
    if presentation_gaps:
        print("Opening presentation intervals", len(presentation_gaps), "median ms",
              round(statistics.median(presentation_gaps), 2), "max ms", round(max(presentation_gaps),2),
              "over 12.5ms",sum(gap > 12.5 for gap in presentation_gaps))
    for label, group in [("First", starts), ("Second", second_frames), ("First five", early), ("Total", samples)]:
        print(label, sum(map(late,group)), "late of", len(group), "median",
              round(statistics.median(elapsed(r,"FrameCompleted") for r in group),2))
