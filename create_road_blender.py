import bpy
import math
from math import pi, sin, cos

# ==========================================
# CLEAR SCENE
# ==========================================
def clear_scene():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete()
    # Clean up orphaned data
    for block in bpy.data.meshes:
        if block.users == 0:
            bpy.data.meshes.remove(block)
    for block in bpy.data.materials:
        if block.users == 0:
            bpy.data.materials.remove(block)
    for block in bpy.data.curves:
        if block.users == 0:
            bpy.data.curves.remove(block)
    for block in bpy.data.objects:
        if block.users == 0:
            bpy.data.objects.remove(block)

clear_scene()

# ==========================================
# SETUP SCENE
# ==========================================
bpy.context.scene.render.engine = 'CYCLES'
bpy.context.scene.view_settings.view_transform = 'Filmic Bleach Baked'
bpy.context.scene.cycles.device = 'GPU'
bpy.context.scene.cycles.samples = 128
bpy.context.scene.cycles.use_denoising = True

# Lighting
world = bpy.data.worlds.new("World")
bpy.context.scene.world = world
world.color_settings = 'EXTREME'

# Sun light
sun = bpy.data.lights.new(name="Sun", type='SUN')
sun_obj = bpy.data.objects.new("Sun_OBJ", sun)
sun_obj.rotation_euler = (0.4, 0.0, 0.8)
bpy.context.collection.objects.link(sun_obj)

# Hemisphere world background
world.color = (0.85, 0.92, 0.98)  # Light blue sky

# ==========================================
# ROAD CREATION - Using Curve + Array
# ==========================================
def create_road_curve(name="Road_Curve"):
    """Create a curved road using a Bezier curve"""
    curve_data = bpy.data.curves.new(name=name, type='CURVE')
    curve_data.dim = '3D'
    curve_data.resolution_u = 4
    
    # Create a winding road shape (figure-8 or winding pattern)
    # This creates a "jalan raya" with gentle curves
    spline = curve_data.splines.new(type='BEZIER')
    spline.bezier_points.add(9)  # 10 points total
    
    # Set points for a winding road
    # Point 1: Start
    p = spline.bezier_points[0]
    p.co = (0, -20, 0)
    p.handle_right_type = 'AUTO'
    p.handle_left_type = 'AUTO'
    
    # Point 2: Curve up/right
    p = spline.bezier_points[1]
    p.co = (15, -15, 0)
    p.handle_right = (25, -10, 0)
    p.handle_left = (10, -20, 0)
    
    # Point 3: Sharp turn
    p = spline.bezier_points[2]
    p.co = (25, -5, 0)
    p.handle_right = (35, 0, 0)
    p.handle_left = (15, -10, 0)
    
    # Point 4: Straight
    p = spline.bezier_points[3]
    p.co = (35, 5, 0)
    p.handle_right = (45, 0, 0)
    p.handle_left = (25, 5, 0)
    
    # Point 5: Down curve
    p = spline.bezier_points[4]
    p.co = (40, 0, 0)
    p.handle_right = (50, -5, 0)
    p.handle_left = (35, 5, 0)
    
    # Point 6: Second sharp turn
    p = spline.bezier_points[5]
    p.co = (45, 8, 0)
    p.handle_right = (55, 12, 0)
    p.handle_left = (35, 4, 0)
    
    # Point 7: Straight section
    p = spline.bezier_points[6]
    p.co = (50, 15, 0)
    p.handle_right = (60, 15, 0)
    p.handle_left = (40, 15, 0)
    
    # Point 8: Final curve
    p = spline.bezier_points[7]
    p.co = (55, 10, 0)
    p.handle_right = (65, 5, 0)
    p.handle_left = (45, 15, 0)
    
    # Point 9: End
    p = spline.bezier_points[8]
    p.co = (60, 0, 0)
    p.handle_right = (70, 0, 0)
    p.handle_left = (55, 0, 0)
    
    # Point 10: closing
    p = spline.bezier_points[9]
    p.co = (50, -15, 0)
    p.handle_right = (60, -15, 0)
    p.handle_left = (40, -15, 0)
    
    # Add Bevel for road width
    curve_data.bevel_depth = 8
    curve_data.bevel_resolution = 8
    curve_data.bevel_mode = 'TOP'
    curve_data.fill_mode = 'BOTH'
    
    # Create object
    curve_obj = bpy.data.objects.new(name, curve_data)
    bpy.context.collection.objects.link(curve_obj)
    return curve_obj

road_obj = create_road_curve()

