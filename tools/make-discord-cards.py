#!/usr/bin/env python3
"""Makes the small bordered card pictures the Discord bot joins together (images/discord-cards).
Run it from the main folder after adding or changing cards:  python3 tools/make-discord-cards.py
Cards without one still work: that pull just shows as separate pictures.

Every picture is saved with identical JPEG settings on purpose: functions/lib/card-strip.js joins them
without re-compressing, which only works when size, quality and restart markers all match."""
import json, os, sys
from PIL import Image, ImageDraw, ImageFilter, ImageStat

OUT = "images/discord-cards"
UNIT, HEIGHT = 128, 352                 # an upright card is 2 units wide, a sideways card is 4
BG = (11, 11, 13)
COLORS = {"common": "#8b8b93", "rare": "#4a90e2", "legendary": "#f5c542", "sticker": "#b57bff", "lyrics": "#4cc3ff"}
SAVE = dict(quality=84, subsampling="4:2:0", optimize=False, progressive=False, restart_marker_blocks=UNIT // 16)
S = 3                                   # draw corners bigger, then shrink, so they are smooth

def first_picture(path):
    im = Image.open(path)
    if getattr(im, "n_frames", 1) > 1:
        frames = im.n_frames
        pic = im.convert("RGBA")
        if ImageStat.Stat(pic.convert("L")).mean[0] < 20:      # starts on black: use the middle instead
            im.seek(frames // 2); pic = im.convert("RGBA")
        return pic
    return im.convert("RGBA")

def mask(size, r):
    m = Image.new("L", (size[0] * S, size[1] * S))
    ImageDraw.Draw(m).rounded_rectangle((0, 0, size[0] * S - 1, size[1] * S - 1), r * S, fill=255)
    return m.resize(size, Image.LANCZOS)

def cover(im, size):
    k = max(size[0] / im.width, size[1] / im.height)
    im = im.resize((max(size[0], round(im.width * k)), max(size[1], round(im.height * k))), Image.LANCZOS)
    x, y = (im.width - size[0]) // 2, (im.height - size[1]) // 2
    return im.crop((x, y, x + size[0], y + size[1]))

def make_sticker(im):
    """Stickers are see-through, so the border follows the shape of the sticker instead of being a box."""
    im = im.crop(im.getchannel("A").point(lambda a: 255 if a > 40 else 0).getbbox() or (0, 0, *im.size))
    slot, room = (UNIT * 2, HEIGHT), (228, 324)
    k = min(room[0] / im.width, room[1] / im.height)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    layer = Image.new("RGBA", slot)
    layer.paste(im, ((slot[0] - im.width) // 2, (slot[1] - im.height) // 2))
    alpha = layer.getchannel("A")
    grow = lambda px: alpha.filter(ImageFilter.MaxFilter(px * 2 + 1)).filter(ImageFilter.GaussianBlur(1))
    canvas = Image.new("RGB", slot, BG)
    canvas.paste(COLORS["sticker"], (0, 0), grow(6))
    canvas.paste("#ffffff", (0, 0), grow(3))
    canvas.paste(layer, (0, 0), alpha)
    return canvas

def make(im, rarity, frame=None):
    if rarity == "sticker" and im.getchannel("A").getextrema()[0] < 40: return make_sticker(im)
    ratio = im.width / im.height
    wide, square = ratio > 1.05, abs(ratio - 1) <= 0.05
    slot = (UNIT * (4 if wide else 2), HEIGHT)
    box = (476, 340) if wide else (244, 244) if square else (244, 340)
    canvas = Image.new("RGB", slot, BG)
    at = ((slot[0] - box[0]) // 2, (slot[1] - box[1]) // 2)
    b = 0 if frame else 6
    if not frame: canvas.paste(COLORS[rarity], at, mask(box, 14))
    inner = (box[0] - 2 * b, box[1] - 2 * b)
    art = cover(im, inner)
    under = Image.new("RGBA", inner, BG + (255,)); under.alpha_composite(art)
    if frame: under.alpha_composite(frame[wide].resize(inner, Image.LANCZOS))
    canvas.paste(under.convert("RGB"), (at[0] + b, at[1] + b), mask(inner, 9 if b else 14))
    return canvas

def main():
    frames = {w: Image.open(f"images/card-frames/{n}.gif").convert("RGBA") for w, n in ((False, "candy"), (True, "candy-wide"))}
    os.makedirs(OUT, exist_ok=True)
    Image.new("RGB", (UNIT, HEIGHT), BG).save(f"{OUT}/blank.jpg", "JPEG", **SAVE)
    made = 0
    for p in json.load(open("packs/packs.json"))["packs"]:
        for rarity, cards in (p.get("cards") or {}).items():
            for rel in cards:
                src = f"packs/{p['id']}/{rel}"
                for framed in ([False, True] if rarity in ("rare", "legendary") else [False]):
                    out = f"{OUT}/{p['id']}/{rel}{'.framed' if framed else ''}.jpg"
                    if "--all" not in sys.argv and os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(src): continue
                    im = first_picture(src)
                    os.makedirs(os.path.dirname(out), exist_ok=True)
                    make(im, rarity, frames if framed else None).save(out, "JPEG", **SAVE)
                    made += 1
    print(f"Made {made} pictures")

if __name__ == "__main__": main()
