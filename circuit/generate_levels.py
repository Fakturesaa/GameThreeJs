"""Generate lightweight glTF 2.0 race circuits in metres, Y up."""
import json
import math
import struct
from pathlib import Path
from level_scenery import add_scenery
from level_layouts import racing_line
from circuit_facilities import add_facilities
from theme_textures import asphalt_texture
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

    def mesh(name, vertices, uv, color, extras=None, image=None, rough=1.0, metal=0.0, glow=None,
             indices=None, normals=None, colors=None, instances=None):
        if len(vertices) < 3:
            return
        if normals is None:
            normals = []
        for i in range(len(normals), len(vertices) - 2, 3):
            ax, ay, az = vertices[i]
            bx, by, bz = vertices[i + 1]
            cx, cy, cz = vertices[i + 2]
            ux, uy, uz = bx - ax, by - ay, bz - az
            vx, vy, vz = cx - ax, cy - ay, cz - az
            nx, ny, nz = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx
            length_n = math.sqrt(nx * nx + ny * ny + nz * nz) or 1
            normals.extend([(nx / length_n, ny / length_n, nz / length_n)] * 3)
        if not indices:
            # Share corners only when the material, normals and UVs agree.
            lookup, unique, indices = {}, [], []
            for i,vertex in enumerate(vertices):
                key = vertex, tuple(round(v,5) for v in normals[i]), uv[i] if uv else None, colors[i] if colors else None
                if key not in lookup:
                    lookup[key] = len(unique)
                    unique.append(i)
                indices.append(lookup[key])
            vertices = [vertices[i] for i in unique]
            normals = [normals[i] for i in unique]
            if colors:
                colors = [colors[i] for i in unique]
            if uv:
                uv = [uv[i] for i in unique]
        prim = dict(attributes=dict(
            POSITION=attribute(vertices, "VEC3"),
            NORMAL=attribute(normals, "VEC3")), material=len(doc["materials"]))
        if uv:
            prim["attributes"]["TEXCOORD_0"] = attribute(uv, "VEC2")
        if colors:
            offset = len(blob)
            for rgb in colors:
                blob.extend(round(v*255) for v in rgb)
                blob.append(255)
            views = doc["bufferViews"]
            views.append(dict(buffer=0, byteOffset=offset, byteLength=len(blob)-offset))
            prim["attributes"]["COLOR_0"] = len(doc["accessors"])
            doc["accessors"].append(dict(bufferView=len(views)-1, componentType=5121,
                                         count=len(colors), type="VEC4", normalized=True))
        if indices:
            offset = len(blob)
            small = len(vertices)<65535
            blob.extend(struct.pack("<%d%s" % (len(indices),"H" if small else "I"), *indices))
            views = doc["bufferViews"]
            views.append(dict(buffer=0, byteOffset=offset, byteLength=len(blob)-offset))
            blob.extend(bytes(-len(blob) % 4))
            prim["indices"] = len(doc["accessors"])
            doc["accessors"].append(dict(bufferView=len(views)-1, componentType=5123 if small else 5125,
                                         count=len(indices), type="SCALAR"))
        mat = dict(doubleSided=True, pbrMetallicRoughness=dict(
            baseColorFactor=[*color, 1], metallicFactor=metal, roughnessFactor=rough))
        doc["materials"].append(mat)
        if image is not None:
            png = BytesIO()
            if image.mode == "RGBA":
                mat.update(alphaMode="MASK",alphaCutoff=.37)
            large = image.width >= 512 and image.height >= 512
            image.save(png, format="JPEG" if large else "PNG", quality=91, optimize=True)
            data = png.getvalue()
            view = len(doc["bufferViews"])
            doc["bufferViews"].append(dict(buffer=0, byteOffset=len(blob), byteLength=len(data)))
            blob.extend(data)
            blob.extend(bytes(-len(blob) % 4))
            images = doc.setdefault("images", [])
            textures = doc.setdefault("textures", [])
            images.append(dict(bufferView=view, mimeType="image/jpeg" if large else "image/png"))
            textures.append(dict(source=len(images) - 1))
            mat["pbrMetallicRoughness"]["baseColorTexture"] = dict(index=len(textures) - 1)
            if glow is not None:
                mat["emissiveTexture"] = dict(index=len(textures) - 1)
        if glow is not None:
            mat["emissiveFactor"] = list(glow[:3])
            used = doc.setdefault("extensionsUsed", [])
            if "KHR_materials_emissive_strength" not in used:
                used.append("KHR_materials_emissive_strength")
            mat["extensions"] = {"KHR_materials_emissive_strength": {"emissiveStrength": glow[3]}}
        idx = len(doc["nodes"])
        doc["meshes"].append(dict(primitives=[prim]))
        doc["nodes"].append(dict(name=name, mesh=idx, extras=extras or {}))
        if instances:
            ext = "EXT_mesh_gpu_instancing"
            used = doc.setdefault("extensionsUsed", [])
            if ext not in used:
                used.append(ext)
                doc.setdefault("extensionsRequired", []).append(ext)
            trs = dict(TRANSLATION=attribute([p for p,s,a in instances], "VEC3"),
                       SCALE=attribute([s for p,s,a in instances], "VEC3"),
                       ROTATION=attribute([(0,math.sin(a/2),0,math.cos(a/2)) for p,s,a in instances], "VEC4"))
            doc["nodes"][idx]["extensions"] = {ext: dict(attributes=trs)}
        doc["scenes"][0]["nodes"].append(idx)

    def edge(i, offset, y):
        x,z = points[i % count]
        a,b = points[(i-1)%count], points[(i+1)%count]
        dx,dz = b[0]-a[0], b[1]-a[1]
        length = math.hypot(dx,dz)
        return (x-offset*dz/length, y, z+offset*dx/length)

    def strip(name, left, right, y, color, segments, extras=None, image=None, rough=1.0, metal=0.0):
        vertices, uv = [], []
        for i in segments:
            for j,k in [(i,0),(i,1),(i+1,0),(i+1,0),(i,1),(i+1,1)]:
                vertices.append(edge(j, (left,right)[k], y))
                uv.append((j/7,k))
        mesh(name, vertices, uv if image else None, color, extras, image, rough, metal)

    curbs = {
        2: [(.62,.47,.32), (.38,.24,.14)],
        3: [(.85,.94,1), (.02,.32,.78)],
        4: [(.05,.08,.12), (.25,.34,.44)],
        5: [(1,.92,.75), (.95,.04,.14)],
        6: [(1,.61,.04), (.08,.09,.12)],
    }[level]
    edge_paint = (.95,.95,.9)
    length = sum(math.dist(p, points[i-1]) for i,p in enumerate(points))
    wet = level in (3,4)
    strip("Main_Asphalt",-width/2,width/2,.02,(1,1,1),range(count),
          dict(width_m=width,length_m=length,start=list(edge(0,0,.02)),forward=list(edge(1,0,.02))),
          asphalt_texture(level), .29 if wet else .82, .04 if wet else .02)
    for side in (-1,1):
        for band,color in enumerate(curbs):
            strip(f"Curbs_{side}_{band}",side*width/2,side*(width/2+.65),.025,color,
                  [i for i in range(count) if i//2%2==band], rough=.55)
        rim = side * (width/2-.26)
        strip(f"Edge_Marking_{side}", rim, rim+side*.15, .035, edge_paint, range(count), rough=.4)
        if level in (2,6):
            strip(f"Double_Yellow_{side}", side*.08,side*.21,.032,(1,.53,.025),range(count))
        if level == 4:
            strip(f"Lane_{side}", side*2.45, side*2.6,.032,edge_paint,
                  [i for i in range(count) if i%5<2])
    if level == 3:
        strip("Center_Line", -.09, .09, .032,(1,.45,.015),[i for i in range(count) if i%5<3])
    add_facilities(level, points, width, mesh, edge, strip)
    add_scenery(level, points, width, mesh, edge, strip)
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