# ==========================================
# ARRAY MODIFIER FOR ROAD REPETITION
# ==========================================
def add_array_modifier(obj, count=20, offset=25):
    """Add array modifier to repeat the road"""
    modifier = obj.modifiers.new(name="Road_Array", type='ARRAY')
    modifier.count = count
    modifier.offset = offset
    modifier.use_object_offset = False
    # Curve follow
    curve_mod = obj.modifiers.new(name="Curve_Follow", type='CURVE')
    curve_mod.object = road_obj.data
    curve_mod.mode = 'TANGENT'
    curve_mod.use_curve_as_offset = True
    curve_mod.mapping = 'FULL'

add_array_modifier(road_obj, count=25, offset=20)

# ==========================================
# BUILDING TYPES - Indonesian style
# ==========================================

# Rumah sederhana
def create_simple_house(location, size=6, roof_color=(0.6, 0.3, 0.1), wall_color=(0.8, 0.6, 0.4)):
    # Base
    bpy.ops.mesh.primitive_cube_add(size=2, location=location)
    house = bpy.context.active_object
    house.scale = (size/2, size/2, 1)
    
    # Roof
    bpy.ops.mesh.primitive_cube_add(size=1, location=(location[0], location[1], location[2] + size))
    roof = bpy.context.active_object
    roof.scale = (size/1.5, size/1.5, 0.5)
    roof.rotation_euler = (pi/2, 0, 0)
    roof.data.materials.append(create_material(roof_color))
    
    # Walls
    wall_color_matl = create_material(wall_color)
    house.data.materials.append(wall_color_matl)
    
    return house

# Warung makan (food stall)
def create_food_stall(location, width=4, depth=3):
    # Stall base
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    stall = bpy.context.active_object
    stall.scale = (width/2, depth/2, 1.5)
    
    # Roof
    bpy.ops.mesh.primitive_cube_add(size=1, location=(location[0], location[1], location[2] + 1.5))
    roof = bpy.context.active_object
    roof.scale = (width/1.2, depth/1.2, 0.4)
    roof.rotation_euler = (pi/2, 0, 0)
    roof.data.materials.append(create_material((0.8, 0.4, 0.1)))
    
    # Add sign
    bpy.ops.mesh.primitive_cylinder_add(radius=0.3, location=(location[0], location[1] - depth/2 - 1, location[2] + 1.2))
    sign = bpy.context.active_object
    sign.scale = (1, 0.5, 1)
    sign.data.materials.append(create_material((1, 1, 0)))
    
    return stall

# Warung Madura
def create_warung_madura(location, width=5, depth=4):
    # Main structure
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    building = bpy.context.active_object
    building.scale = (width/2, depth/2, 2)
    
    # Distinctive Madura roof (split roof)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(location[0], location[1], location[2] + 2))
    roof = bpy.context.active_object
    roof.scale = (width/1.5, depth/1.5, 0.6)
    roof.rotation_euler = (pi/2, 0, 0)
    
    # Add characteristic "soko" decoration
    bpy.ops.mesh.primitive_cube_add(size=0.5, location=(location[0] - width/2 + 1, location[1], location[2] + 1.5))
    decor = bpy.context.active_object
    decor.data.materials.append(create_material((0.5, 0.3, 0.1)))
    
    # Warung sign
    bpy.ops.mesh.primitive_cylinder_add(radius=0.4, location=(location[0] + width/2 - 1, location[1] + depth/2 + 1, location[2] + 1.5))
    sign = bpy.context.active_object
    sign.scale = (1, 0.8, 1)
    sign.data.materials.append(create_material((1, 0.5, 0)))
    
    return building

# Sekolah SD
def create_school_sd(location, width=12, depth=10):
    # Main building
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    school = bpy.context.active_object
    school.scale = (width/2, depth/2, 3)
    
    # Roof
    bpy.ops.mesh.primitive_cube_add(size=1, location=(location[0], location[1], location[2] + 3))
    roof = bpy.context.active_object
    roof.scale = (width/1.3, depth/1.3, 0.5)
    roof.rotation_euler = (pi/2, 0, 0)
    roof.data.materials.append(create_material((0.6, 0.2, 0.1)))
    
    # Windows
    for i in range(4):
        for j in range(6):
            x = location[0] + (i - 1.5) * width/3
            y = location[1] + (j - 2.5) * depth/5
            bpy.ops.mesh.primitive_cube_add(size=0.4, location=(x, y, location[2] + 1.5))
            window = bpy.context.active_object
            window.data.materials.append(create_material((0.8, 0.8, 1)))
    
    # Gate
    bpy.ops.mesh.primitive_cylinder_add(radius=0.8, location=(location[0], location[1] - depth/2 - 2, location[2] + 1))
    gate = bpy.context.active_object
    gate.scale = (1, 2, 1.5)
    gate.data.materials.append(create_material((0.5, 0.5, 0.5)))
    
    return school

