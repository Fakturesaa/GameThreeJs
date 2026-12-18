"""Trackside architecture and landscape, batched by material for mobile GPUs."""
import math
import random
from collections import defaultdict


def add_scenery(level, points, width, mesh):
    rng = random.Random(level)
    batches = defaultdict(list)
    timber = (.25, .12, .055)
    ivory = (.89, .81, .64)
    slate = (.13, .19, .23)
    red = (.64, .10, .045)
    forest = (.055, .23, .13)
    moss = (.15, .36, .15)
    water = (.025, .42, .52)

    def tower(name, x, z, profile, sides=10, phase=0):
        # Each profile row gives elevation, radii and the colour of its upper faces.
        rings = []
        for y, rx, rz, color in profile:
            ring = [(x+rx*math.cos(phase+i*math.tau/sides), y,
                     z+rz*math.sin(phase+i*math.tau/sides)) for i in range(sides)]
            if rings:
                lower = rings[-1]
                for i in range(sides):
                    j = (i+1) % sides
                    batches[name,color].extend([lower[i],ring[i],lower[j],lower[j],ring[i],ring[j]])
            rings.append(ring)
        for i in range(1,sides-1):
            batches[name,color].extend([ring[0],ring[i+1],ring[i]])

    def box(name, x, z, y, sx, sz, height, color):
        tower(name,x,z,[(y,sx*.7071,sz*.7071,color),(y+height,sx*.7071,sz*.7071,color)],4,math.pi/4)

    ground = [(.63,.50,.29),(.29,.42,.18),(.24,.39,.24),(.58,.31,.16),(.22,.35,.26)][level-2]
    box('Meadow',0,0,-.09,1100,1100,.095,ground)
    # Layered silhouettes surround the entire circuit.
    for i in range(24):
        t = i*math.tau/24
        r = rng.uniform(370,440)
        h = rng.uniform(18,62) * (1.65 if level in (5,6) else 1)
        rock = (.52,.22,.13) if level==5 else (.22,.32,.29)
        cap = (.86,.89,.84) if level==6 else (.71,.38,.20) if level==5 else moss
        tower('Ridgeline',r*math.cos(t),r*math.sin(t),
              [(0,64,47,rock),(h*.62,34,26,rock),(h,12 if level==5 else 1,8 if level==5 else 1,cap)],7,t)

    # Landmarks occupy the infield, away from all racing lanes.
    if level in (2,4):
        tower('Lagoon',0,0,[(.012,65,40,ivory),(.015,59,36,water)],48)
    if level==2:
        tower('Lighthouse',-12,0,[(0,8,8,ivory),(4,7,7,slate),(16,5,5,ivory),
              (23,4.5,4.5,red),(32,4,4,ivory),(33,6,6,slate),(38,4,4,(.97,.71,.26)),(41,.2,.2,red)])
        for i in range(4):
            x=12+i*8
            box('Pier',x,8,.9,8,4,.6,timber)
            box('Pilings',x,8,0,.8,3,.9,slate)
    if level==3:
        for x,z in [(-42,-5),(0,15),(40,-8)]:
            tower('Mill',x,z,[(0,5,5,ivory),(16,3.4,3.4,ivory),(20,.2,.2,red)])
            for i in range(4):
                t=.34+i*math.pi/2
                def sail(r,w):
                    return (x+r*math.cos(t)-w*math.sin(t),15+r*math.sin(t)+w*math.cos(t),z+4)
                a,b,c,d=sail(.4,0),sail(12,0),sail(12,2),sail(4,1.2)
                batches['Sails',ivory].extend([a,b,c,a,c,d])
    if level==4:
        tower('Island',0,0,[(0,24,15,slate),(1,21,13,moss)],22)
        for i in range(4):
            y=1+i*6
            size=16-2.6*i
            box('Temple',0,0,y,size,size,4,red)
            tower('Temple_Roof',0,0,[(y+4,size,size,slate),(y+6,size*.54,size*.54,slate)],4,math.pi/4)
        tower('Spire',0,0,[(25,1,1,ivory),(31,.05,.05,ivory)])
    if level==5:
        for x in (-17,17):
            tower('Sandstone',x,0,[(0,16,14,red),(7,12,11,red),(21,9,9,(.72,.34,.17)),(30,8,8,(.54,.24,.12))],7)
        box('Stone_Bridge',0,0,21,36,12,8,(.70,.33,.17))
    if level==6:
        for i in range(5):
            x=-36+i*18
            box('Lodge',x,0,0,13,9,5,timber)
            tower('Lodge_Roof',x,0,[(5,11,8,slate),(9,1,.7,ivory)],4,math.pi/4)

    for i in range(300):
        x,z=rng.uniform(-285,285),rng.uniform(-212,210)
        if -123 < x < 112 and 76 < z < 162:
            continue
        if (x/75)**2+(z/46)**2 < 1 or min(math.hypot(x-a,z-b) for a,b in points)<width/2+8:
            continue
        h=rng.uniform(5,12)
        if level==5:
            tower('Rock',x,z,[(0,h*.47,h*.4,red),(h*.4,h*.39,h*.36,red),(h*.65,h*.17,h*.15,(.72,.38,.2))],6)
        else:
            tower('Trunks',x,z,[(0,.45,.45,timber),(h*.65,.35,.35,timber)],6)
            if level==2:
                for j in range(7):
                    t=j*math.tau/7+i
                    a=(x,h*.67,z)
                    b=(x+2*math.cos(t)-math.sin(t),h*.8,z+2*math.sin(t)+math.cos(t))
                    c=(x+5*math.cos(t),h*.48,z+5*math.sin(t))
                    d=(x+2*math.cos(t)+math.sin(t),h*.8,z+2*math.sin(t)-math.cos(t))
                    batches['Palms',moss].extend([a,b,c,a,c,d])
            else:
                tower('Canopy',x,z,[(h*.33,h*.35,h*.32,forest),(h*.68,h*.13,h*.15,forest),
                      (h*.66,h*.24,h*.23,moss),(h,.05,.05,moss)],8)
    for (name,color),vertices in batches.items():
        mesh(name,vertices,[(0,0)]*len(vertices),color)
