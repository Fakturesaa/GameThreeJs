"""Continuous terrain with a clear road corridor and progressively coarser horizon."""
from bisect import bisect_right
from math import sin, cos, hypot, floor
from random import Random
from theme_textures import terrain_texture, noise


def mix(a,b,t):
    return tuple(u+(v-u)*t for u,v in zip(a,b))


def smooth(a,b,x):
    t = min(1,max(0,(x-a)/(b-a)))
    return t*t*(3-2*t)


def landscape(level, points, half, mesh):
    # Bucket the samples for the near-road mask. Distant terrain only needs a lower bound.
    cells = {}
    for x,z in points:
        for i in range(floor(x/48)-1, floor(x/48)+2):
            for j in range(floor(z/48)-1, floor(z/48)+2):
                cells.setdefault((i,j), []).append((x,z))

    def clearance(x,z):
        return min(48,min((hypot(x-u,z-v) for u,v in cells.get((floor(x/48),floor(z/48)),[])),
                          default=48))-half

    if level in (4,5):
        y = -.85 if level==5 else -.05
        mesh("Lagoon" if level==5 else "Main_Terrain",
             [(-800,y,-800),(-800,y,800),(800,y,-800),(800,y,800)], [(0,0),(0,80),(80,0),(80,80)],
             (.009,.235,.31) if level==5 else (.05,.059,.083), rough=.16 if level==5 else .75,
             indices=[0,1,2,2,1,3], normals=[(0,1,0)]*4)
        return clearance, lambda x,z: y

    rng = Random(194+level)
    # Three octaves of altitude plus a separate ridge mask for the snow line.
    maps = [noise(rng,(1536,1536),s).load() for s in (96,48,16,6)]
    positive = list(range(0,301,4))+list(range(306,451,8))+list(range(466,751,17))
    axis = [-v for v in positive[:0:-1]]+positive
    n = len(axis)
    vertices, normals, colors, indices = [], [], [], []
    for z in axis:
        for x in axis:
            a,b,c,d = (m[x+768,z+768]/255 for m in maps)
            r = hypot(x,z)
            gap = clearance(x,z)
            open_space = smooth(6.7,37,gap)
            distant = smooth(240,530,r) * open_space
            # A saddle in the east opens the sightline towards the rising sun.
            notch = smooth(0,285,x) * smooth(395,48,abs(z-110))
            distant *= 1-.79*notch
            ridges = 1-abs(.59*a+.28*b+.13*c-.53)*2
            if level==2:
                crest = .5+.5*sin(x*.058 + z*.038 + 3.5*a + 1.2*b)
                h = (crest**1.6 * (8+19*a) + 4*b + c) * open_space
                h += distant * (20+65*ridges+12*c)
                color = mix((.68,.31,.11), (1,.71,.35), .34+.42*a+.22*crest)
            elif level==3:
                h = open_space*(1.6+7*b+4*c+2*d+14*a*a)
                h += distant*(29+170*ridges**2+21*c+13*d)
            else:
                # The first bridge crosses a cut in the valley. The inner ridge
                # falls away on one side of the road and rises on the other.
                ravine = smooth(19,55,x)*smooth(151,109,x)*smooth(54,85,z)
                bank = 1-2*smooth(58,119,z)
                h = open_space*((21+31*a+16*b+8*c+4*d)*bank-8)
                h += distant*(16+159*ridges**2+34*c+13*d)
                h -= ravine*(45+14*c)
            vertices.append((x,h-.085,z))
            colors.append(color if level==2 else (a,b,c))

    def point(i,j):
        return vertices[min(n-1,max(0,j))*n+min(n-1,max(0,i))]

    for j in range(n):
        for i in range(n):
            k = j*n+i
            x,y,z = vertices[k]
            u,v = point(i-1,j),point(i+1,j)
            p,q = point(i,j-1),point(i,j+1)
            dx,dz = (v[1]-u[1])/(v[0]-u[0]),(q[1]-p[1])/(q[2]-p[2])
            ny = 1/hypot(dx,1,dz)
            normals.append((-dx*ny,ny,-dz*ny))
            if level != 2:
                a,b,c = colors[k]
                rock = mix((.085,.108,.152),(.34,.34,.36),c)
                if level == 3:
                    snow = smooth(.43,.77,ny+.15*a+.001*y)
                    colors[k] = mix(rock,(.84,.93,1),snow)
                else:
                    grass = mix((.047,.106,.038),(.36,.41,.109),a*.6+b*.4)
                    stone = mix(rock,grass,smooth(.48,.89,ny)*smooth(125,60,y))
                    colors[k] = mix(stone,(.84,.9,.96),smooth(142,212,y+40*c)*smooth(.25,.7,ny))
            if i<n-1 and j<n-1:
                indices.extend((k,k+n,k+1,k+1,k+n,k+n+1))

    mesh('Main_Terrain',vertices,[(x/19,z/19) for x,y,z in vertices],(1,1,1),
         image=terrain_texture(level),indices=indices,normals=normals,colors=colors)

    def ground(x,z):
        i,j = bisect_right(axis,x)-1,bisect_right(axis,z)-1
        u,v = (x-axis[i])/(axis[i+1]-axis[i]),(z-axis[j])/(axis[j+1]-axis[j])
        if u+v<=1:
            return (1-u-v)*point(i,j)[1]+u*point(i+1,j)[1]+v*point(i,j+1)[1]
        return (u+v-1)*point(i+1,j+1)[1]+(1-v)*point(i+1,j)[1]+(1-u)*point(i,j+1)[1]
    return clearance, ground
