#!/usr/bin/env python3
"""One-off authoring tool: generates the initial pixel-art sprite sheets
(PNG) + frame/clip metadata (JSON) under public/sprites/.

This is NOT run by the app itself — see DESIGN.md and CONTRIBUTING.md for
the sprite sheet format and how to hand-edit or replace these with your
own art in any pixel-art tool.

Every sprite frame is 32x32px with the art filling the frame edge-to-edge
(no padding), per the project's art spec.

This is original pixel art created for this project — not extracted from
or modeled on any real Bomberman game's assets — avoiding any
copyright/trademark concern with Konami's Bomberman.

Usage: python3 tools/generate_sprites.py
"""
import json
import math
import os

from PIL import Image, ImageDraw

FRAME = 32
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "public", "sprites")

INK = (18, 14, 20, 255)
SKIN = (255, 214, 173, 255)
SKIN_DARK = (222, 173, 132, 255)
SUIT_BLUE = (52, 108, 214, 255)
SUIT_BLUE_DARK = (33, 74, 156, 255)
SUIT_BLUE_LIGHT = (117, 165, 245, 255)
VISOR = (243, 248, 255, 255)
WHITE = (245, 248, 255, 255)
YELLOW = (255, 205, 60, 255)
YELLOW_DARK = (207, 156, 30, 255)

ENEMY_RED = (222, 70, 68, 255)
ENEMY_RED_DARK = (168, 42, 46, 255)
ENEMY_EYE = (255, 240, 200, 255)

BOMB_BLACK = (32, 32, 38, 255)
BOMB_BLACK_LIGHT = (64, 64, 74, 255)
FUSE_ORANGE = (255, 150, 40, 255)
FUSE_SPARK = (255, 230, 120, 255)

FIRE_CORE = (255, 240, 180, 255)
FIRE_MID = (255, 170, 50, 255)
FIRE_OUTER = (224, 70, 40, 255)

WALL_STONE = (150, 152, 162, 255)
WALL_STONE_DARK = (108, 110, 120, 255)
WALL_STONE_LIGHT = (196, 198, 208, 255)
CRATE_BROWN = (176, 128, 78, 255)
CRATE_BROWN_DARK = (128, 90, 52, 255)
CRATE_BROWN_LIGHT = (210, 168, 116, 255)
FLOOR_GREEN = (94, 168, 96, 255)
FLOOR_GREEN_DARK = (80, 150, 82, 255)

POWERUP_GLOW = (255, 255, 255, 120)


def frame():
    return Image.new("RGBA", (FRAME, FRAME), (0, 0, 0, 0))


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


# --------------------------------------------------------------- Player ---

def draw_player(facing, walk_phase, arm_up=False, squash=False, sparkle=False):
    """A round-helmeted bomber kid, filling the 32x32 frame edge-to-edge."""
    img = frame()
    d = ImageDraw.Draw(img)

    bob = 1 if walk_phase == 1 else 0
    top = 2 + bob + (4 if squash else 0)
    bottom = 30 - (2 if squash else 0)

    # legs
    leg_spread = 3 if walk_phase else 0
    d.rectangle([10 - leg_spread, 24, 14 - leg_spread, bottom], fill=SUIT_BLUE_DARK, outline=INK)
    d.rectangle([18 + leg_spread, 24, 22 + leg_spread, bottom], fill=SUIT_BLUE_DARK, outline=INK)

    # body (rounded suit)
    d.rounded_rectangle([6, top + 6, 26, 27], radius=7, fill=SUIT_BLUE, outline=INK)
    d.rounded_rectangle([9, top + 9, 23, 20], radius=5, fill=SUIT_BLUE_LIGHT)

    # arms
    arm_y2 = (top + 4) if arm_up else (top + 18)
    d.line([(6, top + 10), (2, arm_y2)], fill=SUIT_BLUE_DARK, width=4)
    d.line([(26, top + 10), (30, top + 18 if not arm_up else top + 4)], fill=SUIT_BLUE_DARK, width=4)

    # round helmet/head filling most of the top half
    d.ellipse([4, top - 8, 28, top + 12], fill=SKIN, outline=INK)
    d.ellipse([4, top - 8, 28, top + 2], fill=YELLOW, outline=INK)  # helmet dome
    d.rectangle([4, top - 1, 28, top + 3], fill=YELLOW_DARK)

    # visor
    if facing == "down":
        d.rounded_rectangle([8, top + 1, 24, top + 8], radius=3, fill=VISOR, outline=INK)
        d.ellipse([11, top + 3, 14, top + 6], fill=INK)
        d.ellipse([18, top + 3, 21, top + 6], fill=INK)
    elif facing == "up":
        d.rounded_rectangle([8, top - 1, 24, top + 5], radius=3, fill=YELLOW_DARK, outline=INK)
    elif facing == "left":
        d.rounded_rectangle([6, top + 1, 18, top + 8], radius=3, fill=VISOR, outline=INK)
        d.ellipse([8, top + 3, 11, top + 6], fill=INK)
    else:  # right
        d.rounded_rectangle([14, top + 1, 26, top + 8], radius=3, fill=VISOR, outline=INK)
        d.ellipse([21, top + 3, 24, top + 6], fill=INK)

    if sparkle:
        d.point([(5, 4), (27, 6), (16, 2)], fill=WHITE)

    return img