# Sekolah SMP
def create_school_smp(location, width=15, depth=12):
    # Similar to SD but larger
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    school = bpy.context.active_object
    school.scale = (width/2, depth/2, 3.5)
    
    # Roof
    bpy.ops.mesh.primitive_cube_add(size=1, location=(location[0], location[1], location[2] + 3.5))
    roof = bpy.context.active_object
    roof.scale = (width/1.5, depth/1.5, 0.55)
    roof.rotation_euler = (pi/2, 0, 0)
    roof.data.materials.append(create_material((0.6, 0.2, 0.1)))
    
    # More windows
    for i in range(5):
        for j in range(8):
            x = location[0] + (i - 2) * width/4
            y = location[1] + (j - 3.5) * depth/6
            bpy.ops.mesh.primitive_cube_add(size=0.45, location=(x, y, location[2] + 1.75))
            window = bpy.context.active_object
            window.data.materials.append(create_material((0.8, 0.8, 1)))
    
    # Gate
    bpy.ops.mesh.primitive_cylinder_add(radius=1, location=(location[0], location[1] - depth/2 - 2, location[2] + 1.2))
    gate = bpy.context.active_object
    gate.scale = (1, 2.5, 1.5)
    gate.data.materials.append(create_material((0.5, 0.5, 0.5)))
    
    return school

# SMA
def create_school_sma(location, width=20, depth=15):
    # Largest school
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    school = bpy.context.active_object
    school.scale = (width/2, depth/2, 4)
    
    # Roof with multiple slopes
    bpy.ops.mesh.primitive_cube_add(size=1, location=(location[0], location[1], location[2] + 4))
    roof = bpy.context.active_object
    roof.scale = (width/1.8, depth/1.8, 0.6)
    roof.rotation_euler = (pi/2, 0, 0)
    roof.data.materials.append(create_material((0.5, 0.15, 0.1)))
    
    # Windows - many
    for i in range(6):
        for j in range(10):
            x = location[0] + (i - 2.5) * width/4
            y = location[1] + (j - 4.5) * depth/7
            bpy.ops.mesh.primitive_cube_add(size=0.5, location=(x, y, location[2] + 2))
            window = bpy.context.active_object
            window.data.materials.append(create_material((0.8, 0.8, 1)))
    
    # Main gate
    bpy.ops.mesh.primitive_cylinder_add(radius=1.5, location=(location[0], location[1] - depth/2 - 3, location[2] + 1.5))
    gate = bpy.context.active_object
    gate.scale = (1, 3, 2)
    gate.data.materials.append(create_material((0.5, 0.5, 0.5)))
    
    # Flag
    bpy.ops.mesh.primitive_cylinder_add(radius=0.2, location=(location[0] + width/2 + 2, location[1], location[2] + 3))
    flag = bpy.context.active_object
    flag.scale = (1, 3, 0.3)
    flag.data.materials.append(create_material((1, 0, 0)))
    
    return school

# Pos (Post Office)
def create_pos(location, width=6, depth=5):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    pos_building = bpy.context.active_object
    pos_building.scale = (width/2, depth/2, 2.5)
    
    # Roof
    bpy.ops.mesh.primitive_cube_add(size=1, location=(location[0], location[1], location[2] + 2.5))
    roof = bpy.context.active_object
    roof.scale = (width/1.2, depth/1.2, 0.45)
    roof.rotation_euler = (pi/2, 0, 0)
    roof.data.materials.append(create_material((0.8, 0.8, 0.8)))
    
    # Clock tower element
    bpy.ops.mesh.primitive_cylinder_add(radius=0.5, location=(location[0], location[1] + depth/2 + 1, location[2] + 2))
    clock_tower = bpy.context.active_object
    clock_tower.scale = (0.8, 0.8, 2)
    clock_tower.data.materials.append(create_material((0.5, 0.5, 0.5)))
    
    # Window panels
    for i in range(3):
        for j in range(4):
            x = location[0] + (i - 1) * width/3
            y = location[1] + (j - 1.5) * depth/4
            bpy.ops.mesh.primitive_cube_add(size=0.3, location=(x, y, location[2] + 1.25))
            window = bpy.context.active_object
            window.data.materials.append(create_material((1, 1, 1)))
    
    return pos_building

