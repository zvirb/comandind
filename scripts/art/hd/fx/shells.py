"""Renders shells, bombs and rockets as small 3D models, pointing to the right.

python shells.py <work folder>   (needs `pip install bpy`)
The game turns them, so the light comes almost straight from above.
"""
import math, os, sys
import bpy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import catalog

out = os.path.join(sys.argv[1], "shells")
os.makedirs(out, exist_ok=True)
STEEL, BRASS, OLIVE, BLACK = (0.16, 0.17, 0.18), (0.55, 0.33, 0.1), (0.13, 0.15, 0.07), (0.03, 0.03, 0.035)
PALE, RED, YELLOW = (0.62, 0.62, 0.58), (0.45, 0.04, 0.02), (0.7, 0.42, 0.03)


def paint(color, metal):
    mat = bpy.data.materials.new("paint")
    mat.use_nodes = True
    skin = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    skin.inputs["Base Color"].default_value = (*color, 1)
    skin.inputs["Metallic"].default_value, skin.inputs["Roughness"].default_value = metal, 0.42
    return mat


def turned(parts, sides=40):
    """A round body: each part is a list of (x, radius) and its paint."""
    for points, color, metal in parts:
        ring = [(x, r * math.cos(a), r * math.sin(a)) for x, r in points for a in (i / sides * math.tau for i in range(sides))]
        faces = [(j * sides + i, j * sides + (i + 1) % sides, (j + 1) * sides + (i + 1) % sides, (j + 1) * sides + i)
                 for j in range(len(points) - 1) for i in range(sides)]
        mesh = bpy.data.meshes.new("body")
        mesh.from_pydata(ring, [], faces)
        for face in mesh.polygons:
            face.use_smooth = True
        mesh.materials.append(paint(color, metal))
        bpy.context.scene.collection.objects.link(bpy.data.objects.new("body", mesh))


def fins(x0, x1, sweep, inner, outer, color):
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        y, z = math.cos(a), math.sin(a)
        flat = [(x0, inner), (x1, inner), (x1 - sweep, outer), (x0 - sweep * 0.4, outer)]
        corners = [(x, r * y + s * z * 0.012, r * z - s * y * 0.012) for s in (-1, 1) for x, r in flat]
        mesh = bpy.data.meshes.new("fin")
        mesh.from_pydata(corners, [], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)])
        mesh.materials.append(paint(color, 0.3))
        bpy.context.scene.collection.objects.link(bpy.data.objects.new("fin", mesh))


def nose(x0, x1, r, tip=0.0, steps=9):
    """A pointed arch from the full radius to the tip."""
    return [(x0 + (x1 - x0) * i / steps, tip + (r - tip) * math.sqrt(max(0, 1 - (i / steps) ** 1.8))) for i in range(steps + 1)]


# Lengths are 1 from end to end
def shell():
    turned([([(-0.5, 0), (-0.5, 0.15), (-0.38, 0.185), (-0.33, 0.185)], STEEL, 0.8), ([(-0.33, 0.2), (-0.24, 0.2)], BRASS, 0.9),
            ([(-0.24, 0.185), *nose(-0.02, 0.5, 0.185)], STEEL, 0.8)])


def lob():
    turned([([(-0.5, 0), (-0.5, 0.17), (-0.36, 0.215)], STEEL, 0.7), ([(-0.36, 0.225), (-0.28, 0.225)], BRASS, 0.9),
            ([(-0.28, 0.215), *nose(-0.05, 0.4, 0.215, 0.05)], OLIVE, 0.2), ([(0.38, 0.065), (0.5, 0.0)], BRASS, 0.9)])


def bomb():
    turned([([(-0.42, 0.03), (-0.12, 0.17), (0.08, 0.19), (0.2, 0.19)], OLIVE, 0.15), ([(0.2, 0.193), (0.25, 0.19)], YELLOW, 0),
            ([*nose(0.25, 0.47, 0.187, 0.03)], OLIVE, 0.15), ([(0.46, 0.035), (0.5, 0)], STEEL, 0.8)])
    fins(-0.5, -0.24, 0, 0.03, 0.2, OLIVE)


def rocket():
    turned([([(-0.5, 0), (-0.5, 0.05), (-0.44, 0.065), (0.12, 0.065)], OLIVE, 0.2), ([(0.12, 0.068), (0.17, 0.1), (0.22, 0.1)], BLACK, 0.3),
            ([*nose(0.22, 0.5, 0.1)], RED, 0.1)])
    fins(-0.48, -0.28, 0.08, 0.05, 0.19, STEEL)


def missile():
    turned([([(-0.5, 0), (-0.5, 0.05), (-0.42, 0.06), (0.2, 0.06)], PALE, 0.3), ([(0.2, 0.062), (0.25, 0.062)], BLACK, 0.2),
            ([*nose(0.25, 0.5, 0.06)], PALE, 0.3)])
    fins(-0.48, -0.32, 0.07, 0.05, 0.2, PALE)
    fins(0.02, 0.14, 0.06, 0.05, 0.14, PALE)


for name, (model, length) in catalog.SHELLS.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    globals()[model]()
    size = catalog.FRAME["fx-projectiles"]
    camera = bpy.data.cameras.new("camera")
    camera.type, camera.ortho_scale = "ORTHO", size / length
    eye = bpy.data.objects.new("camera", camera)
    eye.location = (0, 0, 5)
    scene.collection.objects.link(eye)
    scene.camera = eye
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy, sun.angle, sun.color = 5, 0.6, (1, 0.95, 0.88)
    lamp = bpy.data.objects.new("sun", sun)
    lamp.rotation_euler = (math.radians(-22), 0, 0)
    scene.collection.objects.link(lamp)
    world = scene.world = bpy.data.worlds.new("sky")
    world.use_nodes = True
    sky = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    sky.inputs[0].default_value, sky.inputs[1].default_value = (0.55, 0.63, 0.75, 1), 0.7
    r = scene.render
    r.engine, r.film_transparent, r.resolution_x, r.resolution_y = "CYCLES", True, size * 4, size * 4
    r.image_settings.file_format, r.image_settings.color_mode = "PNG", "RGBA"
    scene.cycles.device, scene.cycles.samples = "CPU", 32
    scene.view_settings.view_transform = "Standard"
    r.filepath = os.path.join(out, f"{name}.png")
    bpy.ops.render.render(write_still=True)
    print("rendered", name)
