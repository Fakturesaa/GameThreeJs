"""Static coloured batches and instanced detail for the road environments."""
from math import cos, sin, tau, hypot
from foliage import grove

WHITE = (.91,.94,.96)
STEEL = (.12,.16,.21)
DARK = (.021,.034,.058)
CYAN = (.015,.77,1)
PINK = (1,.022,.26)
GOLD = (1,.48,.036)


def add(a,b):
    return tuple(x+y for x,y in zip(a,b))


def cross(a,b):
    x,y,z = a
    u,v,w = b
    return y*w-z*v,z*u-x*w,x*v-y*u


def unit(v):
    length = hypot(*v) or 1
    return tuple(x/length for x in v)


class Batch:
    def __init__(self):
        self.vertices = []
        self.colors = []

    def tri(self,a,b,c,color):
        self.vertices.extend((a,b,c))
        self.colors.extend((color,)*3)

    def quad(self,a,b,c,d,color):
        self.tri(a,b,c,color)
        self.tri(c,d,a,color)

    def join(self,base,top,color):
        for i in range(len(base)):
            self.quad(base[i-1],top[i-1],top[i],base[i],color)

    def box(self,x,y,z,w,h,d,color):
        base = [(x+i*w/2,y,z+j*d/2) for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))]
        top = [(u,y+h,v) for u,_,v in base]
        self.join(base,top,color)
        self.quad(*base,color)
        self.quad(*reversed(top),color)

    def ring(self,x,y,z,r,sides,angle=0):
        return [(x+r*cos(t*tau/sides+angle),y,z+r*sin(t*tau/sides+angle)) for t in range(sides)]

    def taper(self,x,y,z,r,h,end,color,sides=8):
        base = self.ring(x,y,z,r,sides)
        top = self.ring(x,y+h,z,end,sides)
        self.join(base,top,color)
        for j in range(2,sides):
            self.tri(top[0],top[j],top[j-1],color)

    def pipe(self,path,r,color,sides=8,band=None):
        """Sweep a circular profile along a 3D path using parallel transport."""
        previous = None
        for i,p in enumerate(path):
            tangent = unit(tuple(b-a for a,b in zip(path[max(0,i-1)],path[min(i+1,len(path)-1)])))
            if i==0:
                basis = (0,1,0) if abs(tangent[1])<.95 else (1,0,0)
            front = unit(cross(tangent,basis))
            basis = cross(front,tangent)
            ring = []
            for j in range(sides):
                theta = j*tau/sides
                ring.append(add(p,tuple(r*(u*sin(theta)+v*cos(theta)) for u,v in zip(basis,front))))
            if previous:
                self.join(previous,ring,band if band and i%9==0 else color)
            previous = ring

    def export(self,mesh,name,instances=None,**options):
        if not self.vertices or instances == []:
            return
        mesh(name,self.vertices,None,(1,1,1),colors=self.colors,instances=instances,**options)


def vegetation(level,mesh,locations,rng):
    tree = Batch()
    if level in (3,6):
        return grove(mesh, locations, level==3)
    elif level==2:
        green = (.106,.24,.094)
        tree.taper(0,-.38,0,.28,5.4,.18,green)
        for side,y in ((-1,2.2),(1,1.36)):
            tree.pipe([(0,y,0),(.65*side,y,0),(.95*side,y+.25,0),
                       (side,y+.65,0),(side,y+2,0)],.155,green,6)
    else:
        tree.pipe([(0,-.5,0),(.2,3,0),(.65,6,0),(1.3,8,0)],.28,(.37,.17,.073),8)
        for j in range(11):
            a = tau*j/11
            dx,dz = cos(a),sin(a)
            length = rng.uniform(3.6,5.2)
            leaf = rng.choice([(.036,.32,.052),(.14,.52,.044),(.026,.22,.063)])
            def frond(t,side):
                w = sin(t*3.14159)*.68*side*(1 if t*9%2<1 else .68)
                return (1.3+dx*t*length-dz*w,8+5*t*(1-t)-t*t*(.62+1.87*(j%2))-.48*abs(w),
                        dz*t*length+dx*w)
            for k in range(9):
                a0,a1 = k/9,(k+1)/9
                for side in (-1,1):
                    tree.quad(frond(a0,0),frond(a0,side),frond(a1,side),frond(a1,0),leaf)
        for j in range(4):
            tree.taper(1.3+.35*cos(j*1.6),7.3,.35*sin(j*1.6),.23,.53,.13,(.29,.16,.042),6)
    tree.export(mesh,{2:'Saguaro',3:'Snow_Pines',5:'Palms',6:'Fir_Forest'}[level],
                locations,rough=.86)
