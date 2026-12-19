"""Seeded, repeating material maps embedded in the circuit GLBs."""
import math
import random
from PIL import Image, ImageDraw, ImageChops, ImageOps


def noise(rng, size, scale):
    """Bicubic interpolation with a wrapped two-texel border."""
    w, h = (d // scale for d in size)
    src = Image.frombytes('L', (w, h), rng.randbytes(w*h))
    if scale == 1:
        return src
    pad = Image.new('L', (w+4, h+4))
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            pad.paste(src, (2+i*w, 2+j*h))
    return pad.resize(size, Image.Resampling.BICUBIC, (2, 2, w+2, h+2))


def asphalt_texture(level):
    rng = random.Random(17*level)
    w, h = size = (1024, 1024)
    base = {2: (83, 77, 75), 3: (115, 143, 163), 4: (55, 62, 78),
            5: (82, 87, 97), 6: (73, 73, 72)}[level]
    grain = Image.blend(noise(rng, size, 1), noise(rng, size, 3), .32)
    grain = Image.blend(grain, noise(rng, size, 32), .18)
    grain = Image.blend(grain, noise(rng, size, 128), .14)
    wear = []
    for j in range(h):
        y = j/h
        ruts = sum(math.exp(-((y-c)/.023)**2) for c in (.22, .34, .66, .78))
        edge = (abs(y-.5)*2)**6
        wear.append(round(128 - ruts*14 + edge*(62 if level==3 else 15) + rng.gauss(0, 2)))
    mask = Image.new('L', (1,h))
    mask.putdata(wear)
    grain = ImageChops.add(grain.point(lambda a: 128+(a-128)*.38), mask.resize(size), offset=-128)
    img = ImageOps.colorize(grain, tuple(max(0,c-60) for c in base),
                           tuple(c+60 for c in base), blackpoint=68, whitepoint=188)
    draw = ImageDraw.Draw(img, 'RGBA')
    for i in range(54):
        x,y = rng.randrange(w),rng.randrange(h)
        for _ in range(rng.randrange(4,20)):
            u,v = x+rng.randrange(-3,14),y+rng.randrange(-7,8)
            draw.line((x,y,u,v), (218,245,255,65) if level==3 else (22,20,20,68))
            x,y = u,v
    return img


def terrain_texture(level):
    rng = random.Random(80+level)
    size = (512,512)
    field = noise(rng, size, 1)
    for step, strength in [(3,.34),(12,.3),(32,.28),(128,.2)]:
        field = Image.blend(field, noise(rng, size, step), strength)
    if level == 2:
        ripples = Image.new('L', size)
        ripples.putdata([int(128+95*math.sin(math.tau*y/16+3*math.sin(math.tau*x/256)+
                              .7*math.cos(math.tau*(x+y)/64))) for y in range(512) for x in range(512)])
        field = Image.blend(field, ripples, .24)
    return ImageOps.colorize(field, '#717173' if level==6 else '#acadaf', '#ffffff')


def facade_texture():
    img = Image.new('RGB',(512,512),(8,13,26))
    draw = ImageDraw.Draw(img)
    rng = random.Random(412)
    for y in range(0,512,32):
        warm = rng.random() < .22
        draw.rectangle((0,y,511,y+2), (20,28,43))
        for x in range(0,512,16):
            lum = rng.choice((.07,.12,.12,.18,.48,.7,1))
            color = (255,198,124) if warm else (153,213,255)
            for k in range(3):
                draw.rectangle((x+2,y+6+6*k,x+14,y+11+6*k),
                               tuple(int(c*lum*(1-.23*k)) for c in color))
            if lum > .35:
                draw.rectangle((x+2,y+5,x+14,y+6), color)
    return img
