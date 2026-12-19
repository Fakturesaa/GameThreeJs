"""Survey points in metres. Start/finish runs east at Z=110 on each layout."""
from bisect import bisect_right
from math import dist

LAYOUTS = {
    # Open desert highway, flowing canyon section, sweeping final turn.
    2: [(0,110),(184,110),(257,72),(267,8),(189,-53),(97,-78),
        (44,-145),(-75,-158),(-149,-95),(-219,-85),(-267,-20),
        (-202,51),(-114,110),(-68,110)],
    # Glacier hairpin, diagonal return and offset esses between the ice banks.
    3: [(0,110),(202,110),(238,84),(211,52),(122,52),(95,18),(150,-16),
        (169,-83),(107,-151),(35,-153),(-24,-94),(-82,-135),(-164,-62),
        (-196,8),(-164,48),(-107,53),(-82,110),(-54,110)],
    # City blocks, a covered expressway and a stepped double chicane.
    4: [(0,110),(170,110),(206,76),(206,-5),(149,-5),(149,-82),
        (204,-82),(204,-154),(42,-154),(42,-79),(-51,-79),(-51,-138),
        (-194,-138),(-194,-22),(-131,-22),(-131,38),(-208,38),(-208,110),(-70,110)],
    # Lagoon loop, lazy river bends and a narrow return beside the pools.
    5: [(0,110),(221,110),(253,83),(225,52),(123,52),(85,22),(82,-27),
        (142,-62),(196,-40),(226,-74),(181,-128),(55,-160),(-15,-153),
        (-60,-94),(-115,-83),(-183,-129),(-236,-83),(-215,-29),(-117,1),
        (-100,37),(-183,65),(-169,110),(-75,110)],
    # Viaduct, double apex, ridge switchbacks and two late braking zones.
    6: [(0,110),(176,110),(231,84),(248,47),(213,22),(143,53),(113,22),
        (149,-12),(216,-39),(239,-89),(180,-134),(133,-89),(91,-123),
        (47,-183),(-13,-169),(-44,-104),(-100,-144),(-173,-127),
        (-145,-80),(-212,-48),(-248,3),(-205,35),(-139,-8),(-104,16),
        (-120,49),(-187,72),(-153,110),(-70,110)],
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
