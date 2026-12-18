"""Survey points in metres. Start/finish runs east at Z=110 on each layout."""
from bisect import bisect_right
from math import dist

LAYOUTS = {
    # Coastal sweepers and a short dogleg on the return straight.
    2: [(0,110),(140,110),(196,75),(199,12),(157,-43),(93,-77),
        (40,-121),(-71,-125),(-133,-88),(-173,-36),(-174,11),(-131,40),(-110,110),(-58,110)],
    # Braking hairpin at the east end, a diagonal return and rolling esses.
    3: [(0,110),(202,110),(229,87),(211,60),(122,58),(95,30),(140,-13),
        (155,-76),(107,-128),(35,-153),(-24,-111),(-82,-120),(-164,-62),
        (-196,8),(-157,56),(-101,59),(-80,110),(-45,110)],
    # Lake perimeter, with two deliberately offset chicanes.
    4: [(0,110),(136,110),(190,72),(155,35),(182,-4),(218,-25),(204,-76),
        (125,-91),(91,-137),(14,-137),(-18,-104),(-62,-133),(-132,-136),
        (-199,-68),(-186,-16),(-135,12),(-169,47),(-185,76),(-151,110),(-62,110)],
    # Long drag to a tight turnaround, then a rocky infield switchback.
    5: [(0,110),(221,110),(247,85),(225,62),(113,61),(85,32),(82,-27),
        (142,-51),(196,-40),(219,-70),(181,-128),(55,-160),(-15,-153),
        (-60,-104),(-115,-83),(-183,-119),(-230,-83),(-215,-29),(-117,7),
        (-100,37),(-183,65),(-169,110),(-75,110)],
    # Double apex, alternating forest bends and two late braking zones.
    6: [(0,110),(176,110),(231,84),(248,47),(213,32),(143,53),(117,25),
        (149,-12),(216,-39),(233,-83),(180,-121),(133,-95),(91,-123),
        (47,-172),(-13,-169),(-44,-120),(-100,-144),(-158,-127),
        (-145,-80),(-212,-48),(-234,3),(-205,28),(-139,-3),(-104,16),
        (-120,49),(-174,72),(-153,110),(-70,110)],
}


def racing_line(level):
    corners = LAYOUTS[level]
    dense = []
    for i, p in enumerate(corners):
        a, b = corners[i-1], corners[(i+1) % len(corners)]
        def toward(q):
            fraction = min(.46, 40 / dist(p,q))
            return tuple(v+(w-v)*fraction for v,w in zip(p,q))
        entry, exit = toward(a), toward(b)
        for n in range(25):
            t=n/24
            dense.append(tuple((1-t)**2*x+2*t*(1-t)*y+t*t*z for x,y,z in zip(entry,p,exit)))
    # Anchor the grid at the survey origin in the middle of the pit straight.
    start=min(range(len(dense)),key=lambda i:dist(dense[i],corners[0]))
    dense=dense[start:]+dense[:start]+[dense[start]]
    lengths=[0.]
    for a,b in zip(dense,dense[1:]):
        lengths.append(lengths[-1]+dist(a,b))
    count=round(lengths[-1]/2.5)
    points=[]
    for i in range(count):
        s=i*lengths[-1]/count
        j=bisect_right(lengths,s)-1
        t=(s-lengths[j])/(lengths[j+1]-lengths[j])
        points.append(tuple(a+(b-a)*t for a,b in zip(dense[j],dense[j+1])))
    return points
