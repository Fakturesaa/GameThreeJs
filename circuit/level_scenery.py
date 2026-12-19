"""Route-aware scenery, in metres. Only Main_Asphalt participates in driving physics."""
from math import sin, cos, tau, hypot, pi
from random import Random

from geometry import Batch, WHITE, STEEL, DARK, CYAN, PINK, GOLD, vegetation
from landscape import landscape, mix
from theme_textures import facade_texture
from circuit_facilities import label


def infrastructure(level, points, half, edge, strip, solids, lights):
    n = len(points)
    if level in (4,5,6):
        strip('Deck',-half-1.55,half+1.55,-.008,(.24,.29,.34),range(n),rough=.67)
    for side in (-1,1):
        def path(i,d,y):
            return edge(i,(half+d)*side,y)
        def wall(batch,i,d,y,h,color):
            batch.quad(path(i,d,y),path(i,d,h),path(i+1,d,h),path(i+1,d,y),color)
        for i in range(n):
            if level in (4,5,6):
                wall(solids,i,1.55,-1.35,0,STEEL)
                if level==4:
                    wall(solids,i,1.22,0,1.05,DARK)
                    wall(lights,i,1.19,.74,.88,CYAN if side==1 else PINK)
                else:
                    wall(solids,i,1.21,.46,.68,WHITE if level==5 else (.49,.53,.54))
                    wall(solids,i,1.21,.83,.96,STEEL)
                    if i%2==0:
                        solids.box(*path(i,1.33,-.04),.14,1.05,.14,STEEL)
                    if i%4==0:
                        lights.box(*path(i,1.19,.72),.17,.24,.17,GOLD if level==6 else CYAN)
            if level==4 and i%10==0:
                a = path(i,1.9,0)
                b = path(i,1.9,7.6)
                c = path(i,-1.42,8.6)
                solids.pipe([a,b,c],.116,STEEL)
                lights.pipe([path(i,-.32,8.23),c],.18,(.68,.87,1))
            if level in (2,3) and i%6==0:
                solids.box(*path(i,1.18,0),.14,1.2,.14,WHITE)
                solids.box(*path(i,1.18,.72),.16,.34,.16,DARK)
                lights.box(*path(i,1.18,.79),.172,.13,.172,GOLD)
            if level==3:
                # Snow berms of varying height right at the shoulder.
                def crest(j):
                    return path(j,2.86,.68+.24*sin(j*tau*21/n)+.16*cos(j*tau*43/n))
                solids.quad(path(i,1.42,-.06),crest(i),crest(i+1),path(i+1,1.42,-.06),WHITE)
                solids.quad(crest(i),path(i,5.65,-.1),path(i+1,5.65,-.1),crest(i+1),WHITE)
            if i%3==0:
                a,b,c = (points[j%n] for j in (i-4,i,i+4))
                dx,dz = b[0]-a[0],b[1]-a[1]
                ex,ez = c[0]-b[0],c[1]-b[1]
                if side*(dx*ez-dz*ex) < -24:
                    solids.box(*path(i,2.1,0),.14,1.8,.14,STEEL)
                    def sign(x,y):
                        return path(i,2.1+x,1.86+y)
                    solids.quad(sign(-.82,-.63),sign(.82,-.63),sign(.82,.63),sign(-.82,.63),DARK)
                    for dy in (-.5,.5):
                        lights.quad(sign(.09,dy),sign(.54,dy),sign(-.03,0),sign(-.48,0),
                                    CYAN if level==4 else GOLD)

    if level in (4,6):
        # A continuous shell follows each bend, leaving the racing line clear.
        start = min(range(n),key=lambda j: hypot(points[j][0]-(158 if level==4 else -104),
                                                 points[j][1]-(-154 if level==4 else -142)))
        finish = start+(31 if level==4 else 22)
        def rock(i,j):
            t = (i-start)/(finish-start)
            a = j*pi/10
            rough = 1.3*sin(i*1.3+j*5.7)+1.6*sin(i*.67-j*2.7)
            h = 14+sin(t*pi)*12+rough
            return edge(i,(half+5+sin(t*pi)*3+rough*.5)*cos(a),-1+h*sin(a))
        for i in range(start,finish):
            def arch(j,t,offset=0):
                a = t*pi/10
                return edge(j,(half+2.6+offset)*cos(a),2.15+(6.3+offset)*sin(a))
            for side in (-1,1):
                s = side*(half+2.6)
                solids.quad(edge(i,s,-.2),edge(i,s,2.16),edge(i+1,s,2.16),edge(i+1,s,-.2),STEEL)
                lights.quad(edge(i,s*.98,1.1),edge(i,s*.98,1.24),
                            edge(i+1,s*.98,1.24),edge(i+1,s*.98,1.1),GOLD if level==6 else CYAN)
            for j in range(10):
                solids.quad(arch(i,j),arch(i+1,j),arch(i+1,j+1),arch(i,j+1),STEEL if i%4 else DARK)
                if i%4==0:
                    lights.pipe([arch(i,j,-.12),arch(i,j+1,-.12)],.065,WHITE,4)
                if level==6:
                    stone = mix((.16,.136,.128),(.34,.35,.26),.5+.47*sin(i*.7+j*1.8))
                    solids.quad(rock(i,j),rock(i+1,j),rock(i+1,j+1),rock(i,j+1),stone)
                for end in (start,finish):
                    if i==start:
                        solids.quad(arch(end,j),arch(end,j+1),arch(end,j+1,1.6),arch(end,j,1.6),DARK)
        if level==4:
            for x in (37,112):
                solids.box(x,9,45,8,1.3,174,STEEL)
                for z in (92,129):
                    solids.box(x,-.1,z,1.8,9.1,2.6,DARK)
                lights.box(x-4.08,9.64,45,.1,.22,174,PINK)
        else:
            for x in (51,118):
                for s in (-1,1):
                    z = 110+s*(half+1.86)
                    solids.box(x-1,-62,z-1,2.1,84,2.1,STEEL)
                    for dx in (-31,-21,-11,11,21,31):
                        solids.pipe([(x,21,z),(x+dx,.2,z)],.095,(.82,.84,.83),5)
                solids.box(x-1,18,110,2,1.2,2*half+5,STEEL)


