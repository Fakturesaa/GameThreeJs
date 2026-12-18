"""Generate lightweight glTF 2.0 race circuits in metres, Y up."""
import json
import math
import struct
from pathlib import Path
from level_scenery import add_scenery
from level_layouts import racing_line
from circuit_facilities import add_facilities, surface_texture
from io import BytesIO

OUT = Path(__file__).resolve().parents[1] / "public/assets"
routes_file = OUT.parents[1] / "src/ruteLevel.json"
routes = json.loads(routes_file.read_text(encoding="utf8"))
for level in range(2, 7):
    points = racing_line(level)
    count = len(points)
    width = 19 - level
    blob = bytearray()
    doc = dict(asset=dict(version="2.0"), scene=0, scenes=[dict(nodes=[])],
               nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[])

    def attribute(rows, kind):
        offset = len(blob)
        for row in rows:
            blob.extend(struct.pack("<" + "f"*len(row), *row))
        views = doc["bufferViews"]
        views.append(dict(buffer=0, byteOffset=offset, byteLength=len(blob)-offset))
        acc = doc["accessors"]
        acc.append(dict(bufferView=len(views)-1, componentType=5126, count=len(rows),
                        type=kind, min=list(map(min, zip(*rows))), max=list(map(max, zip(*rows)))))
        return len(acc)-1

    def mesh(name, vertices, uv, color, extras=None, image=None):
        prim = dict(attributes=dict(POSITION=attribute(vertices, "VEC3"), TEXCOORD_0=attribute(uv, "VEC2")),
                    material=len(doc["materials"]))
        doc["materials"].append(dict(doubleSided=True, pbrMetallicRoughness=dict(baseColorFactor=[*color, 1], metallicFactor=0, roughnessFactor=1)))
        if image is not None:
            png = BytesIO()
            image.save(png, format="PNG")
            data = png.getvalue()
            view = len(doc["bufferViews"])
            doc["bufferViews"].append(dict(buffer=0, byteOffset=len(blob), byteLength=len(data)))
            blob.extend(data)
            blob.extend(bytes(-len(blob) % 4))
            images = doc.setdefault("images", [])
            textures = doc.setdefault("textures", [])
            images.append(dict(bufferView=view, mimeType="image/png"))
            textures.append(dict(source=len(images)-1))
            doc["materials"][-1]["pbrMetallicRoughness"]["baseColorTexture"] = dict(index=len(textures)-1)
        idx = len(doc["nodes"])
        doc["meshes"].append(dict(primitives=[prim]))
        doc["nodes"].append(dict(name=name, mesh=idx, extras=extras or {}))
        doc["scenes"][0]["nodes"].append(idx)

    def edge(i, offset, y):
        x,z = points[i % count]
        a,b = points[(i-1)%count], points[(i+1)%count]
        dx,dz = b[0]-a[0], b[1]-a[1]
        length = math.hypot(dx,dz)
        return (x-offset*dz/length, y, z+offset*dx/length)

    def strip(name, left, right, y, color, segments, extras=None):
        vertices, uv = [], []
        for i in segments:
            for j,k in [(i,0),(i,1),(i+1,0),(i+1,0),(i,1),(i+1,1)]:
                vertices.append(edge(j, (left,right)[k], y))
                uv.append((j/7,k))
        mesh(name, vertices, uv, color, extras, surface_texture(level) if name == "Main_Asphalt" else None)

    length = sum(math.dist(p, points[i-1]) for i,p in enumerate(points))
    strip("Main_Asphalt",-width/2,width/2,.02,(.87,.87,.87),range(count),
          dict(width_m=width,length_m=length,start=list(edge(0,0,.02)),forward=list(edge(1,0,.02))))
    for side in [-1,1]:
        for band,color in enumerate([(.85,.84,.78),(.72,.075,.045)]):
            strip(f"Curbs_{side}_{band}",side*width/2,side*(width/2+.65),.025,color,
                  [i for i in range(count) if i//2%2==band])
    for side in (-1, 1):
        rim = side * (width/2-.26)
        strip(f"Edge_Marking_{side}", rim, rim+side*.15, .035, (.88,.89,.84), range(count))
    add_facilities(level, points, width, mesh, edge, strip)
    terrain = [(x,0,z) for x,z in [(-900,-900),(-900,900),(900,-900),(900,-900),(-900,900),(900,900)]]
    mesh("Main_Terrain",terrain,[(0,0)]*6,(.13+.015*level,.29-.012*level,.105))
    add_scenery(level, points, width, mesh)
    doc["buffers"]=[dict(byteLength=len(blob))]
    header=json.dumps(doc,separators=(",",":")).encode()
    header+=b" "*(-len(header)%4)
    (OUT/f"level{level}.glb").write_bytes(struct.pack("<4sII",b"glTF",2,28+len(header)+len(blob))+
        struct.pack("<I4s",len(header),b"JSON")+header+struct.pack("<I4s",len(blob),b"BIN\0")+blob)

    xs, zs = zip(*points)
    cx, cz = (min(xs)+max(xs))/2, (min(zs)+max(zs))/2
    scale = min(106/(max(xs)-min(xs)), 65/(max(zs)-min(zs)))
    preview = points[::max(1,len(points)//130)]
    routes[level-1] = "M"+"L".join(f"{round(60+(x-cx)*scale)} {round(38+(z-cz)*scale)}" for x,z in preview)+"Z"

routes_file.write_text(json.dumps(routes, indent=2)+"\n", encoding="utf8")
