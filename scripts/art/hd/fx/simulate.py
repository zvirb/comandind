"""Simulates the fire and smoke of one effect. Runs inside Blender; see make.sh.

blender -b -P simulate.py -- <work folder> <effect animation id>
Lengths are explosion radii; z points up.
"""
import math, os, random, sys, time
import bpy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import catalog

work, wanted = sys.argv[sys.argv.index("--") + 1:]
effect = next(e for e in catalog.EFFECTS if f"{e['id']}-{e['animation']}" == wanted)
frames = catalog.sim_frames(effect)
GUNS = ("cannon", "brake", "backblast", "twin")
MIDDLE = ("flak", "puff", *GUNS)  # in the air, away from the ground


def simulate(layer):
    out = os.path.join(work, catalog.key(effect, layer))
    if os.path.exists(os.path.join(out, "noise", f"fluid_noise_{frames:04d}.vdb")):
        return
    random.seed(layer["seed"])
    rnd = random.random
    kind = layer["sim"]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.frame_start, scene.frame_end = 1, frames
    wide, tall = catalog.BOX.get(kind, (4, 4))
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, tall / 2 - 0.05 if kind not in MIDDLE else 0))
    domain = bpy.context.object
    domain.scale = (wide, wide, tall)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    modifier = domain.modifiers.new("Fluid", "FLUID")
    modifier.fluid_type = "DOMAIN"
    d = modifier.domain_settings
    d.domain_type = "GAS"
    d.resolution_max = effect["res"]
    d.use_adaptive_domain = False
    d.cache_directory, d.cache_type = out, "ALL"
    d.cache_frame_start, d.cache_frame_end = 1, frames
    d.time_scale = {"flames": 1.5, "plume": 1.8}.get(kind, 1)
    d.use_noise, d.noise_scale, d.noise_strength = True, 2, 1.2
    d.use_collision_border_bottom = kind not in MIDDLE
    # Hot gas rises; earth is heavy and falls back
    d.alpha, d.beta, d.vorticity = {"dirt": (-0.55, 0.3, 0.12), "skirt": (-0.1, 0.4, 0.2), "flak": (0.1, 0.6, 0.3),
                                    "flames": (0.5, 3.2, 0.3), "plume": (0.3, 1.6, 0.25)}.get(kind, (0.05, 0.25, 0.3) if kind in MIDDLE else (0.6, 1.6, 0.25))
    d.burning_rate = {"flames": 0.7, "flak": 1.3, "dirt": 1.6}.get(kind, 0.5 + rnd() * 0.12)
    d.flame_smoke = {"flames": 0.35, "flak": 1.6}.get(kind, 1.1)
    d.flame_vorticity, d.flame_max_temp, d.flame_ignition = 0.6, 3.0, 1.2
    d.use_dissolve_smoke, d.use_dissolve_smoke_log = True, kind == "plume"
    d.dissolve_speed = {"flames": 14, "plume": 26, "dirt": 70, "skirt": 60}.get(kind, 75 if kind in MIDDLE[1:] else 94)

    def emitter(place, radius, velocity=(0, 0, 0), normal=0.0, fuel=0.0, smoke=1.0, heat=2.5, until=None, start=1):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=radius, location=place)
        body = bpy.context.object
        m = body.modifiers.new("Fluid", "FLUID")
        m.fluid_type = "FLOW"
        s = m.flow_settings
        s.flow_type = "BOTH" if fuel and smoke else "FIRE" if fuel else "SMOKE"
        s.flow_behavior = "INFLOW"
        s.fuel_amount, s.density, s.temperature = fuel, smoke, heat
        s.use_initial_velocity, s.velocity_normal, s.velocity_coord = True, normal, velocity
        if until:
            for on, frame in ((start == 1, 1), (True, start), (False, until)):
                s.use_inflow = on
                s.keyframe_insert("use_inflow", frame=frame)
        return s

    if kind == "fireball":
        lean, count = rnd() * 6.283, 14
        for i in range(count):
            a, up = i * 2.39996 + rnd() * 0.5, (i + 0.5) / count
            far = 0.08 + 0.3 * math.sqrt(1 - up * up)
            v = (3.0 + rnd() * 2.5) * (1 + 0.25 * math.cos(a - lean))
            emitter((math.cos(a) * far, math.sin(a) * far, 0.15 + up * 0.25), 0.07 + rnd() * 0.1,
                    (math.cos(a) * v, math.sin(a) * v, 1.5 + up * 4), 2.0, fuel=1.7 + rnd() * 1.2, until=4 + random.randint(0, 2))
    elif kind == "dirt":
        for i in range(11):
            a, steep = i * 2.39996 + rnd() * 0.7, 0.5 + rnd() * 0.75
            v = 6 + rnd() * 5
            emitter((math.cos(a) * 0.12, math.sin(a) * 0.12, 0.1), 0.06 + rnd() * 0.05,
                    (math.cos(a) * math.cos(steep) * v, math.sin(a) * math.cos(steep) * v, math.sin(steep) * v),
                    smoke=1.3, heat=0.2, until=5 + random.randint(0, 3))
        emitter((0, 0, 0.12), 0.2, (0, 0, 2.5), 3.0, fuel=1.5, smoke=0.4, until=3)
    elif kind == "skirt":
        for i in range(12):
            a, v = i / 12 * 6.283 + rnd() * 0.4, 4.5 + rnd() * 2.5
            emitter((math.cos(a) * 0.4, math.sin(a) * 0.4, 0.05), 0.08 + rnd() * 0.05,
                    (math.cos(a) * v, math.sin(a) * v, 0.5 + rnd() * 0.7), smoke=0.9, heat=0.3, until=5 + random.randint(0, 3))
    elif kind == "flak":
        for i in range(12):
            z = 1 - 2 * (i + 0.5) / 12
            a, flat, v = i * 2.39996 + rnd() * 0.6, math.sqrt(1 - z * z), 3.0 + rnd() * 3
            emitter((math.cos(a) * flat * 0.18, math.sin(a) * flat * 0.18, z * 0.18), 0.06 + rnd() * 0.07,
                    (math.cos(a) * flat * v, math.sin(a) * flat * v, z * v), 1.0, fuel=1.1 + rnd() * 0.5, until=4)
    elif kind in GUNS:
        def jet(angle, speed, radius, until, side=0.0):
            """Smoke shot out in one direction, not quite evenly."""
            for i in range(4):
                a, v = angle + (rnd() - 0.5) * 0.45, speed * (0.5 + rnd() * 0.7)
                emitter((math.cos(angle) * 0.1 * i, side + math.sin(angle) * 0.1 * i, (rnd() - 0.5) * 0.08), radius * (0.7 + rnd() * 0.6),
                        (math.cos(a) * v, math.sin(a) * v, (rnd() - 0.4) * v * 0.25), 0.3, smoke=1.1, heat=0.8, until=until + random.randint(0, 2))
        if kind == "cannon":
            jet(0, 15, 0.1, 5)
        elif kind == "brake":  # a muzzle brake throws gas to both sides and a little back
            jet(0, 15, 0.1, 5)
            for side in (1, -1):
                jet(side * 1.75, 10, 0.08, 4, side * 0.05)
        elif kind == "backblast":  # out of the back of the launcher
            jet(math.pi, 16, 0.13, 6)
            jet(0, 5, 0.07, 3)
        else:
            for side in (0.13, -0.13):
                jet(0, 12, 0.06, 4, side)
    elif kind == "puff":
        for i in range(6):
            a, v = i * 2.39996 + rnd(), 1.5 + rnd() * 2
            emitter((math.cos(a) * 0.2, math.sin(a) * 0.2, (rnd() - 0.5) * 0.3), 0.16 + rnd() * 0.12,
                    (math.cos(a) * v, math.sin(a) * v, (rnd() - 0.4) * v), smoke=1.0, heat=0.8, until=4)
    elif kind == "flames":
        for i in range(5):
            a, far = i * 2.39996, layer["wide"] * math.sqrt(i / 5)
            s = emitter((math.cos(a) * far, math.sin(a) * far, 0.05), layer["wide"] * (0.25 + rnd() * 0.25), (0, 0, 1.2), 0.2, fuel=0.8, smoke=0.25)
            for frame in range(1, frames, 5):  # flames lick up and die down
                s.fuel_amount = 0.35 + rnd() * 1.0
                s.keyframe_insert("fuel_amount", frame=frame)
    elif kind == "plume":
        for i in range(3):
            a, far = i * 2.1, layer["wide"] * 0.45
            s = emitter((math.cos(a) * far, math.sin(a) * far, 0.05), layer["wide"] * (0.5 + rnd() * 0.2), (0, 0, 2.6), 0.1, smoke=layer["dense"], heat=1.6)
            for frame in range(1, frames, 6):  # it comes in puffs
                s.density = layer["dense"] * (0.45 + rnd() * 1.0)
                s.keyframe_insert("density", frame=frame)

    bpy.context.view_layer.objects.active = domain
    with bpy.context.temp_override(object=domain, active_object=domain, selected_objects=[domain]):
        bpy.ops.fluid.bake_all()


start = time.time()
for layer in effect["layers"]:
    simulate(layer)
print(f"simulated {wanted} in {time.time() - start:.0f} s")
sys.stdout.flush()
os._exit(0)  # this Blender crashes on its way out