def desert(mesh,solids,rng,clearance,ground):
    sandstone = Batch()
    for i in range(110):
        x,z = rng.uniform(-470,470),rng.uniform(-420,420)
        r = min(rng.uniform(11,42), (clearance(x,z)-2)*.85)
        if r<9:
            continue
        h = r*rng.uniform(1.1,3.2)
        y = ground(x,z)-r*.8
        # Constant erosion profile around all bands, interrupted by thin shelves.
        radii = [rng.uniform(.72,1.13) for _ in range(17)]
        prev = None
        for t,f in ((0,1),(.44,.89),(.59,.65),(.62,.67),(.66,.59),(.79,.56),
                    (.8,.60),(.94,.54),(.96,.56),(1,.47)):
            rim = [(x+r*f*m*cos(tau*k/17)+t*r*.15,y+h*t+r*.07*sin(k*2.8),
                    z+r*f*m*sin(tau*k/17)) for k,m in enumerate(radii)]
            if prev:
                sandstone.join(prev,rim,mix((.31,.083,.037),(.79,.36,.156),rng.random()))
            prev = rim
        for k in range(2,17):
            sandstone.tri(rim[0],rim[k],rim[k-1],(.67,.31,.11))
    sandstone.export(mesh,'Sandstone',rough=.96)
    rubble = Batch()
    rubble.taper(0,-.16,0,.77,.48,.48,(.56,.21,.074),7)
    rubble.taper(.07,.31,0,.5,.22,.21,(.69,.29,.091),7)
    bush = Batch()
    for i in range(22):
        a = tau*i/22
        r = rng.uniform(.29,.76)
        bush.tri((-.08,-.08,0),(.08,-.08,.09),(r*cos(a),rng.uniform(.3,.94),r*sin(a)),
                 rng.choice([(.36,.23,.058),(.65,.43,.12),(.16,.16,.044)]))
    scatter = [[],[]]
    for _ in range(2500):
        x,z = rng.uniform(-292,292),rng.uniform(-201,181)
        gap = clearance(x,z)
        if gap<1.4 or gap>23:
            continue
        f = rng.uniform(.25,1.12)
        scatter[rng.randrange(2)].append(((x,ground(x,z),z),(f,f*rng.uniform(.65,1.15),f),rng.random()*tau))
    rubble.export(mesh,'Scree',scatter[0])
    bush.export(mesh,'Yucca',scatter[1])
    # A shuttered service station, corroded canopy and disused water tower.
    rust = (.41,.092,.028)
    for x,z in ((61,129),(-65,129)):
        solids.box(x,-.4,z,21,5.2,8,(.56,.34,.17))
        solids.box(x,4.8,z,22,.41,9,rust)
        for j in (-7,-2,4):
            solids.box(x+j,.7,z-4.1,3.8,2.7,.24,DARK)
            for k in range(3):
                solids.box(x+j,1+k*.9,z-4.31,4.2,.21,.13,(.3,.16,.07))
        for dx in (-8,8):
            solids.box(x+dx,0,z-7,.26,4,.26,rust)
        solids.box(x,4,z-6,20,.23,5,rust)
        for dx in (-2,2):
            for dz in (-2,2):
                solids.pipe([(x+16+dx,-1,z+dz),(x+16+dx*.72,11,z+dz)],.18,STEEL)
                solids.pipe([(x+16+dx,1,z+dz),(x+16-dx*.8,9,z+dz)],.083,rust)
        solids.taper(x+16,10,z,3.2,5,3.2,rust,16)
        solids.taper(x+16,15,z,3.4,1.4,.1,STEEL,16)
    for x in range(-94,155,28):
        solids.box(x,0,96,.19,7.7,.19,(.24,.12,.042))
        solids.box(x,7.1,96,.18,.16,3.2,STEEL)
        if x<130:
            for z in (95,97):
                solids.pipe([(x+k*3.5,7.2-sin(pi*k/8)*1.32,z) for k in range(9)],.034,DARK,4)


