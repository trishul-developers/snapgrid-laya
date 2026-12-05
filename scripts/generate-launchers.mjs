import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const baseDir = path.resolve('.');
const sourceIcon = path.join(baseDir, 'store-assets', 'icon-512.png');
const androidResDir = path.join(baseDir, 'android', 'app', 'src', 'main', 'res');

if (!fs.existsSync(sourceIcon)) {
  throw new Error(`Source icon not found: ${sourceIcon}`);
}

const pythonScript = `
import os
import sys
from PIL import Image, ImageDraw, ImageFilter

source_icon = sys.argv[1]
res_dir = sys.argv[2]

BG_RGBA = (11, 18, 32, 255)  # #0B1220 deep obsidian
FG_SCALE = 0.68

DENSITIES = [
    ("mdpi", 48, 108),
    ("hdpi", 72, 162),
    ("xhdpi", 96, 216),
    ("xxhdpi", 144, 324),
    ("xxxhdpi", 192, 432),
]

RESAMPLE = getattr(Image, "Resampling", Image).LANCZOS

src = Image.open(source_icon).convert("RGBA")

for name, size, fg_size in DENSITIES:
    out_dir = os.path.join(res_dir, f"mipmap-{name}")
    os.makedirs(out_dir, exist_ok=True)

    # 1. ic_launcher.png (full square LANCZOS resize)
    std_img = src.resize((size, size), RESAMPLE)
    std_img.save(os.path.join(out_dir, "ic_launcher.png"), "PNG", optimize=True)

    # 2. ic_launcher_round.png (4x supersampled antialiased circular mask)
    hi_size = size * 4
    hi_img = src.resize((hi_size, hi_size), RESAMPLE)
    mask = Image.new("L", (hi_size, hi_size), 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse((0, 0, hi_size - 1, hi_size - 1), fill=255)
    round_hi = Image.new("RGBA", (hi_size, hi_size), (0, 0, 0, 0))
    round_hi.paste(hi_img, (0, 0), mask)
    round_img = round_hi.resize((size, size), RESAMPLE)
    round_img.save(os.path.join(out_dir, "ic_launcher_round.png"), "PNG", optimize=True)

    # 3. ic_launcher_foreground.png (68% scaled & dead-centered on #0B1220 with soft edge blend)
    inner_size = max(1, round(fg_size * FG_SCALE))
    inner_img = src.resize((inner_size, inner_size), RESAMPLE)
    feather = max(2, round(inner_size * 0.04))
    inner_mask = Image.new("L", (inner_size, inner_size), 0)
    inner_draw = ImageDraw.Draw(inner_mask)
    inner_draw.rounded_rectangle(
        (feather, feather, inner_size - 1 - feather, inner_size - 1 - feather),
        radius=max(4, round(inner_size * 0.14)),
        fill=255,
    )
    inner_mask = inner_mask.filter(ImageFilter.GaussianBlur(radius=feather / 2))

    fg_canvas = Image.new("RGBA", (fg_size, fg_size), BG_RGBA)
    offset = (fg_size - inner_size) // 2
    fg_canvas.paste(inner_img, (offset, offset), inner_mask)
    fg_canvas.save(os.path.join(out_dir, "ic_launcher_foreground.png"), "PNG", optimize=True)

    print(
        f"Generated mipmap-{name}: std={size}x{size}, round={size}x{size}, fg={fg_size}x{fg_size}"
    )

print("All Android launcher mipmaps successfully updated from store-assets/icon-512.png!")
`;

const pythonBin = process.env.PYTHON_BIN || 'python3';
execFileSync(pythonBin, ['-c', pythonScript, sourceIcon, androidResDir], {
  stdio: 'inherit',
});
