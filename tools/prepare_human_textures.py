"""Prepare tint-ready avatar textures from the MakeHuman CC0 system assets.

    python tools/prepare_human_textures.py <makehuman_system_assets> <build_dir>

Every texture is turned into a neutral detail map so the runtime can tint it
with the player's chosen skin, hair, eye or clothing colour:

* skin: per-channel division by the median skin colour in linear light, so
  lips, creases and pores keep their relative colour while the tone goes;
* hair, eyebrows: luminance normalised to a fixed mean, alpha kept;
* clothing tops: the garment's ambient-occlusion fold map only, so printed
  logos never reach the game; bottoms and shoes keep their fabric weave;
* eyes: the iris becomes grey detail with an iris mask in the alpha channel.

All maps are downsized for mobile (1024 px for skin, hair and clothing).
"""
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageFilter

SRC = Path(sys.argv[1])
OUT = Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
GAIN = .6  # linear mean the runtime divides back out


def lin(a):
    return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)


def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)


def load(path, size, mode='RGB'):
    image = Image.open(path).convert(mode)
    if size and image.size[0] > size:
        image = image.resize((size, size), Image.LANCZOS)
    return np.asarray(image).astype(np.float64) / 255


def save(array, name):
    data = (np.clip(array, 0, 1) * 255 + .5).astype(np.uint8)
    Image.fromarray(data).save(OUT / name)
    print('wrote', name)


def skin(source, name):
    rgb = lin(load(SRC / source, 1024))
    h, w, _ = rgb.shape
    # The MakeHuman watermark sits in an unused corner of the atlas.
    rgb[int(h * .76):, int(w * .955):] = np.median(rgb.reshape(-1, 3), 0)
    median = np.median(rgb.reshape(-1, 3), 0)
    detail = rgb / median * GAIN
    # Soften baked ethnic tint so every chosen tone reads as natural skin.
    grey = detail.mean(2, keepdims=True)
    save(srgb(grey + (detail - grey) * .9), name)


def luminance_detail(source, name, size=1024, alpha_source=None):
    rgba = load(SRC / source, size, 'RGBA')
    rgb = lin(rgba[..., :3])
    lum = rgb @ np.array([.2126, .7152, .0722])
    alpha = rgba[..., 3] if alpha_source is None else alpha_source
    weight = alpha > .5 if alpha.min() < .99 else np.ones_like(alpha, bool)
    mean = lum[weight].mean() if weight.any() else lum.mean()
    detail = np.clip(lum / mean * GAIN, 0, 1)
    out = np.dstack([srgb(detail)] * 3 + ([alpha] if alpha.min() < .99 else []))
    save(out, name)


def fold_detail(ao_source, name):
    ao = load(SRC / ao_source, 1024, 'L')
    lum = lin(ao)
    detail = np.clip(lum / np.median(lum) * GAIN, 0, 1)
    save(np.dstack([srgb(detail)] * 3), name)


def eyes(source, name):
    rgba = load(SRC / source, 512, 'RGBA')
    rgb = rgba[..., :3]
    sat = rgb.max(2) - rgb.min(2)
    h, w = sat.shape
    yy, xx = np.mgrid[0:h, 0:w] / h
    mask = (sat > .14) & ~((xx > .82) & (yy > .82))
    soft = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2))) / 255
    lum = lin(rgb) @ np.array([.2126, .7152, .0722])
    iris = srgb(np.clip(lum / max(lum[mask].mean(), 1e-4) * .32, 0, 1))
    grey = rgb * (1 - soft[..., None]) + iris[..., None] * soft[..., None]
    # Swatch corner is never sampled; fill it with sclera white.
    grey[(xx > .82) & (yy > .82)] = np.median(rgb[~mask], 0)
    save(np.dstack([grey, soft]), name)


skin('skins/young_caucasian_female/young_lightskinned_female_diffuse.png', 'skin_female.png')
skin('skins/young_caucasian_male/young_lightskinned_male_diffuse.png', 'skin_male.png')
eyes('eyes/materials/brown_eye.png', 'eyes.png')
for brow in ('eyebrow001', 'eyebrow009'):
    luminance_detail(f'eyebrows/{brow}/{brow}.png', f'{brow}.png', 512)
Image.open(SRC / 'eyelashes/eyelashes02/eyelashes02.png').convert('RGBA').resize((256, 256), Image.LANCZOS).save(OUT / 'eyelashes.png')

HAIR = {'bob02': 'bob02_diffuse.png', 'short02': 'short02_diffuse.png', 'short03': 'short03_diffuse.png',
        'short04': 'short04_diffuse.png', 'long01': 'long01_diffuse.png', 'ponytail01': 'ponytail01_diffuse.png',
        'afro01': 'afro_diffuse.png', 'braid01': 'braid01_diffuse.png'}
for style, file in HAIR.items():
    luminance_detail(f'hair/{style}/{file}', f'hair_{style}.png')

GARMENTS = ['female_casualsuit01', 'female_casualsuit02', 'female_elegantsuit01', 'female_sportsuit01',
            'male_casualsuit02', 'male_casualsuit03', 'male_casualsuit04', 'male_casualsuit05',
            'male_casualsuit06', 'male_elegantsuit01']
for garment in GARMENTS:
    folder = SRC / 'clothes' / garment
    luminance_detail(f'clothes/{garment}/{garment}_diffuse.png', f'{garment}_weave.png')
    if (folder / f'{garment}_ao.png').exists():
        fold_detail(f'clothes/{garment}/{garment}_ao.png', f'{garment}_folds.png')
for shoe in ('shoes04', 'shoes06'):
    luminance_detail(f'clothes/{shoe}/{shoe}_diffuse.png', f'{shoe}.png', 512)
