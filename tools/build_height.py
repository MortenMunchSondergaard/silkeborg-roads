#!/usr/bin/env python3
"""Henter hoejdedata (Terrarium-fliser, aabne data) og laver data/height.bin: Int16 decimeter i et 16 m-gitter."""
import math, os, struct, zlib, subprocess, array

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEM = os.path.join(ROOT, 'data', 'dem')
LAT0, LON0 = 56.1685, 9.5485
KX = 111320 * math.cos(math.radians(LAT0)); KZ = 110574
Z = 13
X0, Z0, CELL, NX, NZ = -4400, -8400, 16, 1176, 1125
TX = range(4311, 4319); TY = range(2540, 2548)


def read_png(path):
    d = open(path, 'rb').read()
    pos, idat, w, h = 8, b'', 0, 0
    while pos < len(d):
        ln, typ = struct.unpack('>I4s', d[pos:pos + 8])
        body = d[pos + 8:pos + 8 + ln]
        if typ == b'IHDR':
            w, h, bd, ct = struct.unpack('>IIBB', body[:10])
            assert bd == 8 and ct in (2, 6), (bd, ct)
            bpp = 3 if ct == 2 else 4
        elif typ == b'IDAT':
            idat += body
        pos += 12 + ln
    raw = zlib.decompress(idat)
    stride = w * bpp
    out = bytearray(h * stride)
    prev = bytearray(stride)
    p = 0
    for y in range(h):
        f = raw[p]; p += 1
        line = bytearray(raw[p:p + stride]); p += stride
        if f == 1:
            for i in range(bpp, stride): line[i] = (line[i] + line[i - bpp]) & 255
        elif f == 2:
            for i in range(stride): line[i] = (line[i] + prev[i]) & 255
        elif f == 3:
            for i in range(stride):
                a = line[i - bpp] if i >= bpp else 0
                line[i] = (line[i] + ((a + prev[i]) >> 1)) & 255
        elif f == 4:
            for i in range(stride):
                a = line[i - bpp] if i >= bpp else 0
                b = prev[i]; c = prev[i - bpp] if i >= bpp else 0
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[i] = (line[i] + pr) & 255
        out[y * stride:(y + 1) * stride] = line
        prev = line
    return w, h, bpp, out


os.makedirs(DEM, exist_ok=True)
tiles = {}
for tx in TX:
    for ty in TY:
        fn = os.path.join(DEM, f'{Z}_{tx}_{ty}.png')
        if not os.path.exists(fn) or os.path.getsize(fn) < 500:
            subprocess.run(['curl', '-sS', '-m', '60', '-o', fn,
                            f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{tx}/{ty}.png'], check=True)
        tiles[(tx, ty)] = read_png(fn)
print('fliser', len(tiles))


def elev_px(gx, gy):
    tx, ty = gx // 256, gy // 256
    t = tiles.get((tx, ty))
    if t is None:
        tx = min(max(tx, TX[0]), TX[-1]); ty = min(max(ty, TY[0]), TY[-1])
        gx = min(max(gx, TX[0] * 256), TX[-1] * 256 + 255); gy = min(max(gy, TY[0] * 256), TY[-1] * 256 + 255)
        t = tiles[(tx, ty)]
    w, h, bpp, px = t
    i = ((gy % 256) * w + (gx % 256)) * bpp
    return px[i] * 256 + px[i + 1] + px[i + 2] / 256 - 32768


def elev(lat, lon):
    n = 2 ** Z
    fx = (lon + 180) / 360 * n * 256 - 0.5
    fy = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n * 256 - 0.5
    x0, y0 = math.floor(fx), math.floor(fy)
    u, v = fx - x0, fy - y0
    return (elev_px(x0, y0) * (1 - u) * (1 - v) + elev_px(x0 + 1, y0) * u * (1 - v)
            + elev_px(x0, y0 + 1) * (1 - u) * v + elev_px(x0 + 1, y0 + 1) * u * v)


g = [[0.0] * NX for _ in range(NZ)]
for j in range(NZ):
    lat = LAT0 - (Z0 + j * CELL) / KZ
    for i in range(NX):
        g[j][i] = elev(lat, LON0 + (X0 + i * CELL) / KX)
# let udglatning (fjerner trappetrin og stoej i kilden)
for _ in range(2):
    n = [row[:] for row in g]
    for j in range(1, NZ - 1):
        for i in range(1, NX - 1):
            n[j][i] = (g[j][i] * 4 + (g[j - 1][i] + g[j + 1][i] + g[j][i - 1] + g[j][i + 1]) * 2
                       + g[j - 1][i - 1] + g[j - 1][i + 1] + g[j + 1][i - 1] + g[j + 1][i + 1]) / 16
    g = n
flat = [v for row in g for v in row]
lo, hi = min(flat), max(flat)
a = array.array('h', [int(round(v * 10)) for v in flat])
open(os.path.join(ROOT, 'data', 'height.bin'), 'wb').write(a.tobytes())
print('hoejde min %.1f max %.1f m' % (lo, hi), 'gitter', NX, NZ)
def at(x, z): return g[int((z - Z0) / CELL)][int((x - X0) / CELL)]
print('raadhus %.1f  langsoe %.1f  voel %.1f' % (at(82, -255), at(-300, -700), at(9063, -2175)))
