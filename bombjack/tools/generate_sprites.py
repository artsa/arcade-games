#!/usr/bin/env python3
"""One-off authoring tool: generates the initial pixel-art sprite sheets
(PNG) + frame/clip metadata (JSON) under public/sprites/.

This is NOT run by the app itself — see DESIGN.md and CONTRIBUTING.md for
the sprite sheet format and how to hand-edit or replace these with your
own art in any pixel-art tool.

Gameplay sprite frames are 32x32px with the art filling the frame
edge-to-edge (no padding); the initials-keyboard letter font uses a
deliberately coarser 16x16px grid so each glyph reads as visibly blocky
"8-bit" pixels once scaled up in CSS (see DESIGN.md §6.1).

This is original pixel art created for this project — not extracted from
or modeled on any real Bomb Jack game's assets — avoiding any
copyright/trademark concern with Tehkan/Tecmo's original.

Usage: python3 tools/generate_sprites.py
"""
import json
import math
import os

from PIL import Image, ImageDraw

FRAME = 32
FONT_FRAME = 16
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "public", "sprites")

INK = (14, 16, 24, 255)
SKIN = (255, 214, 173, 255)
SUIT_TEAL = (46, 189, 168, 255)
SUIT_TEAL_DARK = (28, 140, 124, 255)
SUIT_TEAL_LIGHT = (140, 232, 216, 255)
HELMET_GOLD = (255, 210, 63, 255)
HELMET_GOLD_DARK = (196, 154, 30, 255)
VISOR = (243, 248, 255, 255)
WHITE = (245, 248, 255, 255)

STRIDER_ORANGE = (232, 122, 58, 255)
STRIDER_ORANGE_DARK = (176, 82, 34, 255)
STRIDER_EYE = (255, 240, 200, 255)

FLYER_PURPLE = (150, 96, 214, 255)
FLYER_PURPLE_DARK = (104, 62, 160, 255)
FLYER_WING = (196, 156, 236, 255)

FROZEN_BLUE = (140, 200, 255, 255)
FROZEN_BLUE_DARK = (90, 150, 210, 255)

BOMB_BLACK = (30, 30, 38, 255)
BOMB_BLACK_LIGHT = (62, 62, 74, 255)
FLAME_BLUE_CORE = (200, 230, 255, 255)
FLAME_BLUE_MID = (90, 170, 255, 255)
FLAME_BLUE_OUTER = (40, 90, 200, 255)
FLAME_GOLD_CORE = (255, 250, 210, 255)
FLAME_GOLD_MID = (255, 210, 63, 255)
FLAME_GOLD_OUTER = (214, 140, 20, 255)

STONE = (120, 122, 138, 255)
STONE_DARK = (86, 88, 102, 255)
STONE_LIGHT = (162, 164, 178, 255)


def frame(size=FRAME):
    return Image.new("RGBA", (size, size), (0, 0, 0, 0))


