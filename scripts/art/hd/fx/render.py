"""Renders simulated effects with the camera (45 degrees) and sun of the HD buildings.

python render.py <work folder> <effect animation id>...   (needs `pip install bpy`)
"""
import glob, math, os, sys, time
import bpy
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import catalog

work, wanted = sys.argv[1], sys.argv[2:]


def look(layer):
    """Smoke that sunlight falls on, and fire in dark red, orange and a pale core (DS16)."""
    mat = bpy.data.materials.new("volume")
    mat.use_nodes = True
    tree = mat.node_tree
    tree.nodes.clear()
    new, link = tree.nodes.new, tree.links.new

    def times(name, k):
        source, m = new("ShaderNodeAttribute"), new("ShaderNodeMath")
        source.attribute_name, m.operation = name, "MULTIPLY"
        link(source.outputs["Fac"], m.inputs[0])
        m.inputs[1].default_value = k
        return m.outputs[0]

    kind = layer["sim"]
    smoke, fire, both, out = new("ShaderNodeVolumePrincipled"), new("ShaderNodeEmission"), new("ShaderNodeAddShader"), new("ShaderNodeOutputMaterial")
    smoke.inputs["Density Attribute"].default_value = ""
    smoke.inputs["Color"].default_value = (*layer["soot"], 1)
    link(times("density_noise", {"flames": 9, "plume": 8, "skirt": 13, "dirt": 24}.get(kind, 28)), smoke.inputs["Density"])
    ramp = new("ShaderNodeValToRGB")
    stops = ramp.color_ramp.elements
    stops[0].position, stops[0].color = 0.03, (0, 0, 0, 1)
    stops[1].position, stops[1].color = 1, (1, 0.8, 0.36, 1)
    for place, color in ((0.2, (0.2, 0.012, 0, 1)), (0.42, (0.95, 0.12, 0.006, 1)), (0.68, (1, 0.42, 0.055, 1))):
        stops.new(place).color = color
    link(times("flame_noise", {"flames": 0.62}.get(kind, 0.72)), ramp.inputs[0])
    link(ramp.outputs[0], fire.inputs["Color"])
    link(times("flame_noise", {"flames": 13}.get(kind, 52)), fire.inputs["Strength"])
    link(smoke.outputs[0], both.inputs[0])
    link(fire.outputs[0], both.inputs[1])
    link(both.outputs[0], out.inputs["Volume"])
    return mat


def render(effect):
    name = f"{effect['id']}-{effect['animation']}"
    out = os.path.join(work, "frames", name)
    os.makedirs(out, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    loop = effect["kind"] == "loop"
    width, height = effect["size"] if loop else [round(effect["px"] * catalog.VIEW)] * 2
    across = effect["view"] if loop else catalog.VIEW
    camera = bpy.data.cameras.new("camera")
    camera.type, camera.sensor_fit, camera.ortho_scale = "ORTHO", "HORIZONTAL", across
    eye = bpy.data.objects.new("camera", camera)
    scene.collection.objects.link(eye)
    # The spot on the ground sits at 85% (loops), 66% (blasts) or half (in the air) of the frame's height
    anchor = 0.85 if loop else 0.5 if effect["animation"].startswith("air") else 0.66
    lift = (anchor - 0.5) * across * height / width / math.cos(math.pi / 4)
    eye.location, eye.rotation_euler = (0, -10, 10 + lift), (math.pi / 4, 0, 0)
    scene.camera = eye
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy, sun.color = 5, (1, 0.95, 0.88)
    lamp = bpy.data.objects.new("sun", sun)
    lamp.rotation_euler = Vector((10, -8, -14)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(lamp)
    world = scene.world = bpy.data.worlds.new("sky")
    world.use_nodes = True
    sky = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    sky.inputs[0].default_value, sky.inputs[1].default_value = (0.55, 0.63, 0.75, 1), 0.8
    r, c = scene.render, scene.cycles
    r.engine, r.film_transparent, r.resolution_x, r.resolution_y = "CYCLES", True, width, height
    r.image_settings.file_format, r.image_settings.color_mode = "PNG", "RGBA"
    c.device, c.samples, c.use_denoising, c.volume_bounces, c.max_bounces = "CPU", 24, True, 2, 4
    c.seed = 1
    scene.view_settings.view_transform = "Standard"

    if loop:
        count = effect["frames"] + catalog.LOOP_BLEND
        moments = [catalog.LOOP_START + i * 2 for i in range(count)]
    else:
        # Faster at the start, where everything happens
        last = catalog.sim_frames(effect) - 1
        moments = [round(last * (i / (effect["frames"] - 1)) ** 1.25) + 1 for i in range(effect["frames"])]
    looks = [look(layer) for layer in effect["layers"]]
    for i, moment in enumerate(moments):
        shown = []
        for layer, mat in zip(effect["layers"], looks):
            cloud = bpy.data.volumes.new("cloud")
            cloud.filepath = os.path.join(work, catalog.key(effect, layer), "noise", f"fluid_noise_{moment:04d}.vdb")
            cloud.materials.append(mat)
            body = bpy.data.objects.new("cloud", cloud)
            wide = catalog.BOX.get(layer["sim"], (4, 4))[0]
            floor = -2 if layer["sim"] == "flak" else -0.05
            body.matrix_world = Matrix.Translation((-wide / 2, -wide / 2, floor))
            if layer["sim"] == "plume":  # the wind blows to the right (DS16)
                lean = Matrix.Identity(4)
                lean[0][2] = 0.32
                body.matrix_world = lean @ body.matrix_world
            if layer["sim"] == "flames":  # seen from above, flames look flat unless they are drawn out
                body.matrix_world = Matrix.Diagonal((1.15, 1.15, 1.9, 1)) @ body.matrix_world
            scene.collection.objects.link(body)
            shown.append(body)
        r.filepath = os.path.join(out, f"{i:02d}.png")
        bpy.ops.render.render(write_still=True)
        for body in shown:
            bpy.data.objects.remove(body)


for effect in catalog.EFFECTS:
    name = f"{effect['id']}-{effect['animation']}"
    if name in wanted:
        start = time.time()
        render(effect)
        print(f"rendered {name} in {time.time() - start:.0f} s")
