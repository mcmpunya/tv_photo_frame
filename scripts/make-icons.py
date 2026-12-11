"""Generate launcher icons + TV banner for the TV Photo Frame APK."""
from PIL import Image, ImageDraw, ImageFont
import os

RES = "/home/z/my-project/android/res"
ORANGE = (255, 105, 0)
ORANGE_LIGHT = (255, 138, 61)
DARK = (23, 23, 29)
WHITE = (255, 255, 255)
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def rounded_rect(draw, xy, radius, fill):
    draw.rounded_rectangle(xy, radius=radius, fill=fill)


def draw_launcher(size: int) -> Image.Image:
    """Dark rounded square, orange 'photo' with white sun + mountains."""
    s = size * 4  # supersample
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # Background card
    rounded_rect(d, (0, 0, s - 1, s - 1), int(s * 0.22), DARK + (255,))

    # Photo area
    m = int(s * 0.16)
    photo = [m, m, s - m, s - m]
    radius = int(s * 0.08)

    # Orange gradient photo background (vertical interpolation)
    grad = Image.new("RGBA", (photo[2] - photo[0], photo[3] - photo[1]))
    gd = ImageDraw.Draw(grad)
    top, bottom = ORANGE_LIGHT, ORANGE
    h = grad.height
    for y in range(h):
        t = y / max(h - 1, 1)
        c = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)) + (255,)
        gd.line([(0, y), (grad.width, y)], fill=c)
    mask = Image.new("L", grad.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, grad.width - 1, grad.height - 1), radius=radius, fill=255)
    img.paste(grad, (photo[0], photo[1]), mask)

    # Sun
    sr = int(s * 0.075)
    sx, sy = int(s * 0.68), int(s * 0.34)
    d.ellipse((sx - sr, sy - sr, sx + sr, sy + sr), fill=WHITE + (255,))

    # Mountains (two triangles) clipped inside the photo area
    mh = int(s * 0.30)
    base_y = photo[3] - int(s * 0.02)
    d.polygon([
        (photo[0] + int(s * 0.02), base_y),
        (photo[0] + int(s * 0.34), base_y - mh),
        (photo[0] + int(s * 0.62), base_y),
    ], fill=WHITE + (255,))
    d.polygon([
        (photo[0] + int(s * 0.42), base_y),
        (photo[0] + int(s * 0.66), base_y - int(mh * 0.72)),
        (photo[2] - int(s * 0.02), base_y),
    ], fill=(255, 255, 255, 200))

    return img.resize((size, size), Image.LANCZOS)


def draw_banner() -> Image.Image:
    w, h = 320, 180
    s = 4
    img = Image.new("RGBA", (w * s, h * s), DARK + (255,))
    d = ImageDraw.Draw(img)

    rounded_rect(d, (int(28 * s), int(46 * s), int(92 * s), int(134 * s)), int(12 * s), ORANGE + (255,))
    # white frame inside the orange tile
    rounded_rect(d, (int(38 * s), int(56 * s), int(82 * s), int(124 * s)), int(6 * s), DARK + (255,))
    rounded_rect(d, (int(44 * s), int(62 * s), int(76 * s), int(118 * s)), int(4 * s), ORANGE_LIGHT + (255,))
    d.ellipse((int(56 * s), int(70 * s), int(66 * s), int(80 * s)), fill=WHITE + (255,))
    d.polygon([(int(46 * s), int(116 * s)), (int(60 * s), int(88 * s)), (int(74 * s), int(116 * s))],
              fill=WHITE + (255,))

    try:
        f1 = ImageFont.truetype(FONT_BOLD, int(30 * s))
        f2 = ImageFont.truetype(FONT_BOLD, int(15 * s))
    except Exception:
        f1 = f2 = ImageFont.load_default()

    d.text((int(112 * s), int(72 * s)), "TV Photo Frame", font=f1, fill=WHITE + (255,))
    d.text((int(113 * s), int(102 * s)), "Xiaomi TV Edition", font=f2,
           fill=(157, 157, 168, 255))

    return img.resize((w, h), Image.LANCZOS)


DENSITIES = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}

for folder, size in DENSITIES.items():
    path = os.path.join(RES, folder)
    os.makedirs(path, exist_ok=True)
    draw_launcher(size).save(os.path.join(path, "ic_launcher.png"))

os.makedirs(os.path.join(RES, "drawable"), exist_ok=True)
draw_banner().save(os.path.join(RES, "drawable", "banner.png"))
print("icons + banner generated")
