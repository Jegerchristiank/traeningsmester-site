"""Offline picture edit at 24fps in two individually framed aspect ratios.

Requires ffmpeg, numpy, opencv-python-headless, Pillow and fonttools[woff] on macOS (Menlo font).
Run the controlled UI capture and unpack the existing phone master first; see
marketing/launch/source/bench-film/README.md. Generated intermediate JPEG frames
and rendered output belong in a build directory, never in version control.
"""

from pathlib import Path
import cv2 as cv, numpy as np, subprocess, json, importlib.util, sys
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFont
import argparse

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "marketing/launch/source/bench-film"
sys.dont_write_bytecode = True
sys.path.insert(0, str(ART))
from timeline import EDIT_FRAMES, FPS, edit_time, picture_time

parser = argparse.ArgumentParser(
    description="Render the photographic product film from the three approved public source clips."
)
parser.add_argument("--grip", type=Path, required=True, help="Pexels5320004 original")
parser.add_argument("--press", type=Path, required=True, help="Pexels5320001 original")
parser.add_argument("--chalk", type=Path, required=True, help="Pexels31794153 original")
parser.add_argument(
    "--bench", type=Path, required=True, help="Directory from media-unpack-bench.py"
)
parser.add_argument("--output", type=Path, default=ROOT / "output/bench-film")
parser.add_argument(
    "--format", choices=["both", "landscape", "portrait"], default="both"
)
parser.add_argument("--preview-only", action="store_true")
parser.add_argument(
    "--font-dir",
    type=Path,
    help="Optional directory with CabinetGrotesk-800.otf and Satoshi-400.otf; otherwise existing WOFF2 files are decoded into output/fonts",
)
args = parser.parse_args()
P = args.output.resolve()
P.mkdir(parents=True, exist_ok=True)
BENCH = args.bench.resolve()
FONT_DIR = args.font_dir.resolve() if args.font_dir else P / "fonts"
if not args.font_dir:
    from fontTools.ttLib import TTFont

    FONT_DIR.mkdir(parents=True, exist_ok=True)
    for name in ["CabinetGrotesk-800", "Satoshi-400"]:
        face = TTFont(ROOT / "public/fonts" / (name + ".woff2"))
        face.flavor = None
        face.save(FONT_DIR / (name + ".otf"))
spec = importlib.util.spec_from_file_location(
    "cover", ROOT / "scripts/media-cover-motion.py"
)
cover = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cover)
cv.setNumThreads(3)
FONT = str(FONT_DIR / "Satoshi-400.otf")
BOLD = str(FONT_DIR / "CabinetGrotesk-800.otf")
EXAMPLE_NOTE = "Eksempeldata · rekonstrueret appvisning"


@lru_cache(maxsize=60)
def read(p):
    return cv.imread(str(p), cv.IMREAD_UNCHANGED)


def ease(a, b, t):
    return cover.ease(a, b, t)


def mix(a, b, x):
    return cover.mix(a, b, x)


def resize(a, w, h):
    return cv.resize(
        a,
        (round(w), round(h)),
        interpolation=cv.INTER_AREA if w < a.shape[1] else cv.INTER_CUBIC,
    )


def crop(a, box):
    x, y, w, h = map(round, box)
    return a[y : y + h, x : x + w]


def fit(a, size, cx=0.5, cy=0.5):
    w, h = size
    sc = max(w / a.shape[1], h / a.shape[0])
    return cover.photograph(
        a,
        cover.camera(sc, (a.shape[1] * cx, a.shape[0] * cy), (w * 0.5, h * 0.5)),
        size,
    )


def paste(bg, fg, x, y, alpha=1):
    x, y = round(x), round(y)
    h, w = fg.shape[:2]
    x0, y0 = max(0, x), max(0, y)
    x1, y1 = min(bg.shape[1], x + w), min(bg.shape[0], y + h)
    if x1 <= x0 or y1 <= y0:
        return bg
    part = fg[y0 - y : y1 - y, x0 - x : x1 - x]
    mask = (part[:, :, 3:4] / 255 if part.shape[2] == 4 else 1) * alpha
    bg[y0:y1, x0:x1] = bg[y0:y1, x0:x1] * (1 - mask) + part[:, :, :3] * mask
    return bg


@lru_cache(maxsize=12)
def ui(state):
    return read(P / "ui" / f"{state}.png")[:, :, :3]