def city(mesh,solids,lights,rng,clearance):
    walls,uv = [],[]
    for i in range(-12,13):
        for j in range(-11,12):
            x,z = i*31+rng.uniform(-3,3),j*31+rng.uniform(-3,3)
            if clearance(x,z)<19 or rng.random()<.17:
                continue
            w,d = rng.uniform(13,24),rng.uniform(14,25)
            h = rng.randrange(4,18)*4 if hypot(x,z)<230 else rng.randrange(12,46)*4
            neon = rng.choice([CYAN,PINK,(.42,.06,1),(.045,.32,1),GOLD])
            corners = [(x+u*w/2,z+v*d/2) for u,v in ((1,1),(1,-1),(-1,-1),(-1,1))]
            for k,(u,v) in enumerate(corners):
                a,b = corners[k-1]
                span = hypot(a-u,b-v)/46
                walls.extend([(a,0,b),(u,0,v),(u,h,v),(a,0,b),(u,h,v),(a,h,b)])
                uv.extend([(0,h/52),(span,h/52),(span,0),(0,h/52),(span,0),(0,0)])
            solids.box(x,h,z,w+.65,1.1,d+.65,DARK)
            if rng.random()<.48:
                lights.box(x,h+.25,z,w+.78,.38,d+.78,neon)
                lights.box(x-w/2,0,z-d/2,.39,h,.39,neon)
                solids.box(x,h+1,z,w*.65,3.6,d*.7,STEEL)
                lights.box(x,h+4.6,z,.22,9,.22,neon)
            if hypot(x,z)<250:
                solids.box(x,0,z,w+.6,4.4,d+.6,DARK)
                lights.box(x,3.8,z,w+.82,.22,d+.82,neon)
    mesh('Skyline',walls,uv,(1,1,1),image=facade_texture(),rough=.28,metal=.44,glow=(1,1,1,1.55))
    for i,(text,ink) in enumerate((('NOVA  //  04','#d10960'),('APEX','#005bcc'),('24 H','#5414a8'))):
        vertices = []
        for x,z in [(22+i*42,96),(38+i*42,124),(-153+i*32,-93),(-84+i*42,63)]:
            solids.box(x,0,z,.32,11,.32,STEEL)
            solids.box(x,8,z,.55,4.6,11.7,DARK)
            a,b,c,d = [(x-.3,y,z+s) for y,s in ((8.2,-5.6),(8.2,5.6),(12.4,5.6),(12.4,-5.6))]
            vertices.extend((a,b,c,a,c,d))
        mesh('Neon_Sign_'+str(i),vertices,[(0,1),(1,1),(1,0),(0,1),(1,0),(0,0)]*4,
             (1,1,1),image=label(text,ink,512,145),glow=(1,1,1,1.95))


