"""Lagoon circuit. The deck spans interconnected water basins."""
from math import cos,sin,tau,pi
from geometry import Batch, WHITE, STEEL, CYAN, PINK, GOLD
from landscape import mix


def park(mesh,solids,lights,clearance):
    slides,flow = Batch(),Batch()
    for i,(x,z) in enumerate(((73,151),(-31,55),(-135,-44),(10,-80),(175,7),(-132,169))):
        color = (GOLD,PINK,CYAN)[i%3]
        # Two enclosed flumes spiral from a common platform and empty into a pool.
        for j in range(2):
            path = []
            for k in range(93):
                t = k/92
                a = t*tau*1.42 + j*.25
                r = 10+4*j+3*t
                p = x+r*cos(a),22.5-21*t,z+r*sin(a)
                path.append(p)
                if k%14==0:
                    solids.taper(p[0],-1,p[2],.26,p[1]+1,.23,WHITE)
            slides.pipe(path,1.56,color if j==0 else (.025,.48,1),12,WHITE)
        solids.box(x+12,20.6,z+2,10,.68,10,WHITE)
        solids.box(x+12,25.5,z+2,12,.56,12,color)
        for dx in (8,16):
            for dz in (-2,6):
                solids.taper(x+dx,-1,z+dz,.28,26.5,.26,WHITE)
        for k in range(9):
            solids.box(x+12,1+2.3*k,z+2,7,.2,6,STEEL)
        # A tiled circular basin with an opening into the river.
        for k in range(28):
            a,b = k*tau/32,(k+1)*tau/32
            def rim(t,r,y):
                return x+r*cos(t),y,z+r*sin(t)
            solids.quad(rim(a,19,-1),rim(b,19,-1),rim(b,19,.22),rim(a,19,.22),CYAN)
            solids.quad(rim(a,19,.22),rim(b,19,.22),rim(b,20,.22),rim(a,20,.22),WHITE)

    # Lazy river with meandering parallel tile walls, connected to the main pool.
    for side in (-1,1):
        def bank(k,d,y):
            return -151+4*k,y,181+10*sin(k*.19)+side*d
        for k in range(82):
            solids.quad(bank(k,6,-1),bank(k,6,.24),bank(k+1,6,.24),bank(k+1,6,-1),CYAN)
            solids.quad(bank(k,6,.24),bank(k,7,.24),bank(k+1,7,.24),bank(k+1,6,.24),WHITE)
            if k%6==0:
                lights.box(*bank(k,6.45,.25),.45,.52,.45,GOLD)
    # Three flumes cross the opening straight high above the cars.
    for i,color in enumerate((PINK,GOLD,CYAN)):
        path = []
        for k in range(41):
            t = k/40
            p = 30+i*8+13*sin(5*t),17+i*3-7*t,67+80*t
            path.append(p)
            if k in (4,12,29,37) and clearance(p[0],p[2])>2:
                solids.taper(p[0],-1,p[2],.36,p[1]+1,.32,WHITE)
        # Continue each slide down to the splash pool on the far side.
        x,y,z = path[-1]
        for k in range(1,19):
            t = k/18
            p = x+4*sin(t*pi), y*(1-t)**1.25+.35*t, z+25*t
            path.append(p)
            if k in (6,12):
                solids.taper(p[0],-1,p[2],.29,p[1]+1,.27,WHITE)
        slides.pipe(path,1.64,color,16,WHITE)
        solids.box(30+i*8,15.3+i*3,64,8,.46,8,WHITE)
        for dx in (-3,3):
            solids.taper(30+i*8+dx,-1,63,.33,21+i*3,.3,WHITE)
        solids.box(30+i*8,20+i*3,64,8.3,.48,9,color)
        for j in range(6):
            solids.box(30+i*8,.8+j*2.3,63,6,.16,5.8,STEEL)
    # Floating lane dividers in the training pool.
    for n in range(5):
        for k in range(28):
            solids.taper(55+k*1.22,-.96,131+n*2.83,.23,.32,.19,WHITE if k%4<2 else PINK,6)
    slides.export(mesh,'Flumes',rough=.23,metal=.07)
    for x,z in ((10,133),(97,89),(-72,89),(-59,-30),(130,-105),(-177,-60)):
        solids.taper(x,-1,z,2.5,1.1,2.2,WHITE,16)
        for j in range(9):
            a = j*tau/9
            arc = [(x+cos(a)*k*.51,.16+sin(k*pi/12)*5.4-k*.09,z+sin(a)*k*.51)
                   for k in range(13)]
            flow.pipe(arc,.105,(.6,.94,1),5)
    for x,z in ((128,137),(-45,140),(-89,-57)):
        solids.box(x,-1,z,26,8.6,6,STEEL)
        for dx in (-13,13):
            solids.taper(x+dx,-1,z,1.26,10.6,1.12,WHITE,12)
            solids.taper(x+dx,9.6,z,2.2,1.43,.09,PINK,12)
        solids.box(x,7.6,z,27,.36,6.5,WHITE)
        for j in range(27):
            u = x-12+j*.88
            flow.quad((u,7.86,z-3.34),(u+.88,7.86,z-3.34),(u+.88,-1,z-4.5),
                      (u,-1,z-4.5),mix(CYAN,WHITE,.38+.28*sin(j*12)))
    flow.export(mesh,'Cascade',rough=.24)
    for x,z in ((-30,210),(52,210),(191,202),(-300,40),(19,-252),(109,-252),(324,20)):
        solids.box(x,-1,z,62,2,34,WHITE)
        for k in range(8):
            y = k*3.9+1
            solids.box(x,y,z,54,3.9,26,(.042,.23,.31))
            solids.box(x,y,z,58,.46,30,WHITE)
            lights.box(x,y+.48,z,58,.12,30,GOLD)
            for dx in range(-26,27,5):
                solids.box(x+dx,y,z,.36,4,29,WHITE)
        solids.box(x,32,z,61,.7,31,WHITE)

    # Sheltered bays with loungers and two-tone parasols on the promenade.
    for x,z in ((-24,126),(6,90),(155,128),(-110,125),(76,-195)):
        solids.box(x,-1,z,33,1.3,8,(.88,.76,.51))
        for j in range(5):
            u = x-13+j*6.5
            solids.taper(u,.3,z,.062,3,.062,STEEL)
            rim = solids.ring(u,2.78,z,2.48,12)
            for k in range(12):
                solids.tri(rim[k-1],(u,3.76,z),rim[k],WHITE if k%2 else PINK)
            for s in (-1,1):
                solids.box(u+s,.38,z,1,.28,2.9,CYAN)
                solids.box(u+s,.65,z+1,1,.49,.68,WHITE)
