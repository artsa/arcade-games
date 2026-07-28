#!/usr/bin/env python3
"""One-off authoring tool: generates the initial pixel-art sprite sheets
(PNG) + frame/clip metadata (JSON) under public/sprites/.

This is NOT run by the app itself — see DESIGN.md and CONTRIBUTING.md for
the sprite sheet format and how to hand-edit or replace these with your
own art in any pixel-art tool.

Every sprite frame is 32x32px with the art filling the frame edge-to-edge
(no padding). This is original pixel art created for this project.

Usage: python3 tools/generate_sprites.py
"""
import json
import math
import os

from PIL import Image, ImageDraw

FRAME = 32
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "public", "sprites")

INK = (30, 18, 20, 255)
FUR = (255, 248, 240, 255)
FUR_SHADE = (232, 214, 214, 255)
EAR_INNER = (255, 182, 210, 255)
BLUSH = (255, 168, 178, 200)
EYE = (40, 24, 30, 255)
NOSE = (255, 140, 160, 255)

ROBOT_BODY = (150, 158, 172, 255)
ROBOT_BODY_DARK = (104, 112, 128, 255)
ROBOT_ACCENT = (232, 78, 90, 255)
ROBOT_VISOR = (60, 220, 210, 255)

DRONE_BODY = (176, 184, 198, 255)
DRONE_BODY_DARK = (120, 128, 144, 255)
DRONE_ACCENT = (232, 78, 90, 255)
DRONE_PROP = (210, 214, 222, 255)

FROZEN_BLUE = (150, 210, 255, 255)
FROZEN_BLUE_DARK = (100, 160, 220, 255)

CARROT_ORANGE = (255, 150, 60, 255)
CARROT_ORANGE_DARK = (214, 108, 30, 255)
CARROT_LEAF = (110, 190, 90, 255)
CARROT_LEAF_DARK = (76, 150, 62, 255)
GOLD_CORE = (255, 250, 210, 255)
GOLD_MID = (255, 210, 63, 255)
GOLD_OUTER = (214, 140, 20, 255)

GRASS = (120, 196, 108, 255)
GRASS_DARK = (92, 166, 84, 255)
DIRT = (168, 128, 92, 255)
DIRT_DARK = (132, 96, 66, 255)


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


# --------------------------------------------------------------- Bunny ---

