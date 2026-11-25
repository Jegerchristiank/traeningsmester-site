"""Map the original picture, score and dialogue into the 35-second edit."""

import numpy as np

FPS = 24

# Paired boundaries in picture frames. The slopes between them shorten the
# opening, chalk shot, set look, rest, history hold and end card respectively.
SOURCE_FRAMES = (0, 46, 108, 144, 256, 402, 426, 554, 668, 770, 816, 908, 960)
EDIT_FRAMES = (0, 46, 82, 118, 218, 364, 380, 508, 574, 676, 706, 798, 840)
DURATION = EDIT_FRAMES[-1] / FPS
SOURCE_DURATION = SOURCE_FRAMES[-1] / FPS


def picture_time(frame):
    return float(np.interp(frame, EDIT_FRAMES, SOURCE_FRAMES) / FPS)


def edit_time(seconds):
    return float(np.interp(seconds * FPS, SOURCE_FRAMES, EDIT_FRAMES) / FPS)
