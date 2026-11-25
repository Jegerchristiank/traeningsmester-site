"""Mix the scored double bass, synchronised hand recordings and approved Danish narration."""

import argparse
import subprocess
import sys
from pathlib import Path

import numpy as np
import pyloudnorm as loudness
import soundfile as sf
from scipy.signal import resample_poly

RATE = 48_000
SOURCE = Path(__file__).resolve().parent
sys.path.insert(0, str(SOURCE.parent))
from timeline import DURATION, SOURCE_DURATION, edit_time

FRAMES = round(DURATION * RATE)
DIALOGUE = SOURCE / "dialogue-source.da.vtt"
# Display copy stays tied to the original spoken phrase and interval.
DISPLAY_TEXT = {
    "3": "Sidst var det 60 kg.\n8 gentagelser.",
    "4": "I dag er det 62,5 kg.",
    "7": "Næste gang åbner jeg Tidligere.\nDer står dagens sæt.",
}
PRODUCT_CUES = {"3", "4", "5", "7"}


def write_stem(path, wave):
    sf.write(path, wave, RATE, subtype="PCM_24")
    # Master the same 24-bit samples that an editor receives.
    return sf.read(path, dtype="float64")[0]


def cue_seconds(stamp):
    hours, minutes, seconds = stamp.split(":")
    return int(hours) * 3600 + int(minutes) * 60 + float(seconds)


def timestamp(seconds):
    whole, millis = divmod(round(seconds * 1000), 1000)
    minutes, second = divmod(whole, 60)
    hours, minute = divmod(minutes, 60)
    return f"{hours:02d}:{minute:02d}:{second:02d}.{millis:03d}"


def edit_dialogue(voice):
    edited = np.zeros(FRAMES, dtype=np.float64)
    captions = ["WEBVTT"]
    intervals = []
    for cue in DIALOGUE.read_text(encoding="utf-8").strip().split("\n\n")[1:]:
        identifier, timing, phrase = cue.split("\n", 2)
        start, end = map(cue_seconds, timing.split(" --> "))
        new_start, new_end = edit_time(start), edit_time(end)
        if abs((new_end - new_start) - (end - start)) > 0.000001:
            raise ValueError(f"The picture edit changes the pace of dialogue at {timing}")

        # Keep the original whisper tails and pace with a short fade in silence.
        pad = round(0.02 * RATE)
        fade = round(0.006 * RATE)
        first, last = round(start * RATE) - pad, round(end * RATE) + pad
        dest = round(new_start * RATE) - pad
        take = voice[first:last].copy()
        take[:fade] *= np.linspace(0, 1, fade)
        take[-fade:] *= np.linspace(1, 0, fade)
        edited[dest:dest + len(take)] += take
        # The detail shots leave a lower strip free of the values in both crops.
        position = " line:82%" if identifier in PRODUCT_CUES else ""
        captions.append(
            f"{identifier}\n{timestamp(new_start)} --> {timestamp(new_end)}{position}\n"
            f"{DISPLAY_TEXT.get(identifier, phrase)}"
        )
        intervals.append((new_start, new_end))
    return edited, "\n\n".join(captions) + "\n", intervals


def dialogue_fader(intervals):
    # Ride whole lines. Short gaps between words should not make the bass surge.
    clock = np.arange(FRAMES // (RATE // 100) + 1) / 100
    speech = np.zeros_like(clock)
    for start, end in intervals:
        entrance = np.clip((clock - (start - 0.22)) / 0.22, 0, 1)
        release = np.clip(((end + 0.59) - clock) / 0.46, 0, 1)
        ramp = np.minimum(entrance, release)
        speech = np.maximum(speech, ramp * ramp * (3 - 2 * ramp))
    # Release gently to the scored level in the spaces between the eight lines.
    gain = 10 ** ((-3.8 * speech) / 20)
    return np.interp(np.arange(FRAMES) / (RATE / 100), np.arange(len(gain)), gain)


def master(stereo):
    meter = loudness.Meter(RATE)
    gain = 10 ** ((-17.3 - meter.integrated_loudness(stereo)) / 20)
    stereo *= gain
    true_peak = max(np.max(np.abs(resample_poly(channel, 4, 1))) for channel in stereo.T)
    if 20 * np.log10(true_peak) <= -1.8:
        return stereo

    limit = 10 ** (-1.85 / 20)
    filters = (
        f"aresample={RATE * 4},alimiter=limit={limit}:attack=5:release=75:level=0:latency=1,"
        f"aresample={RATE},apad=whole_len={FRAMES},atrim=end_sample={FRAMES}"
    )
    process = subprocess.run(
        [
            "ffmpeg", "-hide_banner", "-loglevel", "error",
            "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "pipe:0",
            "-af", filters, "-f", "f32le", "pipe:1",
        ],
        input=stereo.astype("float32").tobytes(),
        stdout=subprocess.PIPE,
        check=True,
    )
    return np.frombuffer(process.stdout, dtype=np.float32).reshape(-1, 2)


def write_mix(output, music, foley):
    output.mkdir(exist_ok=True, parents=True)
    voice, sample_rate = sf.read(SOURCE / "speak.da.flac", dtype="float64")
    if sample_rate != RATE or voice.shape != (round(SOURCE_DURATION * RATE),):
        raise ValueError(f"Expected {SOURCE_DURATION:g} seconds of mono narration at 48 kHz.")
    if music.shape != (FRAMES, 2) or foley.shape != (FRAMES, 2):
        raise ValueError("The music and foley must start on frame zero and span the picture in stereo.")

    music = write_stem(output / "music.wav", music * 10 ** (-1.8 / 20))
    foley = write_stem(output / "foley.wav", foley * 10 ** (1.0 / 20))
    voice, captions, intervals = edit_dialogue(voice)
    (output / "baenkpres-da.vtt").write_text(captions, encoding="utf-8")
    write_stem(output / "voice.wav", voice)
    fader = dialogue_fader(intervals)
    music = write_stem(output / "music-ducked.wav", music * fader[:, None])
    voice_stereo = np.column_stack((voice, voice)) * 0.70710678
    mix = output / "mix.wav"
    sf.write(mix, master(voice_stereo + music + foley), RATE, subtype="PCM_24")
    subprocess.run(
        [
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(mix),
            "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(output / "mix.m4a"),
        ],
        check=True,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Directory for the stems and final mix")
    from foley import render_foley
    from music import render_music

    write_mix(
        parser.parse_args().output,
        render_music(duration=DURATION, edit_time=edit_time),
        render_foley(duration=DURATION, edit_time=edit_time),
    )