G = np.float32(json.loads((BENCH / "glyph-quad.json").read_text())["glass_quad"])
H = cv.getPerspectiveTransform(
    np.float32([[0, 0], [1206, 0], [1206, 2622], [0, 2622]]), G
)
GEOMETRY = json.loads((P / "ui/geometry.json").read_text())


def project_rect(left, top, right, bottom):
    corners = 3 * np.float32([[[left, top], [right, top], [right, bottom], [left, bottom]]])
    return cv.perspectiveTransform(corners, H)[0]


def rect_on_glass(rect):
    x, y, w, h = (rect[key] for key in ("x", "y", "w", "h"))
    return project_rect(x, y, x + w, y + h)


GLYPH = project_rect(*GEOMETRY["weightGlyph"])
ACTION = rect_on_glass(GEOMETRY["action"]).mean(axis=0)
PROGRAM_FOCUS = np.concatenate([rect_on_glass(rect) for rect in GEOMETRY["programFocus"]])
SET_FOCUS = np.concatenate([rect_on_glass(GEOMETRY[key]) for key in ("prev", "row")])
HISTORY_FOCUS = np.concatenate([rect_on_glass(rect) for rect in GEOMETRY["historyFocus"]])
PROGRAM_START, CHALK_START = 4.58, 6.0
PUSH_START, PUSH_END = 10.46, 11.62
SAVE_START, SAVED = 17.46, 18.0


@lru_cache(maxsize=6)
def phone(state):
    base = read(BENCH / "before.webp").copy()
    s = ui(state).astype(np.float32) * np.float32([0.91, 0.94, 0.94]) + np.float32(
        [5, 4, 2]
    )
    s = np.clip(s, 0, 255).astype("uint8")
    mask = np.zeros((2622, 1206), dtype=np.uint8)
    cv.rectangle(mask, (65, 0), (1140, 2622), 255, -1)
    cv.rectangle(mask, (0, 65), (1206, 2557), 255, -1)
    for cx, cy in [(65, 65), (1140, 65), (65, 2557), (1140, 2557)]:
        cv.circle(mask, (cx, cy), 65, 255, -1)
    # Perspective downsampling needs a supersampled intermediate to preserve thin native rules.
    scale = 3
    large = cv.resize(base, None, fx=scale, fy=scale, interpolation=cv.INTER_CUBIC)
    hs = cv.getPerspectiveTransform(
        np.float32([[0, 0], [1206, 0], [1206, 2622], [0, 2622]]), G * scale
    )
    m = (
        cv.warpPerspective(mask, hs, large.shape[1::-1], flags=cv.INTER_LINEAR)[
            :, :, None
        ]
        / 255
    )
    warped = cv.warpPerspective(s, hs, large.shape[1::-1], flags=cv.INTER_LINEAR)
    return np.uint8(large * (1 - m) + warped * m)


def decode():
    from concurrent.futures import ThreadPoolExecutor

    def one(pair):
        name, f = pair
        dest = P / "decoded" / name
        dest.mkdir(parents=True, exist_ok=True)
        if not (dest / "000.jpg").exists():
            subprocess.run(
                [
                    "ffmpeg",
                    "-hide_banner",
                    "-loglevel",
                    "error",
                    "-y",
                    "-threads",
                    "2",
                    "-i",
                    f,
                    "-an",
                    "-vf",
                    f"fps={FPS},scale=1600:900:flags=lanczos",
                    "-q:v",
                    "3",
                    "-start_number",
                    "0",
                    str(dest / "%03d.jpg"),
                ],
                check=True,
            )

    with ThreadPoolExecutor(max_workers=3) as ex:
        list(
            ex.map(
                one,
                [
                    ("grip", str(args.grip)),
                    ("press", str(args.press)),
                    ("chalk", str(args.chalk)),
                ],
            )
        )


@lru_cache(maxsize=12)
def shot(name, frame):
    return read(P / "decoded" / name / f"{frame:03d}.jpg")


def source(name, sec):
    return shot(name, max(0, round(sec * FPS)))