def draw_player_dying(phase):
    img = frame()
    d = ImageDraw.Draw(img)
    cx, cy = 16, 16
    spread = 3 + phase * 5
    for i in range(10):
        angle = math.pi * 2 * i / 10
        r1 = 3 + spread
        r2 = 8 + spread
        x1, y1 = cx + math.cos(angle) * r1, cy + math.sin(angle) * r1
        x2, y2 = cx + math.cos(angle) * r2, cy + math.sin(angle) * r2
        d.line([(x1, y1), (x2, y2)], fill=SUIT_BLUE if phase == 0 else INK, width=2)
    fade = max(0, 10 - phase * 4)
    if fade > 0:
        d.ellipse([cx - fade, cy - fade, cx + fade, cy + fade], fill=SKIN, outline=INK)
    return img


def build_player():
    frames = [
        draw_player("down", 0),                       # 0 idle-down
        draw_player("down", 1),                        # 1 walk-down-a
        draw_player("down", 2),                        # 2 walk-down-b
        draw_player("up", 0),                           # 3 idle-up
        draw_player("up", 1),                           # 4 walk-up-a
        draw_player("up", 2),                           # 5 walk-up-b
        draw_player("left", 0),                         # 6 idle-left
        draw_player("left", 1),                         # 7 walk-left-a
        draw_player("left", 2),                         # 8 walk-left-b
        draw_player("right", 0),                        # 9 idle-right
        draw_player("right", 1),                        # 10 walk-right-a
        draw_player("right", 2),                        # 11 walk-right-b
        draw_player("down", 0, arm_up=True),            # 12 shoot (bomb drop)
        draw_player("up", 0, squash=False),             # 13 jump-a (rise)
        draw_player("down", 0, arm_up=True, squash=True),  # 14 jump-b (tuck)
        draw_player_dying(0),                           # 15 dying-a
        draw_player_dying(1),                           # 16 dying-b
        draw_player("down", 0, arm_up=True, sparkle=True),  # 17 extra-move-a
        draw_player("down", 2, arm_up=True, sparkle=True),  # 18 extra-move-b
    ]
    clips = {
        "idle-down": {"frames": [0], "fps": 1},
        "walk-down": {"frames": [0, 1, 0, 2], "fps": 7},
        "idle-up": {"frames": [3], "fps": 1},
        "walk-up": {"frames": [3, 4, 3, 5], "fps": 7},
        "idle-left": {"frames": [6], "fps": 1},
        "walk-left": {"frames": [6, 7, 6, 8], "fps": 7},
        "idle-right": {"frames": [9], "fps": 1},
        "walk-right": {"frames": [9, 10, 9, 11], "fps": 7},
        "shoot": {"frames": [12, 12], "fps": 5},
        "jump": {"frames": [13, 14, 13], "fps": 8},
        "dying": {"frames": [15, 15, 16, 16], "fps": 6},
        "extra-move": {"frames": [17, 18], "fps": 3},
    }
    return frames, clips


# ---------------------------------------------------------------- Enemy ---

def draw_enemy(walk_phase, squish=0):
    img = frame()
    d = ImageDraw.Draw(img)
    wobble = 2 if walk_phase == 1 else -2 if walk_phase == 2 else 0
    top = 4 + squish
    bottom = 29 - squish

    # stubby feet
    d.ellipse([7, bottom - 4, 14, bottom + 1], fill=ENEMY_RED_DARK, outline=INK)
    d.ellipse([18, bottom - 4, 25, bottom + 1], fill=ENEMY_RED_DARK, outline=INK)

    # blobby body filling the frame
    d.ellipse([3, top, 29, bottom], fill=ENEMY_RED, outline=INK)
    d.ellipse([6 + wobble, top + 3, 26 + wobble, top + 16], fill=ENEMY_RED_DARK)

    # big round eyes
    d.ellipse([9, top + 6, 16, top + 13], fill=ENEMY_EYE, outline=INK)
    d.ellipse([16, top + 6, 23, top + 13], fill=ENEMY_EYE, outline=INK)
    pupil_x = wobble // 2
    d.ellipse([11 + pupil_x, top + 8, 13 + pupil_x, top + 10], fill=INK)
    d.ellipse([18 + pupil_x, top + 8, 20 + pupil_x, top + 10], fill=INK)

    # little spikes on top
    for sx in (8, 16, 24):
        d.polygon([(sx - 3, top + 2), (sx, top - 4), (sx + 3, top + 2)], fill=ENEMY_RED_DARK, outline=INK)

    return img


