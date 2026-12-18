#!/usr/bin/env python3
"""Checks the files capture::MovieWriter makes, on a Windows machine with ffmpeg (CI).

usage: writer_check.py <vidlark-writer-test.exe> <vidlark-finish.exe>
"""
import array
import json
import os
import shutil
import subprocess
import sys
import tempfile


def probe(ffprobe, path):
    out = subprocess.run([ffprobe, "-v", "error", "-show_entries", "format=duration:stream=codec_type,codec_name,width,height",
                          "-of", "json", path], capture_output=True, text=True)
    if out.returncode != 0:
        return None
    data = json.loads(out.stdout)
    streams = {s["codec_type"]: s for s in data.get("streams", [])}
    return float(data["format"].get("duration", 0)), streams


def loud_starts(ffmpeg, path):
    """Where each loud stretch of a sound file begins, in seconds, to the nearest 10 ms."""
    out = subprocess.run([ffmpeg, "-v", "error", "-i", path, "-f", "s16le", "-ac", "1", "-ar", "48000", "-"], capture_output=True)
    if out.returncode != 0:
        return None
    samples = array.array("h")
    samples.frombytes(out.stdout[:len(out.stdout) // 2 * 2])
    if sys.byteorder == "big":
        samples.byteswap()
    starts, quiet_steps = [], 10
    for at in range(0, len(samples) - 479, 480):
        if max(abs(s) for s in samples[at:at + 480]) > 6000:
            if quiet_steps >= 10:  # loud after at least 100 ms that was not
                starts.append(at / 48000)
            quiet_steps = 0
        else:
            quiet_steps += 1
    return starts


def boxes(path):
    """The top-level MP4 boxes of a file, e.g. ftyp moov moof mdat moof mdat, to see how it was cut."""
    names = []
    try:
        with open(path, "rb") as f:
            size_total = os.path.getsize(path)
            at = 0
            while at + 8 <= size_total and len(names) < 40:
                f.seek(at)
                head = f.read(16)
                size = int.from_bytes(head[0:4], "big")
                kind = head[4:8].decode("latin-1")
                if size == 1:
                    size = int.from_bytes(head[8:16], "big")
                if size < 8:
                    names.append(f"{kind}(to end)")
                    break
                names.append(kind)
                at += size
            return f"{size_total} bytes: " + " ".join(names)
    except OSError as error:
        return str(error)


def main():
    writer, finisher = (os.path.abspath(p) for p in sys.argv[1:3])
    ffprobe = shutil.which("ffprobe") or sys.exit("ffprobe not found")
    ffmpeg = shutil.which("ffmpeg") or sys.exit("ffmpeg not found")
    root = tempfile.mkdtemp(prefix="vidlark-writer-")
    failures = []

    def check(what, ok, detail=""):
        print(("  ok    " if ok else "  FAIL  ") + what + (f"  ({detail})" if detail else ""))
        if not ok:
            failures.append(what)

    take = os.path.join(root, "2026-10-08 Writer test", "recording-1")
    os.makedirs(take)
    camera = os.path.join(take, "camera.mov")
    result = subprocess.run([writer, camera, "6"], capture_output=True, text=True)
    check("writer exits 0", result.returncode == 0, result.stderr.strip())
    info = probe(ffprobe, camera)
    check("camera.mov can be read", info is not None)
    if info:
        duration, streams = info
        check("camera.mov is 6 seconds long", abs(duration - 6) < 0.25, f"{duration:.3f} s")
        check("picture is H.264 1280x720", streams.get("video", {}).get("codec_name") == "h264"
              and streams["video"].get("width") == 1280 and streams["video"].get("height") == 720)
        check("sound is AAC", streams.get("audio", {}).get("codec_name") == "aac")

    crashed = os.path.join(root, "crashed.mov")
    result = subprocess.run([writer, crashed, "12", "--crash-after", "8"], capture_output=True, text=True)
    check("the crash run ends abruptly", result.returncode == 3, f"exit {result.returncode}")
    info = probe(ffprobe, crashed)
    check("a file cut off by a crash can still be read", info is not None, boxes(crashed))
    if info:
        duration, streams = info
        check("it keeps all but the last 2 seconds or so", duration >= 5.5, f"{duration:.3f} s of 8 s")

    mic = os.path.join(take, "mic-2.m4a")
    result = subprocess.run([writer, mic, "5", "--audio-only"], capture_output=True, text=True)
    info = probe(ffprobe, mic)
    check("mic-2.m4a is sound only, AAC, 5 seconds", info is not None and "video" not in info[1]
          and info[1].get("audio", {}).get("codec_name") == "aac" and abs(info[0] - 5) < 0.25,
          f"{info[0]:.3f} s" if info else result.stderr.strip())

    # Sound through placeSound and padSound, as a mic's file and the computer's sound are written: a first
    # burst half a second in, then a second one timed 2.5 s in that comes after silence written ahead of
    # the clock. Each burst has to be at its own time in the file, and the file runs to its end.
    placed = os.path.join(root, "placed.m4a")
    result = subprocess.run([writer, placed, "4", "--placed"], capture_output=True, text=True)
    check("the placed-sound run exits 0", result.returncode == 0, result.stderr.strip())
    info = probe(ffprobe, placed)
    starts = loud_starts(ffmpeg, placed) if info else None
    said = ", ".join(f"{s:.2f} s" for s in starts) if starts else "no loud sound found"
    check("placed sound runs to the end, 4 seconds", info is not None and abs(info[0] - 4) < 0.25,
          f"{info[0]:.3f} s" if info else "could not be read")
    check("a mic that starts late has its first sound at its own time (0.5 s), after silence",
          bool(starts) and abs(starts[0] - 0.5) < 0.08, said)
    check("sound that comes after silence written ahead of the clock is still at its own time (2.5 s)",
          bool(starts) and len(starts) == 2 and abs(starts[1] - 2.5) < 0.08, said)

    with open(os.path.join(take, "events.jsonl"), "w", encoding="utf-8") as out:
        out.write(json.dumps({"t": 0, "type": "start", "wall": "2026-10-08T09:30:00Z", "title": "Writer test", "screen": ""}) + "\n")
        out.write(json.dumps({"t": 5.9, "type": "stop"}) + "\n")
    os.remove(mic)  # a camera-only take
    result = subprocess.run([finisher, take, "--no-transcribe"], capture_output=True, text=True, encoding="utf-8")
    print(result.stdout.strip())
    check("vidlark-finish finishes a camera.mov the writer made", result.returncode == 0 and "DONE" in result.stdout,
          result.stdout.strip().splitlines()[-1] if result.stdout.strip() else result.stderr.strip())

    shutil.rmtree(root, ignore_errors=True)
    print(f"{len(failures)} failed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