def draw_bunny(facing, phase=0, ear_flap=0, squash=False, dying=False, dying_phase=0, win=False, win_phase=0):
    """A fluffy bunny, filling the 32x32 frame edge-to-edge. `ear_flap`
    (0..1) spreads the ears outward/downward for the flying animation."""
    img = frame()
    d = ImageDraw.Draw(img)
    mirror = facing == "left"

    if dying:
        cx, cy = 16, 16
        spread = 3 + dying_phase * 5
        for i in range(10):
            angle = math.pi * 2 * i / 10
            r1, r2 = 3 + spread, 8 + spread
            x1, y1 = cx + math.cos(angle) * r1, cy + math.sin(angle) * r1
            x2, y2 = cx + math.cos(angle) * r2, cy + math.sin(angle) * r2
            d.line([(x1, y1), (x2, y2)], fill=FUR if dying_phase == 0 else INK, width=2)
        fade = max(0, 10 - dying_phase * 4)
        if fade > 0:
            d.ellipse([cx - fade, cy - fade, cx + fade, cy + fade], fill=FUR, outline=INK)
        return img

    bob = 1 if phase == 1 else 0
    top = 6 + bob + (4 if squash else 0)
    bottom = 30 - (2 if squash else 0)

    # Ears: upright for idle/walk/jump; splayed out and flapping down
    # during the glide animation.
    ear_len = 13
    if ear_flap:
        spread = 6 + ear_flap * 4
        d.polygon([(9 - spread, top - 2), (4 - spread, top - ear_len + 4), (13 - spread, top - 3)], fill=FUR, outline=INK)
        d.polygon([(23 + spread, top - 2), (28 + spread, top - ear_len + 4), (19 + spread, top - 3)], fill=FUR, outline=INK)
        d.polygon([(9 - spread, top - 2), (6 - spread, top - ear_len + 7), (12 - spread, top - 4)], fill=EAR_INNER)
        d.polygon([(23 + spread, top - 2), (26 + spread, top - ear_len + 7), (20 + spread, top - 4)], fill=EAR_INNER)
    else:
        d.rounded_rectangle([9, top - ear_len, 14, top + 1], radius=3, fill=FUR, outline=INK)
        d.rounded_rectangle([18, top - ear_len, 23, top + 1], radius=3, fill=FUR, outline=INK)
        d.rounded_rectangle([10, top - ear_len + 3, 13, top - 2], radius=2, fill=EAR_INNER)
        d.rounded_rectangle([19, top - ear_len + 3, 22, top - 2], radius=2, fill=EAR_INNER)

    # Legs / feet.
    leg_kick = 3 if phase else 0
    d.ellipse([9 - leg_kick, 25, 15 - leg_kick, bottom], fill=FUR_SHADE, outline=INK)
    d.ellipse([17 + leg_kick, 25, 23 + leg_kick, bottom], fill=FUR_SHADE, outline=INK)

    # Round fluffy body.
    d.ellipse([5, top + 4, 27, 28], fill=FUR, outline=INK)
    d.ellipse([8, top + 15, 24, 27], fill=FUR_SHADE)

    # Arms (spread wide + up during a flap, tucked otherwise).
    if ear_flap or win:
        d.line([(6, top + 12), (1, top + 4)], fill=FUR_SHADE, width=4)
        d.line([(26, top + 12), (31, top + 4)], fill=FUR_SHADE, width=4)
    else:
        d.line([(6, top + 12), (2, top + 20)], fill=FUR_SHADE, width=4)
        d.line([(26, top + 12), (30, top + 20)], fill=FUR_SHADE, width=4)

    # Head.
    d.ellipse([5, top - 6, 27, top + 14], fill=FUR, outline=INK)
    blush_dx = 4 if not mirror else -4
    d.ellipse([9 + blush_dx, top + 6, 13 + blush_dx, top + 9], fill=BLUSH)
    d.ellipse([19 + blush_dx, top + 6, 23 + blush_dx, top + 9], fill=BLUSH)

    eye_x = 18 if not mirror else 10
    d.ellipse([eye_x - 2, top + 1, eye_x + 2, top + 6], fill=EYE)
    other_x = 10 if not mirror else 18
    d.ellipse([other_x - 2, top + 2, other_x + 1, top + 6], fill=EYE)
    d.ellipse([15, top + 7, 17, top + 9], fill=NOSE, outline=INK)

    if win:
        d.point([(4, 3), (28, 5), (16, 1)], fill=FUR)
        if win_phase:
            d.point([(2, 8), (30, 10)], fill=FUR)

    return img


def build_bunny():
    frames = [
        draw_bunny("right", 0),                          # 0 idle-right
        draw_bunny("right", 1),                           # 1 walk-right-a
        draw_bunny("right", 2),                           # 2 walk-right-b
        draw_bunny("right", 0, squash=True),              # 3 jump-right
        draw_bunny("right", 0, ear_flap=1),               # 4 flap-right-a
        draw_bunny("right", 1, ear_flap=0.4),             # 5 flap-right-b
        draw_bunny("left", 0),                             # 6 idle-left
        draw_bunny("left", 1),                             # 7 walk-left-a
        draw_bunny("left", 2),                             # 8 walk-left-b
        draw_bunny("left", 0, squash=True),                # 9 jump-left
        draw_bunny("left", 0, ear_flap=1),                 # 10 flap-left-a
        draw_bunny("left", 1, ear_flap=0.4),               # 11 flap-left-b
        draw_bunny("right", 0, dying=True, dying_phase=0),  # 12 dying-a
        draw_bunny("right", 0, dying=True, dying_phase=1),  # 13 dying-b
        draw_bunny("right", 0, win=True, win_phase=0),      # 14 win-pose-a
        draw_bunny("right", 2, win=True, win_phase=1),      # 15 win-pose-b
    ]
    clips = {
        "idle-right": {"frames": [0], "fps": 1},
        "walk-right": {"frames": [0, 1, 0, 2], "fps": 7},
        "jump-right": {"frames": [3], "fps": 1},
        "flap-right": {"frames": [4, 5], "fps": 10},
        "idle-left": {"frames": [6], "fps": 1},
        "walk-left": {"frames": [6, 7, 6, 8], "fps": 7},
        "jump-left": {"frames": [9], "fps": 1},
        "flap-left": {"frames": [10, 11], "fps": 10},
        "dying": {"frames": [12, 13, 12, 13], "fps": 6},
        "win-pose": {"frames": [14, 15], "fps": 3},
    }
    return frames, clips


# ---------------------------------------------------- Ground robot enemy ---

