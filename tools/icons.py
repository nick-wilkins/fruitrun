"""Make the app icons and the Google Play pictures from the art in tools/source and fastlane/header (needs Pillow)."""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SIZE = 1024

art = Image.open(ROOT / "tools/source/app-icon.png").convert("RGB")
icon = art.resize((SIZE, SIZE), Image.LANCZOS)
# The App Store refuses an icon with transparency.
icon.save(ROOT / "ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png", optimize=True)

# Android: a plain square and a round icon for old launchers, and a layer a newer launcher cuts to its own shape.
# That layer is the whole picture; a launcher shows the middle two thirds of it.
RES = ROOT / "android/app/src/main/res"
for name, scale in {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}.items():
    out = RES / f"mipmap-{name}"
    small = round(48 * scale)
    square = art.resize((small, small), Image.LANCZOS)
    square.save(out / "ic_launcher.png", optimize=True)
    mask = Image.new("L", (small * 4, small * 4), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, small * 4 - 1, small * 4 - 1), fill=255)
    round_icon = square.convert("RGBA")
    round_icon.putalpha(mask.resize((small, small), Image.LANCZOS))
    round_icon.save(out / "ic_launcher_round.png", optimize=True)
    layer = round(108 * scale)
    art.resize((layer, layer), Image.LANCZOS).save(out / "ic_launcher_foreground.png", optimize=True)

# Google Play's listing: its icon, and the wide picture across the top, cut from the middle of the header.
PLAY = ROOT / "fastlane/metadata/android/en-GB/images"
PLAY.mkdir(parents=True, exist_ok=True)
art.resize((512, 512), Image.LANCZOS).save(PLAY / "icon.png", optimize=True)
header = Image.open(ROOT / "fastlane/header/header-3840x1646.png").convert("RGB")
wide = round(header.height * 1024 / 500)
left = (header.width - wide) // 2
header.crop((left, 0, left + wide, header.height)).resize((1024, 500), Image.LANCZOS).save(PLAY / "featureGraphic.png", optimize=True)
