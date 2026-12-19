"""Cutout foliage. Twigs are baked once, independent of the number of trees."""
from math import sin, cos, pi
from random import Random
from PIL import Image, ImageDraw


def pine(snow):
    rng = Random(135)
    img = Image.new('RGBA',(384,768),(55,85,78,0))
    draw = ImageDraw.Draw(img)
    draw.polygon([(184,768),(191,10),(201,768)],fill='#50392a')
    # More distant branches are darker, the outer sprays catch light and snow.
    for j in reversed(range(38)):
        t = j/38
        y = 16+665*t
        for side in (-1,1):
            length = (14+161*t**.77)*rng.uniform(.68,1.04)
            dy = length*rng.uniform(.18,.56)
            palette = ['#123132','#153e39','#225447','#367056','#497851']
            for k in range(51):
                u = k/51
                x = 192+side*length*u
                v = y+dy*u+sin(u*pi)*length*.09
                reach = rng.uniform(.45,1.2)*(9+length*(1-u)*.21)
                tip = x+side*reach*rng.uniform(.4,.95),v+reach*rng.uniform(-.6,1.25)
                color = rng.choice(palette[:3] if u<.4 else palette)
                draw.line((x,v,*tip),fill=color,width=5)
                for m in range(5):
                    f = m/5
                    a,b = x+f*(tip[0]-x),v+f*(tip[1]-v)
                    draw.line((a,b,a+side*rng.uniform(3,12),b+rng.uniform(-7,9)),fill=color,width=2)
            if snow:
                for k in range(34):
                    u = k/34
                    x = 192+side*length*u
                    v = y+dy*u+sin(u*pi)*length*.09
                    r = rng.uniform(.48,1.04)*(4+(1-u)*8)
                    draw.ellipse((x-r,v-r,x+r,v+r*.5),fill='#aac9dd')
                    draw.ellipse((x-r,v-r*1.15,x+r,v),fill='#ebf6ff')
    return img


def grove(mesh,locations,snow):
    vertices,uv,normals = [],[],[]
    for i in range(3):
        a = i*pi/3
        for x,y in ((-1,0),(1,0),(1,1),(-1,0),(1,1),(-1,1)):
            vertices.append((x*2.74*cos(a),y*11-.38,x*2.74*sin(a)))
            uv.append(((x+1)/2,1-y))
            normals.append((.6*x*cos(a),.8,.6*x*sin(a)))
    mesh('Snow_Pines' if snow else 'Fir_Forest',vertices,uv,(1,1,1),image=pine(snow),
         normals=normals,instances=locations)
