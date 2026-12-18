"""Shared race infrastructure. Coordinates and braking distances are in metres."""
import math
import random
from collections import defaultdict
from PIL import Image, ImageDraw, ImageFont

THEMES = {
    2: ('TANJUNG BAHARI', '#087f89', (.025,.39,.43)),
    3: ('BUKIT KINCIR', '#487025', (.20,.38,.065)),
    4: ('DANAU KUIL', '#af3640', (.57,.07,.095)),
    5: ('NGARAI MERAH', '#bc561e', (.72,.20,.045)),
    6: ('HUTAN ALPINE', '#345a9f', (.07,.19,.48)),
}


def surface_texture(level):
    rng=random.Random(level)
    img=Image.new('RGB',(192,192))
    pixels=[]
    for y in range(192):
        rubber=sum(math.exp(-((y-c)/5)**2) for c in (72,94,118))
        for x in range(192):
            value=round(85+rng.gauss(0,7)-7*rubber)
            pixels.append((value,value+1,value+2))
    img.putdata(pixels)
    return img


def label(text,background,w,h):
    image=Image.new('RGB',(w,h),background)
    draw=ImageDraw.Draw(image)
    try:
        font=ImageFont.truetype('DejaVuSans-Bold.ttf',int(h*.64))
    except OSError:
        font=ImageFont.load_default(size=int(h*.64))
    draw.text((w/2,h*.47),text,anchor='mm',fill='white',font=font,
              stroke_width=1,stroke_fill='white')
    return image