def draw_robot(phase, frozen=False):
    img = frame()
    d = ImageDraw.Draw(img)
    wobble = 2 if phase == 1 else -2 if phase == 2 else 0
    top, bottom = 6, 27
    body = FROZEN_BLUE if frozen else ROBOT_BODY
    body_dark = FROZEN_BLUE_DARK if frozen else ROBOT_BODY_DARK
    accent = FROZEN_BLUE_DARK if frozen else ROBOT_ACCENT

    # Treads/feet.
    d.rectangle([6, bottom - 3, 14, bottom + 1], fill=body_dark, outline=INK)
    d.rectangle([18, bottom - 3, 26, bottom + 1], fill=body_dark, outline=INK)

    # Boxy rounded body.
    d.rounded_rectangle([4, top, 28, bottom - 2], radius=6, fill=body, outline=INK)
    d.rounded_rectangle([7 + wobble, top + 3, 25 + wobble, top + 12], radius=4, fill=body_dark)

    # Antenna.
    d.line([(16, top - 6), (16, top)], fill=body_dark, width=2)
    d.ellipse([13, top - 9, 19, top - 3], fill=accent, outline=INK)

    # Visor eyes — angled to read as "cute but evil".
    if frozen:
        d.line([(10, top + 6), (12, top + 8)], fill=INK, width=1)
        d.line([(12, top + 6), (10, top + 8)], fill=INK, width=1)
        d.line([(20, top + 6), (22, top + 8)], fill=INK, width=1)
        d.line([(22, top + 6), (20, top + 8)], fill=INK, width=1)
    else:
        d.polygon([(8, top + 5), (15, top + 7), (8, top + 10)], fill=ROBOT_VISOR, outline=INK)
        d.polygon([(24, top + 5), (17, top + 7), (24, top + 10)], fill=ROBOT_VISOR, outline=INK)
    # Little evil grin.
    d.line([(12, top + 15), (16, top + 17), (20, top + 15)], fill=INK, width=1)
    return img


def build_robot_frames():
    return [draw_robot(0), draw_robot(1), draw_robot(2), draw_robot(0, frozen=True), draw_robot(1, frozen=True)]


# ------------------------------------------------------- Flying drone ---

def draw_drone(phase, frozen=False):
    img = frame()
    d = ImageDraw.Draw(img)
    bob = 1 if phase == 1 else -1 if phase == 2 else 0
    body = FROZEN_BLUE if frozen else DRONE_BODY
    body_dark = FROZEN_BLUE_DARK if frozen else DRONE_BODY_DARK
    accent = FROZEN_BLUE_DARK if frozen else DRONE_ACCENT
    prop = FROZEN_BLUE_DARK if frozen else DRONE_PROP

    cx, cy = 16, 16 + bob
    # Wings.
    d.polygon([(cx - 15, cy - 2), (cx - 4, cy + 2), (cx - 15, cy + 6)], fill=prop, outline=INK)
    d.polygon([(cx + 15, cy - 2), (cx + 4, cy + 2), (cx + 15, cy + 6)], fill=prop, outline=INK)
    # Rounded chibi fuselage/cockpit.
    d.ellipse([cx - 10, cy - 9, cx + 10, cy + 10], fill=body, outline=INK)
    d.ellipse([cx - 6, cy - 6, cx + 2, cy + 1], fill=body_dark)
    # Cute-but-evil cockpit face.
    if frozen:
        d.line([(cx - 5, cy - 3), (cx - 3, cy - 1)], fill=INK, width=1)
        d.line([(cx - 3, cy - 3), (cx - 5, cy - 1)], fill=INK, width=1)
        d.line([(cx + 3, cy - 3), (cx + 5, cy - 1)], fill=INK, width=1)
        d.line([(cx + 5, cy - 3), (cx + 3, cy - 1)], fill=INK, width=1)
    else:
        d.polygon([(cx - 6, cy - 4), (cx - 1, cy - 2), (cx - 6, cy)], fill=ROBOT_VISOR, outline=INK)
        d.polygon([(cx + 6, cy - 4), (cx + 1, cy - 2), (cx + 6, cy)], fill=ROBOT_VISOR, outline=INK)
    # Nose accent + tail fin.
    d.ellipse([cx - 2, cy + 4, cx + 2, cy + 8], fill=accent, outline=INK)
    d.polygon([(cx, cy - 9), (cx - 3, cy - 13), (cx + 3, cy - 13)], fill=body_dark, outline=INK)
    return img


