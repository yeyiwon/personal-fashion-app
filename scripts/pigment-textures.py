"""Bake three color-independent paint atlases. R = signed edge, G = height, B = density.
Rebuild with python3 scripts/pigment-textures.py (Python 3 and ffmpeg for PNG decoding).
"""
import math
from pathlib import Path
import random
import subprocess
import struct
import zlib

SIZE, HEIGHT, SLOTS = 224, 162, 5
OUT = Path(__file__).resolve().parents[1] / 'ui' / 'pigment'
TAU = math.tau
rng = random.Random(29)
grid = [rng.uniform(-1, 1) for _ in range(4096)]


def noise(x, y):
    i, j = math.floor(x), math.floor(y)
    u, v = x-i, y-j
    u, v = u*u*(3-2*u), v*v*(3-2*v)
    k = (i*19+j*73) % 4096
    a = grid[k]*(1-u) + grid[(k+19)%4096]*u
    b = grid[(k+73)%4096]*(1-u) + grid[(k+92)%4096]*u
    return a*(1-v)+b*v


def clamp(v):
    return max(0, min(1, v))


# The two neutral scans came from the approved palette artwork. Decode them only at bake time.
def plane(file, fmt, filters=None):
    transform=['-vf', filters] if filters else []
    return subprocess.check_output(['ffmpeg','-v','error','-i',str(OUT/file),*transform,'-f','rawvideo','-pix_fmt',fmt,'-'])

W, H = 189, 173
alpha = plane('brush-mask.png','ya8')[1::2]
relief = plane('brush-relief.png','gray')
# Five separate interior relief samples from the approved studio paint, stripped of hue.
knife = plane('knife-relief.png','gray')
soft_knife = plane('knife-relief.png','gray','gblur=sigma=1.7')
assert len(alpha) == len(relief) == W*H

def distance_to(inside):
    d = [0.0 if (a >= 128) == inside else 999.0 for a in alpha]
    for reverse in (False, True):
        step = -1 if reverse else 1
        for y in (range(H-1,-1,-1) if reverse else range(H)):
            for x in (range(W-1,-1,-1) if reverse else range(W)):
                i = y*W+x
                if 0 <= x-step < W: d[i] = min(d[i], d[i-step]+1)
                if 0 <= y-step < H:
                    j = i-step*W
                    d[i] = min(d[i], d[j]+1)
                    for dx in (-1,1):
                        if 0 <= x+dx < W: d[i] = min(d[i], d[j+dx]+1.4142)
    return d

edge_map = [a-b+(v/255-.5)*.6 for a,b,v in zip(distance_to(False),distance_to(True),alpha)]
def sample(field,x,y):
    x=max(0,min(W-1.001,x));y=max(0,min(H-1.001,y))
    i,j=int(x),int(y)
    u,v=x-i,y-j;k=j*W+i
    return (1-v)*((1-u)*field[k]+u*field[k+1])+v*((1-u)*field[k+W]+u*field[k+W+1])

def bake(material, slot, px, py):
    # Rotate into the original stroke's tangent/normal frame. A different load,
    # pressure profile and lift for each impression keep the five silhouettes distinct.
    x=(px+.5-SIZE*.5)/(SIZE*.408)
    y=(py+.5-HEIGHT*.5)/(HEIGHT*.393)
    if slot in (1,3): x=-x
    if slot in (2,3): y=-y
    pressure=(.10,-.19,.22,-.12,.07)[slot]
    bend=(.18,-.32,.08,.26,-.18)[slot]
    t=x+.08*y*(1-x*x)
    cross=(y-bend*(x*x-.35)-.09*math.sin(2.4*x+slot))/(1+pressure*max(-1,min(1,x)))
    sx=98+72*t+25*cross
    sy=85-66*t+27*cross
    # Soften isolated dry bristle pits at the contour, retaining the broad broken edge.
    signed=(sample(edge_map,sx,sy)*2+sample(edge_map,sx+1.6,sy)+sample(edge_map,sx-1.6,sy)
            +sample(edge_map,sx,sy+1.6)+sample(edge_map,sx,sy-1.6))/6
    if signed < -16: return bytes((0,0,0))
    fiber=sample(relief,sx,sy)/255-.49
    tx=max(0,min(143,int((x*.43+.5)*144)))
    ty=max(0,min(95,int((y*.44+.5)*96)))
    k=ty*720+slot*144+tx
    knife_load=(.26*knife[k]+.74*soft_knife[k])/255-.50
    # Asymmetric palette-knife turnover: one shallow face and a narrow lifted crest.
    crease=cross-(.15*slot-.39)-(.15-.09*slot)*t*t-.16*t
    span=math.exp(-((t-.18*slot+.3)/.7)**4)
    fold=span*math.exp(-(crease/(.032 if crease<0 else .20))**2)
    load=noise(t*2+slot*3,cross*2.7-slot)
    paper=noise(sx*.49,sy*.54)
    # The height gradient of the measured stroke supplies the local surface normal.
    # Low-frequency pigment load is independent from topography and edge coverage.
    lip=math.exp(-((signed-2.1)/2.5)**2)*(.6+.35*load)
    ramp=clamp((signed+.7)/4.2)
    if material=='watercolor':
        signed+=1.3*load+.56*paper
        pool=math.exp(-((signed-1.8-load)/2.3)**2)
        height=.34+.09*fiber+.019*paper
        density=.57+.21*load+.06*paper+.20*knife_load+.15*fiber+.27*pool
    elif material=='creamy':
        height=ramp*(.49+.38*fiber+.35*knife_load+.11*fold+.035*load)+.075*lip
        density=.95+.038*load+.016*paper
    else:
        # A single pressure fold follows the knife tip and dissipates before the heel.
        height=ramp*(.45+.51*fiber+.55*knife_load+.28*fold+.045*load)+.12*lip
        density=.94+.043*load+.018*paper
    return bytes(round(255*clamp(v)) for v in (.5+signed*.035,height,density))


def chunk(tag, data):
    return struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data))


for mode in ('creamy','watercolor','impasto'):
    rows = bytearray()
    for y in range(HEIGHT):
        rows.append(0)
        for s in range(SLOTS):
            for x in range(SIZE):
                rows.extend(bake(mode,s,x,y))
    header = struct.pack('>IIBBBBB',SIZE*SLOTS,HEIGHT,8,2,0,0,0)
    (OUT/(mode+'.png')).write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',header)+chunk(b'IDAT',zlib.compress(rows,9))+chunk(b'IEND',b''))