def draw_enemy_dying(phase):
    img = frame()
    d = ImageDraw.Draw(img)
    cx, cy = 16, 16
    spread = phase * 6
    for i in range(8):
        angle = math.pi * 2 * i / 8
        r = 4 + spread
        x, y = cx + math.cos(angle) * r, cy + math.sin(angle) * r
        d.ellipse([x - 2, y - 2, x + 2, y + 2], fill=ENEMY_RED_DARK if phase < 2 else INK)
    return img


def build_enemy():
    frames = [
        draw_enemy(0),          # 0 idle/walk-a
        draw_enemy(1),          # 1 walk-b
        draw_enemy(2),          # 2 walk-c
        draw_enemy_dying(0),    # 3 dying-a
        draw_enemy_dying(1),    # 4 dying-b
        draw_enemy_dying(2),    # 5 dying-c
    ]
    clips = {
        "idle": {"frames": [0], "fps": 1},
        "walk": {"frames": [0, 1, 0, 2], "fps": 6},
        "dying": {"frames": [3, 4, 5, 5], "fps": 6},
    }
    return frames, clips


# ----------------------------------------------------------------- Bomb ---

def draw_bomb(pulse):
    img = frame()
    d = ImageDraw.Draw(img)
    r = 13 + pulse
    d.ellipse([16 - r, 18 - r, 16 + r, 18 + r], fill=BOMB_BLACK, outline=INK)
    d.ellipse([9, 12, 15, 18], fill=BOMB_BLACK_LIGHT)
    # fuse
    d.line([(18, 18 - r), (22, 6), (26, 10)], fill=FUSE_ORANGE, width=2)
    spark_color = FUSE_SPARK if pulse % 2 == 0 else FUSE_ORANGE
    d.ellipse([24, 6, 30, 12], fill=spark_color, outline=INK)
    return img


def build_bomb():
    frames = [draw_bomb(0), draw_bomb(1), draw_bomb(2)]
    clips = {"fuse-tick": {"frames": [0, 1, 2, 1], "fps": 5}}
    return frames, clips


# ------------------------------------------------------------ Explosion ---

def draw_explosion(stage):
    img = frame()
    d = ImageDraw.Draw(img)
    cx, cy = 16, 16
    outer = 4 + stage * 6
    mid = max(1, outer - 5)
    core = max(1, outer - 9)
    d.ellipse([cx - outer, cy - outer, cx + outer, cy + outer], fill=FIRE_OUTER)
    d.ellipse([cx - mid, cy - mid, cx + mid, cy + mid], fill=FIRE_MID)
    d.ellipse([cx - core, cy - core, cx + core, cy + core], fill=FIRE_CORE)
    for i in range(6):
        angle = math.pi * 2 * i / 6 + stage
        x = cx + math.cos(angle) * (outer + 1)
        y = cy + math.sin(angle) * (outer + 1)
        d.ellipse([x - 1, y - 1, x + 1, y + 1], fill=FIRE_CORE)
    return img


def build_explosion():
    frames = [draw_explosion(0), draw_explosion(1), draw_explosion(2), draw_explosion(1)]
    clips = {"burst": {"frames": [0, 1, 2, 3], "fps": 12}}
    return frames, clips


# ------------------------------------------------------------------ Tiles ---

def draw_wall_indestructible():
    img = frame()
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 31, 31], fill=WALL_STONE)
    for row in range(4):
        offset = 8 if row % 2 else 0
        for col in range(-1, 5):
            x = col * 8 + offset
            y = row * 8
            d.rectangle([x, y, x + 7, y + 7], outline=WALL_STONE_DARK)
    d.line([(0, 0), (31, 0)], fill=WALL_STONE_LIGHT)
    d.line([(0, 0), (0, 31)], fill=WALL_STONE_LIGHT)
    d.line([(0, 31), (31, 31)], fill=WALL_STONE_DARK)
    d.line([(31, 0), (31, 31)], fill=WALL_STONE_DARK)
    return img