# Gedung Rumah Sakit
def create_rumah_sakit(location, width=25, depth=30, height=8):
    # Hospital main building
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    hospital = bpy.context.active_object
    hospital.scale = (width/2, depth/2, height)
    
    # Roof
    bpy.ops.mesh.primitive_cube_add(size=1, location=(location[0], location[1], location[2] + height))
    roof = bpy.context.active_object
    roof.scale = (width/2.5, depth/2.5, 0.8)
    roof.rotation_euler = (pi/2, 0, 0)
    roof.data.materials.append(create_material((0.9, 0.9, 0.9)))
    
    # Wing extensions
    for offset in [0, 15, -15]:
        bpy.ops.mesh.primitive_cube_add(size=1, location=(location[0] + offset, location[1] - depth/3, location[2] + height/2))
        wing = bpy.context.active_object
        wing.scale = (4, 6, height/2)
        wing.data.materials.append(create_material((0.9, 0.9, 0.9)))
    
    # Emergency tower
    bpy.ops.mesh.primitive_cylinder_add(radius=1, location=(location[0] + width/2 + 3, location[1], location[2] + height/2))
    tower = bpy.context.active_object
    tower.scale = (1, 1, height/1.5)
    tower.data.materials.append(create_material((0.9, 0.9, 0.9)))
    
    # Windows - many
    for i in range(8):
        for j in range(12):
            x = location[0] + (i - 3) * width/4
            y = location[1] + (j - 5) * depth/6
            bpy.ops.mesh.primitive_cube_add(size=0.5, location=(x, y, location[2] + height/2))
            window = bpy.context.active_object
            window.data.materials.append(create_material((0.9, 0.9, 1)))
    
    # Gate/entrance
    bpy.ops.mesh.primitive_cylinder_add(radius=2, location=(location[0], location[1] - depth/2 - 3, location[2] + 2))
    gate = bpy.context.active_object
    gate.scale = (2, 4, 3)
    gate.data.materials.append(create_material((0.6, 0.6, 0.6)))
    
    return hospital

# Menara Listrik (Electricity Post)
def create_listrik_post(location, height=12):
    # Pole
    bpy.ops.mesh.primitive_cylinder_add(radius=0.5, location=location)
    pole = bpy.context.active_object
    pole.scale = (0.5, 0.5, height/2)
    
    # Transformer box
    bpy.ops.mesh.primitive_cube_add(size=1, location=(location[0], location[1] - 1, location[2] + height/2 + 1))
    box = bpy.context.active_object
    box.scale = (1.5, 1, height/2 + 1)
    box.data.materials.append(create_material((0.5, 0.5, 0.5)))
    
    # Wires (simple representation)
    for angle in [0, 90, 180, 270]:
        rad = math.radians(angle)
        x = location[0] + math.cos(rad) * 6
        y = location[1] + math.sin(rad) * 6
        bpy.ops.mesh.primitive_cylinder_add(radius=0.1, location=(x, y, location[2] + height/2))
        wire = bpy.context.active_object
        wire.scale = (6, 0.2, 0.2)
        wire.data.materials.append(create_material((0.5, 0.5, 0.5)))
    
    return pole

# Helper: Create material
def create_material(color):
    mat = bpy.data.materials.new(name=f"Mat_{color}")
    mat.diffuse_color = (*color, 1)
    mat.metallic = 0.1
    mat.roughness = 0.8
    return mat

# ==========================================
# DISTRIBUTE BUILDINGS ALONG ROAD
# ==========================================