def text(im, lines, xy, size, color="white", bold=False, lineheight=1.12, stroke=0):
    p = Image.fromarray(cv.cvtColor(im, cv.COLOR_BGR2RGB))
    d = ImageDraw.Draw(p)
    font = ImageFont.truetype(BOLD if bold else FONT, size)
    for n, line in enumerate(lines.split("\n")):
        d.text(
            (xy[0], xy[1] + n * size * lineheight),
            line,
            font=font,
            fill=color,
            stroke_width=stroke,
            stroke_fill="#15181d",
        )
    return cv.cvtColor(np.array(p), cv.COLOR_RGB2BGR)


def dark(im, amount=0.25):
    return np.uint8(im * (1 - amount))


def portrait_context(width, title=None):
    # Allocate separate picture space instead of masking text on the glass.
    band = np.full((128 if title else 80, width, 3), (25, 26, 20), np.uint8)
    if title:
        band = text(band, title, (32, 12), 44, bold=True)
    return text(band, EXAMPLE_NOTE, (32, 75 if title else 20), 30, "#d5dfd9")


def reserve_context(frame, band, progress=1):
    height = round(band.shape[0] * progress)
    if not height:
        return frame
    # Translate at the existing camera scale so the set and history values
    # remain the same size after the band appears.
    return np.concatenate((band[-height:], frame[:-height]))


