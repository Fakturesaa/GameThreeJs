"""Shared race infrastructure. Coordinates and braking distances are in metres."""
import math
from collections import defaultdict
from PIL import Image, ImageDraw, ImageFont

THEMES = {
    2: ('NGARAI SENJA', '#942e13', (.94,.32,.06)),
    3: ('PUNCAK ES', '#094977', (.08,.5,.9)),
    4: ('KOTA NEON', '#301553', (.1,.95,1)),
    5: ('LAGUNA RAYA', '#006f85', (1,.15,.24)),
    6: ('CELAH FAJAR', '#213e32', (1,.58,.05)),
}


def label(text,background,w,h):
    image=Image.new('RGB',(w,h),background)
    draw=ImageDraw.Draw(image)
    try:
        font=ImageFont.truetype('arialbd.ttf',int(h*.64))
    except OSError:
        font=ImageFont.load_default(size=int(h*.64))
    if draw.textlength(text,font=font)>w*.93:
        font=font.font_variant(size=int(font.size*w*.93/draw.textlength(text,font=font)))
    draw.text((w/2,h*.47),text,anchor='mm',fill='white',font=font,
              stroke_width=1,stroke_fill='white')
    return image


def add_facilities(level,points,width,mesh,edge,strip):
    name,ink,accent=THEMES[level]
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
        mesh(name,[a,b,c,a,c,d],[(0,1),(1,1),(1,0),(0,1),(1,0),(0,0)],(1,1,1),image=image,
             glow=(1,1,1,1.8 if level==4 else .35))

    x0,z0=points[0]
    for row in range(2):
        for k in range(20):
            box('Finish_Checks',white if (row+k)%2 else (.025,.025,.025),
                x0+(row-.5)*.52,.039,z0+width*((k+.5)/20-.5),.52,.008,width/20)
    for i in range(6):
        x=x0+1-7*i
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

    for side in (-1,1):
        box('Pylon_Stripe',accent,x0-.59,.2,z0+side*(width/2+2.1),.06,5.6,.5)
    box('Fascia',accent,x0-.72,5.95,z0,.1,.12,width+5.6)

    step=sum(math.dist(p,points[i-1]) for i,p in enumerate(points))/len(points)
    count=len(points)
    def bend(i):
        a,b,c=(points[j%count] for j in (i-4,i,i+4))
        dx,dz=b[0]-a[0],b[1]-a[1]
        ex,ez=c[0]-b[0],c[1]-b[1]
        return math.atan2(dx*ez-dz*ex,dx*ex+dz*ez)
    # Braking boards on the outside of major corners.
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
        for metres in (50,25):
            j=(i-round(metres/step))%count
            offset=side*(width/2+2.4)
            x,_,z=edge(j,offset,0)
            box('Board_Post',metal,x,0,z,.17,1.5,.17)
            sign(f'Brake_{sector}_{metres}',label(str(metres),'#273344',128,80),
                 j,offset,1.1,1.75,1.1)
    for (name,color),vertices in batch.items():
        mesh(name,vertices,None,color)