def save_sheet(name, frames, clips, frame_w=FRAME, frame_h=FRAME):
    os.makedirs(OUT_DIR, exist_ok=True)
    columns = len(frames)
    sheet = Image.new("RGBA", (frame_w * columns, frame_h), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        sheet.paste(f, (i * frame_w, 0), f)
    sheet.save(os.path.join(OUT_DIR, f"{name}.png"))
    meta = {"frameWidth": frame_w, "frameHeight": frame_h, "clips": clips}
    with open(os.path.join(OUT_DIR, f"{name}.json"), "w") as fh:
        json.dump(meta, fh, indent=2)
        fh.write("\n")
    print(f"wrote {name}.png ({columns} frames) + {name}.json")


# ---------------------------------------------------------------- Jack ---

def draw_jack(facing, phase, squash=False, dying=False, dying_phase=0, win=False, win_phase=0):
    img = frame()
    d = ImageDraw.Draw(img)

    if dying:
        cx, cy = 16, 16
        spread = 3 + dying_phase * 5
        for i in range(10):
            angle = math.pi * 2 * i / 10
            r1, r2 = 3 + spread, 8 + spread
            x1, y1 = cx + math.cos(angle) * r1, cy + math.sin(angle) * r1
            x2, y2 = cx + math.cos(angle) * r2, cy + math.sin(angle) * r2
            d.line([(x1, y1), (x2, y2)], fill=SUIT_TEAL if dying_phase == 0 else INK, width=2)
        fade = max(0, 10 - dying_phase * 4)
        if fade > 0:
            d.ellipse([cx - fade, cy - fade, cx + fade, cy + fade], fill=SKIN, outline=INK)
        return img

    bob = 1 if phase == 1 else 0
    top = 3 + bob + (4 if squash else 0)
    bottom = 30 - (2 if squash else 0)
    mirror = facing == "left"

    leg_kick = 3 if phase else 0
    d.rectangle([10 - leg_kick, 24, 14 - leg_kick, bottom], fill=SUIT_TEAL_DARK, outline=INK)
    d.rectangle([18 + leg_kick, 24, 22 + leg_kick, bottom], fill=SUIT_TEAL_DARK, outline=INK)

    d.rounded_rectangle([6, top + 6, 26, 27], radius=7, fill=SUIT_TEAL, outline=INK)
    d.rounded_rectangle([9, top + 9, 23, 20], radius=5, fill=SUIT_TEAL_LIGHT)

    arm_up = win or squash
    arm_y2 = (top + 3) if arm_up else (top + 18)
    d.line([(6, top + 10), (2, arm_y2)], fill=SUIT_TEAL_DARK, width=4)
    d.line([(26, top + 10), (30, arm_y2)], fill=SUIT_TEAL_DARK, width=4)

    d.ellipse([4, top - 8, 28, top + 12], fill=SKIN, outline=INK)
    d.ellipse([4, top - 8, 28, top + 2], fill=HELMET_GOLD, outline=INK)
    d.rectangle([4, top - 1, 28, top + 3], fill=HELMET_GOLD_DARK)

    # Forward-facing visor with the pupil offset toward the facing side.
    d.rounded_rectangle([8, top + 1, 24, top + 8], radius=3, fill=VISOR, outline=INK)
    pupil_x = 18 if not mirror else 14
    d.ellipse([pupil_x - 2, top + 3, pupil_x + 1, top + 6], fill=INK)

    if win:
        d.point([(5, 4), (27, 6), (16, 2)], fill=WHITE)
        if win_phase:
            d.point([(3, 8), (29, 10)], fill=WHITE)

    return img


def build_jack():
    frames = [
        draw_jack("right", 0),                     # 0 idle-right
        draw_jack("right", 1),                      # 1 walk-right-a
        draw_jack("right", 2),                      # 2 walk-right-b
        draw_jack("right", 0, squash=True),         # 3 jump-right
        draw_jack("left", 0),                        # 4 idle-left
        draw_jack("left", 1),                        # 5 walk-left-a
        draw_jack("left", 2),                        # 6 walk-left-b
        draw_jack("left", 0, squash=True),           # 7 jump-left
        draw_jack("right", 0, dying=True, dying_phase=0),  # 8 dying-a
        draw_jack("right", 0, dying=True, dying_phase=1),  # 9 dying-b
        draw_jack("right", 0, win=True, win_phase=0),      # 10 win-pose-a
        draw_jack("right", 2, win=True, win_phase=1),      # 11 win-pose-b
    ]
    clips = {
        "idle-right": {"frames": [0], "fps": 1},
        "walk-right": {"frames": [0, 1, 0, 2], "fps": 7},
        "jump-right": {"frames": [3], "fps": 1},
        "idle-left": {"frames": [4], "fps": 1},
        "walk-left": {"frames": [4, 5, 4, 6], "fps": 7},
        "jump-left": {"frames": [7], "fps": 1},
        "dying": {"frames": [8, 9, 8, 9], "fps": 6},
        "win-pose": {"frames": [10, 11], "fps": 3},
    }
    return frames, clips


# --------------------------------------------------------------- Enemy ---

def draw_strider(phase, frozen=False):
    img = frame()
    d = ImageDraw.Draw(img)
    wobble = 2 if phase == 1 else -2 if phase == 2 else 0
    top, bottom = 5, 28
    color = FROZEN_BLUE if frozen else STRIDER_ORANGE
    color_dark = FROZEN_BLUE_DARK if frozen else STRIDER_ORANGE_DARK

    d.ellipse([7, bottom - 3, 14, bottom + 1], fill=color_dark, outline=INK)
    d.ellipse([18, bottom - 3, 25, bottom + 1], fill=color_dark, outline=INK)
    d.ellipse([3, top, 29, bottom], fill=color, outline=INK)
    d.ellipse([6 + wobble, top + 3, 26 + wobble, top + 15], fill=color_dark)
    d.ellipse([9, top + 6, 16, top + 13], fill=STRIDER_EYE, outline=INK)
    d.ellipse([16, top + 6, 23, top + 13], fill=STRIDER_EYE, outline=INK)
    if frozen:
        d.line([(11, top + 8), (13, top + 10)], fill=INK, width=1)
        d.line([(13, top + 8), (11, top + 10)], fill=INK, width=1)
        d.line([(18, top + 8), (20, top + 10)], fill=INK, width=1)
        d.line([(20, top + 8), (18, top + 10)], fill=INK, width=1)
    else:
        pupil_x = wobble // 2
        d.ellipse([11 + pupil_x, top + 8, 13 + pupil_x, top + 10], fill=INK)
        d.ellipse([18 + pupil_x, top + 8, 20 + pupil_x, top + 10], fill=INK)
    for sx in (8, 16, 24):
        d.polygon([(sx - 3, top + 2), (sx, top - 4), (sx + 3, top + 2)], fill=color_dark, outline=INK)
    return img


def draw_flyer(phase, frozen=False):
    img = frame()
    d = ImageDraw.Draw(img)
    flap = 6 if phase in (0, 2) else 0
    color = FROZEN_BLUE if frozen else FLYER_PURPLE
    color_dark = FROZEN_BLUE_DARK if frozen else FLYER_PURPLE_DARK
    wing = STRIDER_EYE if frozen else FLYER_WING

    cx, cy = 16, 16
    d.polygon([(cx - 14, cy - flap), (cx - 2, cy - 2), (cx - 2, cy + 6)], fill=wing, outline=INK)
    d.polygon([(cx + 14, cy - flap), (cx + 2, cy - 2), (cx + 2, cy + 6)], fill=wing, outline=INK)
    d.ellipse([cx - 9, cy - 8, cx + 9, cy + 9], fill=color, outline=INK)
    d.ellipse([cx - 5, cy - 5, cx + 1, cy + 1], fill=color_dark)
    d.ellipse([cx - 3, cy - 6, cx + 5, cy], fill=STRIDER_EYE, outline=INK)
    d.ellipse([cx, cy - 4, cx + 2, cy - 2], fill=INK)
    d.polygon([(cx + 8, cy - 1), (cx + 13, cy + 1), (cx + 8, cy + 3)], fill=HELMET_GOLD_DARK, outline=INK)
    return img


def build_enemy():
    frames = [
        draw_strider(0), draw_strider(1), draw_strider(2),  # 0-2 strider-move
        draw_strider(0, frozen=True), draw_strider(1, frozen=True),  # 3-4 strider-frozen
        draw_flyer(0), draw_flyer(1), draw_flyer(2),  # 5-7 flyer-move
        draw_flyer(0, frozen=True), draw_flyer(1, frozen=True),  # 8-9 flyer-frozen
    ]
    clips = {
        "strider-move": {"frames": [0, 1, 0, 2], "fps": 6},
        "strider-frozen": {"frames": [3, 4], "fps": 2},
        "flyer-move": {"frames": [5, 6, 5, 7], "fps": 8},
        "flyer-frozen": {"frames": [8, 9], "fps": 2},
    }
    return frames, clips


# ----------------------------------------------------------------- Bomb ---

def draw_bomb(stage, gold=False):
    img = frame()
    d = ImageDraw.Draw(img)
    core, mid, outer = (FLAME_GOLD_CORE, FLAME_GOLD_MID, FLAME_GOLD_OUTER) if gold else (FLAME_BLUE_CORE, FLAME_BLUE_MID, FLAME_BLUE_OUTER)

    flame_h = 8 + stage * 2
    d.polygon([(16, 4 - stage), (16 - flame_h // 2, 4 + flame_h), (16 + flame_h // 2, 4 + flame_h)], fill=outer)
    d.polygon([(16, 7 - stage), (16 - flame_h // 3, 6 + flame_h), (16 + flame_h // 3, 6 + flame_h)], fill=mid)
    d.ellipse([13, 8 + flame_h - 4, 19, 8 + flame_h + 2], fill=core)

    d.ellipse([7, 14, 25, 30], fill=BOMB_BLACK, outline=INK)
    d.ellipse([10, 17, 16, 22], fill=BOMB_BLACK_LIGHT)
    return img


def build_bomb(gold, frame_offset=0):
    frames = [draw_bomb(0, gold), draw_bomb(1, gold), draw_bomb(2, gold)]
    clip_name = "gold" if gold else "idle"
    idx = [frame_offset, frame_offset + 1, frame_offset + 2, frame_offset + 1]
    clips = {clip_name: {"frames": idx, "fps": 5}}
    return frames, clips


# ------------------------------------------------------------- Platform ---

def draw_platform_tile():
    img = frame()
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 31, 31], fill=STONE)
    for row in range(4):
        offset = 8 if row % 2 else 0
        for col in range(-1, 5):
            x, y = col * 8 + offset, row * 8
            d.rectangle([x, y, x + 7, y + 7], outline=STONE_DARK)
    d.line([(0, 0), (31, 0)], fill=STONE_LIGHT, width=2)
    d.line([(0, 0), (0, 31)], fill=STONE_LIGHT)
    return img


def build_platform():
    frames = [draw_platform_tile()]
    clips = {"idle": {"frames": [0], "fps": 1}}
    return frames, clips


# ------------------------------------------------------- 8-bit letter font ---
# A compact hand-authored 5x7 blocky bitmap font (original to this
# project) — deliberately coarse so every glyph reads as chunky pixels
# once scaled up by the browser (DESIGN.md §6.1), not a real typeface.
FONT_5X7 = {
    "A": [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
    "B": ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
    "C": [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
    "D": ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
    "E": ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
    "F": ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
    "G": [".####", "#....", "#....", "#.###", "#...#", "#...#", ".####"],
    "H": ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
    "I": ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
    "J": ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
    "K": ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
    "L": ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
    "M": ["#...#", "##.##", "#.#.#", "#...#", "#...#", "#...#", "#...#"],
    "N": ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
    "O": [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
    "P": ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
    "Q": [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
    "R": ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
    "S": [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
    "T": ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
    "U": ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
    "V": ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
    "W": ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
    "X": ["#...#", ".#.#.", "..#..", "..#..", "..#..", ".#.#.", "#...#"],
    "Y": ["#...#", ".#.#.", "..#..", "..#..", "..#..", "..#..", "..#.."],
    "Z": ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
    "DEL": ["...#.", "..##.", ".###.", "#####", ".###.", "..##.", "...#."],
}

KEYBOARD_LAYOUT = list("ABCDEFGHIJKLMNOPQRSTUVWXYZ") + ["DEL"]


def draw_glyph(letter):
    img = Image.new("RGBA", (FONT_FRAME, FONT_FRAME), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    pattern = FONT_5X7[letter]
    rows, cols = len(pattern), len(pattern[0])
    color = HELMET_GOLD if letter == "DEL" else WHITE
    for row, line in enumerate(pattern):
        y0 = round(row * FONT_FRAME / rows)
        y1 = round((row + 1) * FONT_FRAME / rows)
        for col, ch in enumerate(line):
            if ch != "#":
                continue
            x0 = round(col * FONT_FRAME / cols)
            x1 = round((col + 1) * FONT_FRAME / cols)
            d.rectangle([x0, y0, max(x0, x1 - 1), max(y0, y1 - 1)], fill=color)
    return img


def build_keyboard_font():
    frames = [draw_glyph(letter) for letter in KEYBOARD_LAYOUT]
    clips = {letter: {"frames": [i], "fps": 1} for i, letter in enumerate(KEYBOARD_LAYOUT)}
    return frames, clips


def build_icon(size):
    jack = draw_jack("right", 0)
    icon = Image.new("RGBA", (size, size), (16, 40, 36, 255))
    scaled = jack.resize((size - 6, size - 6), Image.NEAREST)
    icon.paste(scaled, (3, 3), scaled)
    return icon


def main():
    save_sheet("jack", *build_jack())
    save_sheet("enemy", *build_enemy())

    bomb_frames, bomb_clips = build_bomb(gold=False)
    gold_frames, gold_clips = build_bomb(gold=True, frame_offset=len(bomb_frames))
    save_sheet("bomb", bomb_frames + gold_frames, {**bomb_clips, **gold_clips})

    save_sheet("platform", *build_platform())
    save_sheet("keyboard-font", *build_keyboard_font(), frame_w=FONT_FRAME, frame_h=FONT_FRAME)

    os.makedirs(OUT_DIR, exist_ok=True)
    draw_jack("right", 0).save(os.path.join(OUT_DIR, "jack-cursor.png"))
    print("wrote jack-cursor.png")

    for size in (180, 192, 512):
        icon = build_icon(size)
        path = os.path.join(OUT_DIR, f"icon-{size}.png")
        icon.save(path)
        print(f"wrote icon-{size}.png")


if __name__ == "__main__":
    main()
