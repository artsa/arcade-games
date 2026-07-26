#!/usr/bin/env python3
"""One-off authoring tool: generates the initial 8-bit pixel-art sprite
sheets (PNG) + frame/clip metadata (JSON) under public/sprites/.

This is NOT run by the app itself — see DESIGN.md §6.1 and
CONTRIBUTING.md for the sprite sheet format and how to hand-edit or
replace these with your own art in any pixel-art tool.

Usage: python3 tools/generate_sprites.py
"""
import json
import math
import os

from PIL import Image, ImageDraw

FRAME = 16
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "public", "sprites")

INK = (12, 16, 28, 255)
BLUE_DARK = (30, 66, 130, 255)
BLUE_MID = (64, 122, 201, 255)
BLUE_LIGHT = (150, 200, 245, 255)
WHITE = (238, 243, 255, 255)
ORANGE = (255, 176, 59, 255)
ORANGE_DARK = (196, 122, 30, 255)
YELLOW = (255, 214, 79, 255)
YELLOW_DARK = (207, 158, 34, 255)
BLOB_GREEN = (117, 199, 118, 255)
BLOB_GREEN_DARK = (72, 150, 79, 255)
ICE_FILL = (179, 224, 255, 255)
ICE_EDGE = (110, 178, 227, 255)
ICE_SHINE = (232, 247, 255, 255)
DIAMOND_FILL = (223, 233, 245, 255)
DIAMOND_EDGE = (150, 168, 194, 255)
GEM = (120, 210, 235, 255)
GEM_LIGHT = (220, 250, 255, 255)


def frame():
    return Image.new("RGBA", (FRAME, FRAME), (0, 0, 0, 0))


def draw_burst(color, spread):
    """Small radiating-particle "pop" used for enemy/egg death frames —
    a generic burst shape rather than art specific to one entity."""
    img = frame()
    d = ImageDraw.Draw(img)
    cx, cy = 8, 8
    for i in range(8):
        angle = math.pi * 2 * i / 8
        r1 = 2 + spread
        r2 = 5 + spread
        x1, y1 = cx + math.cos(angle) * r1, cy + math.sin(angle) * r1
        x2, y2 = cx + math.cos(angle) * r2, cy + math.sin(angle) * r2
        d.line([(x1, y1), (x2, y2)], fill=color, width=1)
    d.ellipse([cx - 2, cy - 2, cx + 2, cy + 2], fill=color)
    return img


def save_sheet(name, frames, clips, frame_w, frame_h):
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


# ---------------------------------------------------------------- Pengo ----

def draw_pengo(direction, walk_phase):
    img = frame()
    d = ImageDraw.Draw(img)
    d.ellipse([3, 3, 12, 15], fill=BLUE_MID, outline=INK)

    if direction in ("down", "up"):
        d.ellipse([5, 7, 10, 15], fill=WHITE)
    elif direction == "left":
        d.ellipse([4, 7, 8, 15], fill=WHITE)
    else:
        d.ellipse([7, 7, 11, 15], fill=WHITE)

    if direction == "down":
        d.rectangle([6, 6, 6, 7], fill=INK)
        d.rectangle([9, 6, 9, 7], fill=INK)
        d.polygon([(7, 8), (8, 10), (9, 8)], fill=ORANGE)
    elif direction == "left":
        d.rectangle([5, 6, 6, 7], fill=INK)
        d.polygon([(3, 8), (3, 10), (5, 9)], fill=ORANGE)
    elif direction == "right":
        d.rectangle([9, 6, 10, 7], fill=INK)
        d.polygon([(12, 8), (12, 10), (10, 9)], fill=ORANGE)
    else:  # up — back of head, no face
        d.ellipse([6, 4, 9, 7], fill=BLUE_DARK)

    foot_shift = walk_phase * 2
    d.rectangle([4 + max(foot_shift, 0), 15, 6 + max(foot_shift, 0), 15], fill=ORANGE_DARK)
    d.rectangle([9 + min(foot_shift, 0), 15, 11 + min(foot_shift, 0), 15], fill=ORANGE_DARK)

    wing_off = walk_phase
    d.rectangle([2, 9 + wing_off, 3, 12 + wing_off], fill=BLUE_DARK)
    d.rectangle([12, 9 - wing_off, 13, 12 - wing_off], fill=BLUE_DARK)
    return img