def add_scenery(level,points,width,mesh,edge,strip):
    rng = Random(91*level)
    solids,lights = Batch(),Batch()
    clearance,ground = landscape(level,points,width/2,mesh)
    infrastructure(level,points,width/2,edge,strip,solids,lights)
    if level==2:
        desert(mesh,solids,rng,clearance,ground)
    if level==3:
        ice = Batch()
        for _ in range(98):
            x,z = rng.uniform(-263,263),rng.uniform(-189,190)
            if not 6<clearance(x,z)<21:
                continue
            for j in range(5):
                u,v = x+rng.uniform(-3,3),z+rng.uniform(-3,3)
                ice.taper(u,ground(u,v)-1,v,rng.uniform(.8,2.4),rng.uniform(3,10),
                          .12,mix((.12,.51,.77),(.68,.87,1),rng.random()),5)
        ice.export(mesh,'Glacier',rough=.19,metal=.11)
    if level==4:
        city(mesh,solids,lights,rng,clearance)
    if level==5:
        from park import park
        park(mesh,solids,lights,clearance)
    if level==6:
        # Timber lookouts on the valley rim, approached from the start.
        for x in (-53,6,165):
            solids.box(x,-.85,124,14,.87,11,(.42,.21,.095))
            for dx in range(-7,8,2):
                solids.box(x+dx,0,129,.16,1.3,.16,STEEL)
            solids.box(x,1.26,129,14,.12,.16,STEEL)
            for dx in (-5,5):
                solids.box(x+dx,-12,125,.8,12,.8,STEEL)

    if level!=4:
        locations = []
        for _ in range({2:225,3:1710,5:570,6:3400}[level]):
            x,z = rng.uniform(-342,342),rng.uniform(-267,267)
            gap = clearance(x,z)
            if gap < (4 if level!=5 else 6):
                continue
            if level==2 and 90<z<151 and abs(x)<150:
                continue
            if level==6 and z>87 and -73<x<171:
                continue
            y = ground(x,z)
            scale = rng.uniform(.62,1.58)
            if level==5:
                if 10<x<56 and 60<z<175:
                    continue
                if gap>16:
                    continue
                solids.taper(x,-1,z,2.7,1.46,2.5,WHITE,12)
                solids.taper(x,.46,z,2.3,.08,2.3,(.16,.38,.081),12)
                y=.52
            locations.append(((x,y,z),(scale,scale*rng.uniform(.8,1.21),scale),rng.random()*tau))
        vegetation(level,mesh,locations,rng)
    solids.export(mesh,'Structures',rough=.69)
    lights.export(mesh,'Light_Strips',rough=.38)