def distribute_buildings_along_road(road_obj, building_count=30):
    """Distribute various buildings along the road curve"""
    
    # Get curve points
    curve = road_obj.data
    spline = curve.splines[0]
    points = spline.bezier_points
    
    building_types = [
        ("house", create_simple_house),
        ("warung_makan", create_food_stall),
        ("warung_madura", create_warung_madura),
        ("school_sd", create_school_sd),
        ("school_smp", create_school_smp),
        ("school_sma", create_school_sma),
        ("pos", create_pos),
        ("rumah_sakit", create_rumah_sakit),
        ("listrik", create_listrik_post),
    ]
    
    # Distribute at regular intervals
    for i in range(building_count):
        # Get point on curve
        t = (i / building_count) * (len(points) - 1)
        idx = int(t)
        t_frac = t - idx
        
        # Interpolate point
        p1 = points[idx].co
        if idx < len(points) - 1:
            p2 = points[idx + 1].co
            p = (1 - t_frac) * p1 + t_frac * p2
        else:
            p = p1
        
        # Get tangent for orientation
        if idx < len(points) - 1:
            tangent = (p2 - p1).normalized()
        else:
            tangent = (p - p1).normalized
        
        # Z-up adjustment
        up = (0, 0, 1)
        
        # Calculate rotation to face road direction
        # Simple: point Y forward along road
        forward = tangent
        # Right vector
        right = ( -forward.y, forward.x, 0 ).normalized if abs(forward.x) > 0.001 else (0, 0, 1)
        # Up
        up = forward.cross(right).normalized if right else (0, 0, 1)
        
        # Building type selection (cycle through types)
        btype = building_types[i % len(building_types)]
        btype_name, btype_func = btype
        
        # Position with offset from road
        offset_dist = 8 + (i % 5) * 3  # Varying distance from road
        
        # Position building
        if btype_name == "listrik":
            # Posts go right next to road
            bpos = (p[0], p[1] + forward[1] * offset_dist + right[1] * 3, p[2] + forward[2] * offset_dist + right[2] * 3)
            create_listrik_post(bpos)
        elif btype_name == "rumah_sakit":
            # Hospitals bigger, spread out
            if i % 8 == 0:
                bpos = (p[0] + (i//8) * 20, p[1] + 15, p[2])
                create_rumah_sakit(bpos)
        elif btype_name == "school_sma":
            # SMA less frequent
            if i % 10 == 0:
                bpos = (p[0] + (i//10) * 25, p[1] + 20, p[2])
                create_school_sma(bpos)
        elif btype_name == "school_smp":
            # SMP
            if i % 7 == 0:
                bpos = (p[0] + (i//7) * 22, p[1] + 18, p[2])
                create_school_smp(bpos)
        elif btype_name == "school_sd":
            # SD most frequent
            if i % 5 == 0:
                bpos = (p[0] + (i//5) * 15, p[1] + 12, p[2])
                create_school_sd(bpos)
        elif btype_name == "warung_madura":
            # Warung Madura
            if i % 6 == 0:
                bpos = (p[0] + (i//6) * 8, p[1] + 6, p[2] + 1)
                create_warung_madura(bpos)
        elif btype_name == "warung_makan":
            # Food stalls
            if i % 4 == 0:
                bpos = (p[0] + (i//4) * 5, p[1] + 4, p[2] + 0.5)
                create_food_stall(bpos)
        elif btype_name == "house":
            # Simple houses
            if i % 3 == 0:
                bpos = (p[0] + (i//3) * 6, p[1] + 5, p[2] + 0.5)
                create_simple_house(bpos)
        elif btype_name == "pos":
            # Post office
            if i % 12 == 0:
                bpos = (p[0] + (i//12) * 18, p[1] + 10, p[2])
                create_pos(bpos)
    
    print(f"Distributed {building_count} building instances along road")

distribute_buildings_along_road(road_obj, building_count=40)

# ==========================================
# ADD GRASS/GROUND
# ==========================================
def add_ground():
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -1))
    ground = bpy.context.active_object
    ground.scale = (50, 50, 1)
    ground.data.materials.append(create_material((0.2, 0.5, 0.2)))  # Green grass
    
    # Subdivision for detail
    ground.modifiers.new(name="Subdivision", type='SUBSURF').levels = 3
    ground.modifiers.new(name="Subdivision", type='SUBSURF').render_levels = 4

add_ground()

# ==========================================
# CAMERA SETUP
# ==========================================
def setup_camera():
    bpy.ops.object.camera_add(location=(50, -30, 20))
    camera = bpy.context.active_object
    camera.rotation_euler = (1.2, 0, 0.5)
    bpy.context.scene.camera = camera
    
    # Target look-at
    bpy.ops.object.empty_add(location=(0, 0, 0))
    target = bpy.context.active_object
    target.name = "Target"
    camera.data.track_to = camera.constraints.new(type='TRACK_TO')
    camera.data.track_to.target = target
    camera.data.track_to.up = (0, 0, 1)
    camera.data.track_to.track_axis = 'TRACK_NEGATIVE_Z'
    camera.data.track_to.up_axis = 'UP_Y'

setup_camera()

# ==========================================
# RENDER SETTINGS
# ==========================================
bpy.context.scene.view_settings.look = 'LOW_CONTRAST'
bpy.context.scene.view_settings.display_device = 'sRGB'

print("=== Blender scene created successfully ===")
print("Road with Indonesian buildings ready!")
print("Building types included:")
print("  - Rumah sederhana")
print("  - Warung makan")
print("  - Warung Madura")
print("  - Sekolah SD, SMP, SMA")
print("  - Pos (Post Office)")
print("  - Rumah Sakit")
print("  - Menara Listrik")
print("  - Curved road with array modifier")