def draw_pengo_death(spread):
    """A brief stumble/pop — squashed flat with X eyes, matching the
    original's silhouette so it still reads as "Pengo" (DESIGN.md §6.1)."""
    img = frame()
    d = ImageDraw.Draw(img)
    squash = 3 + spread
    d.ellipse([2, 6 + squash, 13, 15], fill=BLUE_MID, outline=INK)
    d.ellipse([4, 9 + squash, 11, 15], fill=WHITE)
    d.line([(5, 10 + squash), (7, 12 + squash)], fill=INK)
    d.line([(7, 10 + squash), (5, 12 + squash)], fill=INK)
    d.line([(9, 10 + squash), (11, 12 + squash)], fill=INK)
    d.line([(11, 10 + squash), (9, 12 + squash)], fill=INK)
    return img


def build_pengo():
    directions = ["down", "up", "left", "right"]
    phases = [-1, 0, 1]
    frames = []
    clips = {}
    for row, direction in enumerate(directions):
        base = row * len(phases)
        for phase in phases:
            frames.append(draw_pengo(direction, phase))
        clips[f"walk-{direction}"] = {"frames": [base, base + 1, base + 2, base + 1], "fps": 7}
        clips[f"idle-{direction}"] = {"frames": [base + 1], "fps": 1}

    death_base = len(frames)
    frames.append(draw_pengo_death(0))
    frames.append(draw_pengo_death(2))
    clips["death"] = {"frames": [death_base, death_base + 1], "fps": 4}
    return frames, clips


# --------------------------------------------------------------- Sno-Bee ---

def draw_snobee(wing_up, stunned):
    img = frame()
    d = ImageDraw.Draw(img)
    wing_y = 3 if wing_up else 5
    d.ellipse([1, wing_y, 6, wing_y + 5], fill=(255, 255, 255, 160), outline=INK)
    d.ellipse([9, wing_y, 14, wing_y + 5], fill=(255, 255, 255, 160), outline=INK)

    d.ellipse([3, 5, 12, 14], fill=YELLOW, outline=INK)
    d.rectangle([3, 7, 12, 8], fill=INK)
    d.rectangle([3, 10, 12, 11], fill=INK)

    d.line([(5, 4), (4, 2)], fill=INK)
    d.line([(10, 4), (11, 2)], fill=INK)

    if stunned:
        d.point([(6, 9), (8, 9)], fill=WHITE)
        d.line([(5, 12), (7, 12)], fill=INK)
        d.line([(9, 12), (11, 12)], fill=INK)
    else:
        d.rectangle([6, 9, 6, 9], fill=INK)
        d.rectangle([9, 9, 9, 9], fill=INK)
    return img


def build_snobee():
    frames = [
        draw_snobee(wing_up=True, stunned=False),
        draw_snobee(wing_up=False, stunned=False),
        draw_snobee(wing_up=True, stunned=True),
        draw_snobee(wing_up=False, stunned=True),
        draw_burst(YELLOW, 0),
        draw_burst(YELLOW, 2),
    ]
    clips = {
        "fly": {"frames": [0, 1], "fps": 6},
        "stunned": {"frames": [2, 3], "fps": 4},
        "death": {"frames": [4, 5], "fps": 6},
    }
    return frames, clips


# ----------------------------------------------------------------- Blob ---

def draw_blob(squish):
    img = frame()
    d = ImageDraw.Draw(img)
    top = 4 + (1 if squish else 0)
    bottom = 14 + (1 if squish else 0)
    d.ellipse([2, top, 13, bottom], fill=BLOB_GREEN, outline=INK)
    d.ellipse([4, top + 2, 7, top + 4], fill=(255, 255, 255, 120))
    d.rectangle([5, top + 4, 6, top + 5], fill=INK)
    d.rectangle([9, top + 4, 10, top + 5], fill=INK)
    d.arc([5, top + 5, 10, top + 8], start=200, end=340, fill=BLOB_GREEN_DARK)
    return img