def add_facilities(level,points,width,mesh,edge,strip):
    name,ink,accent=THEMES[level]
    stone=(.56,.59,.59)
    metal=(.14,.18,.21)
    white=(.89,.89,.84)
    batch=defaultdict(list)
    def quad(name,color,a,b,c,d):
        batch[name,color].extend([a,b,c,a,c,d])

    def box(name,color,x,y,z,w,h,d):
        x0,x1=x-w/2,x+w/2
        z0,z1=z-d/2,z+d/2
        base=[(x0,y,z0),(x1,y,z0),(x1,y,z1),(x0,y,z1)]
        top=[(a,y+h,b) for a,_,b in base]
        quad(name,color,*reversed(top))
        for j in range(4):
            k=(j+1)%4
            quad(name,color,base[j],top[j],top[k],base[k])

    def sign(name,image,i,offset,y,w,h,shift=0):
        left=edge(i,offset-w/2,y)
        right=edge(i,offset+w/2,y)
        dx,dz=points[(i+1)%len(points)][0]-points[i][0],points[(i+1)%len(points)][1]-points[i][1]
        norm=math.hypot(dx,dz)
        a,b=[(x+shift*dx/norm,y,z+shift*dz/norm) for x,y,z in (left,right)]
        c=(b[0],y+h,b[2])
        d=(a[0],y+h,a[2])
        mesh(name,[a,b,c,a,c,d],[(0,1),(1,1),(1,0),(0,1),(1,0),(0,0)],(1,1,1),image=image)

    x0,z0=points[0]
    for row in range(2):
        for k in range(20):
            box('Finish_Checks',white if (row+k)%2 else (.025,.025,.025),
                x0+(row-.5)*.52,.039,z0+width*((k+.5)/20-.5),.52,.008,width/20)
    for i in range(10):
        x=x0-3-6*i
        z=z0+(-2.9 if i%2==0 else 2.9)
        box('Grid',white,x,.042,z,.15,.007,2.6)
        for side in (-1,1):
            box('Grid',white,x-.8,.042,z+side*1.22,1.6,.007,.15)

    for side in (-1,1):
        box('Start_Pylon',metal,x0,0,z0+side*(width/2+2.1),1.15,7.3,1.15)
    box('Start_Bridge',metal,x0,6,z0,1.35,1.45,width+5.6)
    sign('Circuit_Banner',label(name,ink,768,96),0,0,6.07,width+2,1.32,-.70)
    for i in range(5):
        box('Light_Panel',(.036,.042,.046),x0-.76,5.39,z0+(i-2)*.59,.28,.6,.53)
        box('Start_Lamps',(.67,.13,.09),x0-.91,5.52,z0+(i-2)*.59,.04,.29,.29)

    # Garages sit opposite the spectator stand, facing the main straight.
    side=z0+width/2
    box('Pit_Apron',(.19,.21,.22),-8,.006,side+9,128,.008,16)
    box('Pit_Divider',stone,-9,0,side+1.9,102,.87,.5)
    for i in range(9):
        x=-57+i*12
        box('Garage_Block',stone,x,0,side+19,11.9,5.6,9)
        box('Garage_Door',metal,x,.18,side+14.42,9.6,3.6,.12)
        for rib in range(5):
            box('Shutter_Ribs',(.26,.31,.32),x,.5+rib*.61,side+14.31,9.5,.085,.07)
        box('Pit_Fascia',accent,x,4.15,side+14.36,11.9,.82,.24)
        box('Garage_Roof',metal,x,5.6,side+19,12.1,.27,10)
    box('Control_Room',(.08,.22,.27),-13,5.8,side+19,27,3.2,7)
    box('Control_Roof',white,-13,9,side+19,29,.45,8)
    for x in range(-25,1,5):
        box('Window_Frames',metal,x,5.8,side+15.45,.2,3.2,.17)

    inside=z0-width/2
    for x in (-45,-10,25):
        for row in range(6):
            z=inside-9-row*1.25
            box('Terrace',stone,x,0,z,32,.8+row*.68,1.25)
            for seat in range(15):
                box('Seats',white if seat%6<2 else accent,x-14+seat*2,.81+row*.68,z,1.45,.35,.82)
        for dx in (-14,14):
            box('Stand_Posts',metal,x+dx,0,inside-17,.44,8,.44)
        box('Stand_Canopy',accent,x,7.9,inside-12.8,33,.28,10.1)

    step=sum(math.dist(p,points[i-1]) for i,p in enumerate(points))/len(points)
    count=len(points)
    def bend(i):
        a,b,c=(points[j%count] for j in (i-4,i,i+4))
        dx,dz=b[0]-a[0],b[1]-a[1]
        ex,ez=c[0]-b[0],c[1]-b[1]
        return math.atan2(dx*ez-dz*ex,dx*ex+dz*ez)
    # Gravel fans and staggered braking boards on the outside of major corners.
    bends=sorted(range(count),key=lambda i:abs(bend(i)),reverse=True)
    sectors=[]
    for i in bends:
        if abs(bend(i))<.22: break
        if any(min(abs(i-k),count-abs(i-k))*step<92 for k in sectors): continue
        if points[i][1]>85 and abs(points[i][0])<105: continue
        sectors.append(i)
        if len(sectors)>=level+1: break
    for sector,i in enumerate(sectors):
        side=-1 if bend(i)>0 else 1
        span=round(22/step)
        for k in range(-span,span):
            j=(i+k)%count
            inner=side*(width/2+.74)
            def outer(t):
                return inner+side*(1+6*math.cos(t*math.pi/(2*span))**2)
            quad('Gravel_Runoff',(.63,.50,.34),edge(j,inner,.022),edge(j,outer(k),.022),
                 edge(j+1,outer(k+1),.022),edge(j+1,inner,.022))
            rail=side*(width/2+9.5)
            quad('Trackside_Rails',(.50,.54,.55),edge(j,rail,.55),edge(j,rail,1.04),
                 edge(j+1,rail,1.04),edge(j+1,rail,.55))
            if k%2==0:
                x,_,z=edge(j,rail,0)
                box('Rail_Posts',metal,x,0,z,.20,1.05,.20)
        for metres in (50,25):
            j=(i-round(metres/step))%count
            offset=side*(width/2+2.4)
            x,_,z=edge(j,offset,0)
            box('Board_Post',metal,x,0,z,.17,1.5,.17)
            sign(f'Brake_{sector}_{metres}',label(str(metres),'#273344',128,80),
                 j,offset,1.1,1.75,1.1)
    for (name,color),vertices in batch.items():
        mesh(name,vertices,[(0,0)]*len(vertices),color)