def draw_wall_breakable():
    img = frame()
    d = ImageDraw.Draw(img)
    d.rectangle([1, 1, 30, 30], fill=CRATE_BROWN, outline=INK)
    d.rectangle([1, 1, 30, 30], outline=CRATE_BROWN_DARK)
    d.line([(1, 10), (30, 10)], fill=CRATE_BROWN_DARK, width=2)
    d.line([(1, 21), (30, 21)], fill=CRATE_BROWN_DARK, width=2)
    d.line([(10, 1), (10, 30)], fill=CRATE_BROWN_DARK, width=2)
    d.line([(21, 1), (21, 30)], fill=CRATE_BROWN_DARK, width=2)
    d.rectangle([3, 3, 8, 8], fill=CRATE_BROWN_LIGHT)
    d.rectangle([23, 23, 28, 28], fill=CRATE_BROWN_LIGHT)
    return img


def draw_floor(variant):
    img = frame()
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 31, 31], fill=FLOOR_GREEN)
    if variant:
        d.rectangle([0, 0, 15, 15], fill=FLOOR_GREEN_DARK)
        d.rectangle([16, 16, 31, 31], fill=FLOOR_GREEN_DARK)
    else:
        d.rectangle([16, 0, 31, 15], fill=FLOOR_GREEN_DARK)
        d.rectangle([0, 16, 15, 31], fill=FLOOR_GREEN_DARK)
    return img


def build_tile(drawer_fn, args_list):
    frames = [drawer_fn(*a) for a in args_list]
    clips = {"idle": {"frames": list(range(len(frames))), "fps": 1}}
    return frames, clips


# --------------------------------------------------------------- Power-ups ---

def draw_powerup_base(sparkle, draw_icon):
    img = frame()
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([2, 2, 29, 29], radius=8, fill=(255, 255, 255, 40), outline=WHITE)
    draw_icon(d)
    if sparkle:
        d.point([(5, 5), (27, 6), (6, 27), (27, 27)], fill=WHITE)
    return img


def icon_bomb_up(d):
    d.ellipse([9, 12, 23, 26], fill=BOMB_BLACK, outline=INK)
    d.line([(16, 12), (20, 5)], fill=FUSE_ORANGE, width=2)
    d.ellipse([18, 3, 23, 8], fill=FUSE_SPARK, outline=INK)
    d.text((11, 24), "+", fill=WHITE)


def icon_fire_up(d):
    d.polygon([(16, 4), (22, 16), (18, 16), (22, 26), (10, 15), (15, 15), (10, 4)], fill=FIRE_MID, outline=INK)
    d.polygon([(16, 10), (19, 17), (16, 22), (13, 17)], fill=FIRE_CORE)


def icon_speed_up(d):
    for i, x in enumerate((6, 14, 22)):
        d.polygon([(x, 8 + i), (x + 10, 16), (x, 24 - i)], fill=SUIT_BLUE_LIGHT, outline=INK)


def icon_jump_up(d):
    d.arc([6, 10, 26, 30], start=200, end=340, fill=SUIT_BLUE_LIGHT, width=3)
    d.polygon([(16, 4), (11, 13), (21, 13)], fill=WHITE, outline=INK)


def build_powerup(icon_fn):
    frames = [
        draw_powerup_base(False, icon_fn),
        draw_powerup_base(True, icon_fn),
    ]
    clips = {"idle": {"frames": [0, 1], "fps": 1.5}}
    return frames, clips


def build_icon(size):
    player = draw_player("down", 0)
    icon = Image.new("RGBA", (size, size), (30, 60, 30, 255))
    scaled = player.resize((size - 6, size - 6), Image.NEAREST)
    icon.paste(scaled, (3, 3), scaled)
    return icon


def main():
    save_sheet("player", *build_player())
    save_sheet("enemy", *build_enemy())
    save_sheet("bomb", *build_bomb())
    save_sheet("explosion", *build_explosion())
    save_sheet("tile-indestructible", *build_tile(lambda: draw_wall_indestructible(), [()]))
    save_sheet("tile-breakable", *build_tile(lambda: draw_wall_breakable(), [()]))
    save_sheet("tile-floor", *build_tile(draw_floor, [(False,), (True,)]))
    save_sheet("powerup-bomb", *build_powerup(icon_bomb_up))
    save_sheet("powerup-fire", *build_powerup(icon_fire_up))
    save_sheet("powerup-speed", *build_powerup(icon_speed_up))
    save_sheet("powerup-jump", *build_powerup(icon_jump_up))

    for size in (180, 192, 512):
        icon = build_icon(size)
        path = os.path.join(OUT_DIR, f"icon-{size}.png")
        icon.save(path)
        print(f"wrote icon-{size}.png")


if __name__ == "__main__":
    main()