def build_drone_frames():
    return [draw_drone(0), draw_drone(1), draw_drone(2), draw_drone(0, frozen=True), draw_drone(1, frozen=True)]


def build_enemy():
    robot_frames = build_robot_frames()
    drone_frames = build_drone_frames()
    frames = robot_frames + drone_frames
    n = len(robot_frames)
    clips = {
        "robot-move": {"frames": [0, 1, 0, 2], "fps": 6},
        "robot-frozen": {"frames": [3, 4], "fps": 2},
        "drone-move": {"frames": [n + 0, n + 1, n + 0, n + 2], "fps": 8},
        "drone-frozen": {"frames": [n + 3, n + 4], "fps": 2},
    }
    return frames, clips


# -------------------------------------------------------------- Carrot ---

def draw_carrot(stage, gold=False):
    img = frame()
    d = ImageDraw.Draw(img)
    leaf, leaf_dark = (GOLD_MID, GOLD_OUTER) if gold else (CARROT_LEAF, CARROT_LEAF_DARK)
    body, body_dark = (GOLD_MID, GOLD_OUTER) if gold else (CARROT_ORANGE, CARROT_ORANGE_DARK)
    core = GOLD_CORE if gold else (255, 224, 190, 255)

    sway = stage - 1
    d.polygon([(16 + sway, 2), (12, 9), (20, 9)], fill=leaf, outline=INK)
    d.polygon([(16, 1), (13, 8), (19, 8)], fill=leaf_dark)

    d.polygon([(16, 9), (24, 26), (8, 26)], fill=body, outline=INK)
    d.polygon([(16, 13), (21, 26), (11, 26)], fill=body_dark)
    d.ellipse([12, 8, 20, 14], fill=core, outline=INK)

    if gold:
        glow = 2 + stage
        for i in range(6):
            angle = math.pi * 2 * i / 6 + stage
            x = 16 + math.cos(angle) * (14 + glow)
            y = 17 + math.sin(angle) * (14 + glow)
            d.ellipse([x - 1, y - 1, x + 1, y + 1], fill=GOLD_CORE)
    return img


def build_carrot(gold, frame_offset=0):
    frames = [draw_carrot(0, gold), draw_carrot(1, gold), draw_carrot(2, gold)]
    clip_name = "gold" if gold else "idle"
    idx = [frame_offset, frame_offset + 1, frame_offset + 2, frame_offset + 1]
    clips = {clip_name: {"frames": idx, "fps": 5}}
    return frames, clips


# ------------------------------------------------------------- Platform ---

def draw_platform_tile():
    img = frame()
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 31, 9], fill=GRASS)
    d.rectangle([0, 10, 31, 31], fill=DIRT)
    for x in range(0, 32, 6):
        d.line([(x, 0), (x - 2, 9)], fill=GRASS_DARK, width=1)
    for row in range(12, 32, 8):
        for col in range(-1, 5):
            x, y = col * 8 + (4 if (row // 8) % 2 else 0), row
            d.rectangle([x, y, x + 6, y + 6], outline=DIRT_DARK)
    d.line([(0, 0), (31, 0)], fill=(200, 232, 150, 255), width=2)
    return img


def build_platform():
    frames = [draw_platform_tile()]
    clips = {"idle": {"frames": [0], "fps": 1}}
    return frames, clips


def build_icon(size):
    bunny = draw_bunny("right", 0)
    icon = Image.new("RGBA", (size, size), (40, 26, 46, 255))
    scaled = bunny.resize((size - 6, size - 6), Image.NEAREST)
    icon.paste(scaled, (3, 3), scaled)
    return icon


def main():
    save_sheet("bunny", *build_bunny())
    save_sheet("enemy", *build_enemy())

    ordinary_frames, ordinary_clips = build_carrot(gold=False)
    gold_frames, gold_clips = build_carrot(gold=True, frame_offset=len(ordinary_frames))
    save_sheet("carrot", ordinary_frames + gold_frames, {**ordinary_clips, **gold_clips})

    save_sheet("platform", *build_platform())

    os.makedirs(OUT_DIR, exist_ok=True)
    draw_bunny("right", 0).save(os.path.join(OUT_DIR, "bunny-cursor.png"))
    print("wrote bunny-cursor.png")

    for size in (180, 192, 512):
        icon = build_icon(size)
        path = os.path.join(OUT_DIR, f"icon-{size}.png")
        icon.save(path)
        print(f"wrote icon-{size}.png")


if __name__ == "__main__":
    main()