def build_blob():
    frames = [draw_blob(False), draw_blob(True), draw_burst(BLOB_GREEN, 0), draw_burst(BLOB_GREEN, 2)]
    clips = {
        "move": {"frames": [0, 1], "fps": 5},
        "death": {"frames": [2, 3], "fps": 6},
    }
    return frames, clips


# ------------------------------------------------------------------ Egg ---

def draw_egg(bob):
    img = frame()
    d = ImageDraw.Draw(img)
    offset = -1 if bob else 0
    d.ellipse([5, 4 + offset, 11, 14 + offset], fill=WHITE, outline=INK)
    d.point([(7, 7 + offset), (9, 9 + offset), (7, 11 + offset)], fill=(200, 180, 140, 255))
    return img


def build_egg():
    frames = [draw_egg(False), draw_egg(True), draw_burst(WHITE, 0), draw_burst(WHITE, 2)]
    clips = {
        "idle": {"frames": [0, 1], "fps": 2},
        "death": {"frames": [2, 3], "fps": 6},
    }
    return frames, clips


# ------------------------------------------------------------------ Ice ---

def draw_ice(shine_phase):
    img = frame()
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([1, 1, 14, 14], radius=3, fill=ICE_FILL, outline=ICE_EDGE)
    if shine_phase == 0:
        d.line([(4, 4), (4, 8)], fill=ICE_SHINE)
        d.line([(6, 3), (6, 5)], fill=ICE_SHINE)
    else:
        d.line([(10, 4), (10, 9)], fill=ICE_SHINE)
        d.line([(12, 5), (12, 7)], fill=ICE_SHINE)
    return img


def build_ice():
    frames = [draw_ice(0), draw_ice(1)]
    clips = {"idle": {"frames": [0, 1], "fps": 1}}
    return frames, clips


# -------------------------------------------------------------- Diamond ---

def draw_diamond(sparkle):
    img = frame()
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([1, 1, 14, 14], radius=3, fill=DIAMOND_FILL, outline=DIAMOND_EDGE)
    d.polygon([(8, 3), (12, 7), (8, 13), (4, 7)], fill=GEM, outline=INK)
    d.polygon([(8, 3), (10, 7), (8, 10), (6, 7)], fill=GEM_LIGHT)
    if sparkle:
        d.point([(11, 4), (4, 11)], fill=WHITE)
    return img


def build_diamond():
    frames = [draw_diamond(False), draw_diamond(True)]
    clips = {"idle": {"frames": [0, 1], "fps": 1.5}}
    return frames, clips


def build_icon(size):
    pengo = draw_pengo("down", 0)
    icon = Image.new("RGBA", (size, size), (12, 24, 48, 255))
    scaled = pengo.resize((size - 8, size - 8), Image.NEAREST)
    icon.paste(scaled, (4, 4), scaled)
    return icon


def main():
    save_sheet("pengo", *build_pengo(), frame_w=FRAME, frame_h=FRAME)
    save_sheet("snobee", *build_snobee(), frame_w=FRAME, frame_h=FRAME)
    save_sheet("blob", *build_blob(), frame_w=FRAME, frame_h=FRAME)
    save_sheet("egg", *build_egg(), frame_w=FRAME, frame_h=FRAME)
    save_sheet("ice", *build_ice(), frame_w=FRAME, frame_h=FRAME)
    save_sheet("diamond", *build_diamond(), frame_w=FRAME, frame_h=FRAME)

    for size in (180, 192, 512):
        icon = build_icon(size)
        path = os.path.join(OUT_DIR, f"icon-{size}.png")
        icon.save(path)
        print(f"wrote icon-{size}.png")


if __name__ == "__main__":
    main()