class Film:
    def __init__(self, mobile):
        self.mobile = mobile
        self.size = (720, 1280) if mobile else (1440, 810)
        self.w, self.h = self.size
        self.layout = cover.Composition(self.size, mobile, (1672, 941))
        self.powder = cover.Chalk(self.layout, GLYPH)
        self.set_detail = self.detail_camera(SET_FOCUS, 0.47, 3.25)
        if mobile:
            self.set_context = portrait_context(self.w)
            self.history_context = portrait_context(self.w, "Næste træning.")
            self.history_detail = self.portrait_history_camera()
        else:
            self.history_detail = self.wide_history_camera()
        program_camera = self.detail_camera(PROGRAM_FOCUS, 0.43 if mobile else 0.47, 1.93)
        program = self.phone_take("program", program_camera)
        self.program_take = reserve_context(program, self.set_context) if mobile else self.wide_note(program)

    def detail_camera(self, points, vertical_center, wide_scale):
        low, high = points.min(axis=0), points.max(axis=0)
        # Frame the actual values and controls with an edge margin. Keep the view
        # fixed on the glass while the row changes from active to saved.
        scale = min(self.w * 0.94 / (high[0] - low[0]), 3.40) if self.mobile else wide_scale
        return cover.camera(
            scale,
            (low + high) / 2,
            (self.w * (0.50 if self.mobile else 0.61), self.h * vertical_center),
        )

    def portrait_history_camera(self):
        points = np.concatenate([
            rect_on_glass(rect) for rect in GEOMETRY["historyPortraitFocus"]
        ])
        low, high = points.min(axis=0), points.max(axis=0)
        sheet_x = rect_on_glass(GEOMETRY["historyPortraitSheet"])[:, 0]
        left, right = min(low[0], sheet_x.min()), max(high[0], sheet_x.max())
        # reserve_context shifts the picture down by the band's height. Leave
        # room below the final text for the history cue at line:82%.
        top = 18
        bottom = 0.82 * self.h - self.history_context.shape[0] - 32
        scale = min((self.w - 64) / (right - left), (bottom - top) / (high[1] - low[1]))
        return cover.camera(scale, ((left + right) / 2, low[1]), (self.w / 2, top))

    def wide_history_camera(self):
        low, high = HISTORY_FOCUS.min(axis=0), HISTORY_FOCUS.max(axis=0)
        # Fit both dates and set counts above the native caption line (82%)
        # with room for the browser's controls at the bottom of the frame.
        top, bottom = 0.10 * self.h, 0.75 * self.h
        scale = min(2.94, (bottom - top) / (high[1] - low[1]))
        return cover.camera(scale, ((low[0] + high[0]) / 2, low[1]), (0.61 * self.w, top))

    def phot(self, name, sec):
        im = source(name, sec)
        im = cover.grade(im, "chalk" if name == "chalk" else "press")
        return fit(im, self.size, 0.46 if name == "grip" else 0.53, 0.51)

    def phone_take(self, state, cam):
        hi = cam.copy()
        hi[:, :2] /= 3
        return cover.photograph(phone(state), hi, self.size)

    def chalk_to_weight(self, t):
        phase = t - 6.5
        camera = self.layout.phone_camera(phase)
        if phase >= 3.96:
            return self.label_set(self.phone_take("before", self.set_camera(t)), t)
        if phase < 3.45:
            # Source frame 16 is the first contact. Catch up with the cover's
            # source phase before its dust gathers into a fully formed number.
            seconds = np.interp(
                phase, [-0.5, 0.25, 1.5, 3.45],
                [0.18, 16 / FPS, 0.81 + 0.73 * 1.5, 0.81 + 0.73 * 3.45],
            )
            chalk = self.layout.camera_take(
                cover.grade(source("chalk", seconds), "chalk"), self.layout.chalk_camera
            )
            frame = chalk
            if phase > 2.76:
                frame = mix(chalk, self.phone_take("empty", camera), ease(2.76, 3.45, phase))
        else:
            frame = self.phone_take("empty", camera)
        frame = self.powder.paint(frame, self.layout, phase)
        if phase >= 3.42:
            frame = mix(frame, self.phone_take("before", camera), ease(3.42, 3.96, phase))
        if not self.mobile and phase > 3.45:
            frame = mix(frame, self.wide_note(frame), ease(3.45, 3.75, phase))
        return frame

    def set_camera(self, t):
        initial = self.layout.phone_camera(t - 6.5)
        p = ease(PUSH_START, PUSH_END, t)
        return initial * (1 - p) + self.set_detail * p

    def label_set(self, frame, t):
        if self.mobile:
            return reserve_context(frame, self.set_context, ease(PUSH_START, PUSH_END, t))
        return self.wide_note(frame)

    def wide_note(self, frame):
        return text(
            frame,
            EXAMPLE_NOTE,
            (34, 26),
            20,
            "#f6f5f1",
            stroke=2,
        )

    def timer(self, frame, t):
        rem = 120 - int(t - SAVED)
        label = f"{rem // 60:02d}:{rem % 60:02d}"
        x, y = (55, 775) if self.mobile else (110, 455)
        size = 116 if self.mobile else 126
        p = Image.fromarray(cv.cvtColor(frame, cv.COLOR_BGR2RGB))
        d = ImageDraw.Draw(p)
        font = ImageFont.truetype("/System/Library/Fonts/Menlo.ttc", size, index=1)
        d.text((x, y), label, font=font, fill="#f6f5f1")
        frame = cv.cvtColor(np.array(p), cv.COLOR_RGB2BGR)
        return text(
            frame,
            "Pausetid mellem sæt",
            (x, y - 35),
            26 if self.mobile else 28,
            "#f6f5f1",
        )

    def frame(self, t):
        mobile = self.mobile
        w, h = self.size
        if t < PROGRAM_START:
            out = (
                self.phot("grip", 1.0 + t) if t < 3 else self.phot("press", 9.5 + t - 3)
            )
            if 0.45 < t < 3:
                layer = dark(out, 0.12)
                layer = text(
                    layer,
                    "Hvad løftede\njeg sidst?",
                    (45, 850) if mobile else (65, 500),
                    62 if mobile else 66,
                    bold=True,
                )
                out = mix(out, layer, ease(0.45, 0.8, t) * (1 - ease(2.65, 3, t)))
            return out
        if t < CHALK_START:
            return self.program_take
        if t < 11:
            return self.chalk_to_weight(t)
        if t < 19.65:
            state = (
                "before"
                if t < SAVE_START
                else "pending"
                if t < SAVED
                else "rest-" + str(120 - int(t - SAVED))
            )
            cam = self.set_camera(t)
            out = self.phone_take(state, cam)
            if SAVE_START - 0.24 < t < SAVE_START + 0.26:
                point = cam @ np.r_[ACTION, 1]
                r = 18 * cam[0, 0] + 12 * ease(SAVE_START - 0.24, SAVE_START + 0.26, t)
                overlay = out.copy()
                cv.circle(
                    overlay,
                    tuple(np.round(point).astype(int)),
                    round(r),
                    (245, 225, 185),
                    3,
                    cv.LINE_AA,
                )
                out = mix(out, overlay, 0.62 * (1 - ease(SAVE_START, SAVE_START + 0.26, t)))
            return self.label_set(out, t)
        if t < 28:
            out = self.phot("chalk", 14.0 + max(0, t - 20.2) * 0.76)
            # An editorial iris originates exactly at the persisted green completion mark.
            if t < 20.55:
                cam = self.set_camera(19.65)
                cx, cy = cam @ np.r_[ACTION, 1]
                old = self.phone_take("rest-119", cam)
                if mobile:
                    old = reserve_context(old, self.set_context)
                    cy += self.set_context.shape[0]
                p = ease(19.65, 20.55, t)
                r = 16 * cam[0, 0] + (max(w, h) * 1.55) * p
                yy, xx = np.mgrid[:h, :w]
                dist = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
                mask = np.clip((r - dist) / 3, 0, 1)[:, :, None]
                out = np.uint8(old * (1 - mask) + out * mask)
                cv.circle(
                    out, (round(cx), round(cy)), round(r), (95, 174, 125), 3, cv.LINE_AA
                )
            if t > 20.1:
                layer = self.timer(dark(out, 0.16), t)
                out = mix(out, layer, ease(20.1, 20.65, t))
            return out
        if t < 34:
            out = self.phone_take("history", self.history_detail)
            if mobile:
                return reserve_context(out, self.history_context)
            return text(
                self.wide_note(out),
                "Næste\ntræning.",
                (65, 180),
                72,
                bold=True,
            )
        # A fresh, uninterrupted photographic closing take; no simulated web controls.
        out = dark(self.phot("press", 18.2 + (t - 34)), 0.43)
        logo = read(ROOT / "public/brand/tm-logo.png")
        size = 96 if mobile else 112
        logo = resize(logo, size, size)
        x, y = (44, 170) if mobile else (65, 100)
        out = paste(out, logo, x, y)
        out = text(
            out,
            "Træningsmester",
            (x + size + 18, y + size * 0.31),
            34 if mobile else 38,
            bold=True,
        )
        out = text(
            out,
            "Få besked\nom adgang.",
            (44, 520) if mobile else (65, 285),
            66 if mobile else 82,
            bold=True,
        )
        out = text(
            out,
            "traeningsmester.dk",
            (44, 750) if mobile else (65, 510),
            32 if mobile else 36,
        )
        out = text(
            out,
            "Træningsmester er under udvikling.",
            (44, 820) if mobile else (65, 578),
            23 if mobile else 25,
        )
        return out

    def preview(self):
        times = [5.6, 10.48, 12.8, 17.73, 27.8, 30.4]
        frames = []
        for t in times:
            im = self.frame(t)
            seconds = edit_time(t)
            cv.imwrite(str(P / f"preview-{self.mobile}-{seconds:.2f}.jpg"), im)
            small = resize(im, 360, 640 if self.mobile else 203)
            small = cv.copyMakeBorder(
                small, 0, 28, 0, 0, cv.BORDER_CONSTANT, value=(25, 25, 25)
            )
            small = text(small, f"{seconds:04.1f}s", (10, small.shape[0] - 24), 16)
            frames.append(small)
        contact = np.vstack([np.hstack(frames[:3]), np.hstack(frames[3:])])
        cv.imwrite(
            str(
                P / ("contact-portrait.jpg" if self.mobile else "contact-landscape.jpg")
            ),
            contact,
        )

    def render(self):
        dest = P / (
            "bench-film-portrait-silent.mp4"
            if self.mobile
            else "bench-film-landscape-silent.mp4"
        )
        w, h = self.size
        proc = subprocess.Popen(
            [
                "ffmpeg",
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-f",
                "rawvideo",
                "-pixel_format",
                "bgr24",
                "-video_size",
                f"{w}x{h}",
                "-framerate",
                str(FPS),
                "-i",
                "-",
                "-an",
                "-c:v",
                "libx264",
                "-preset",
                "fast",
                "-crf",
                "20",
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
                str(dest),
            ],
            stdin=subprocess.PIPE,
        )
        for i in range(EDIT_FRAMES[-1]):
            proc.stdin.write(self.frame(picture_time(i)).tobytes())
            if i % 120 == 0:
                print(dest.name, i, flush=True)
        proc.stdin.close()
        assert proc.wait() == 0
        print("DONE", dest, flush=True)


if __name__ == "__main__":
    decode()
    for mobile in (
        [False, True] if args.format == "both" else [args.format == "portrait"]
    ):
        film = Film(mobile)
        film.preview()
        if not args.preview_only:
            film.render()
