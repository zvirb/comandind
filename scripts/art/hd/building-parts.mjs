/**
 * Shared Three.js HD PBR building construction helpers (DS14 / DS02).
 *
 * Coordinate convention under the 45-degree orthographic building camera:
 *   - 1 world X unit = 1 tile (48 px)
 *   - `Z_DEPTH_SCALE = Math.SQRT2`: a ground plate of `(wTiles, hTiles * Math.SQRT2)`
 *     projects to EXACTLY `(wTiles * 48, hTiles * 48)` pixels.
 *   - Vertical +Y moves a point up the screen by `0.707 * height * 48` px.
 */
export const Z_DEPTH_SCALE = Math.SQRT2;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createHazardStripeMaterial(THREE, stripeA = "#D8A824", stripeB = "#1D2026") {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = stripeB;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = stripeA;
  const step = 32;
  for (let i = -size; i < size * 2; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + step * 0.5, 0);
    ctx.lineTo(i + step * 0.5 - size, size);
    ctx.lineTo(i - size, size);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "rgba(18, 20, 24, 0.16)";
  for (let y = 0; y < size; y += 8) ctx.fillRect(0, y, size, 2);
  const map = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.68, metalness: 0.18 });
}

export function createConcreteSlabMaterial(THREE, baseHex = "#63676C", seed = 10) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rng = mulberry32(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle tile slab expansion grid
  ctx.strokeStyle = "rgba(22, 25, 29, 0.36)";
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, size - 4, size - 4);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  // Gritty concrete speckle
  for (let i = 0; i < 900; i++) {
    const x = Math.floor(rng() * size);
    const y = Math.floor(rng() * size);
    const v = rng() > 0.5 ? "rgba(220,224,228,0.09)" : "rgba(24,26,30,0.14)";
    ctx.fillStyle = v;
    ctx.fillRect(x, y, 2, 2);
  }

  // B33: weathered edge dust/earth vignette so slabs blend naturally onto grass, sand & snow
  const edgeGrad = ctx.createRadialGradient(
    size * 0.5, size * 0.5, size * 0.28,
    size * 0.5, size * 0.5, size * 0.72
  );
  edgeGrad.addColorStop(0, "rgba(0, 0, 0, 0)");
  edgeGrad.addColorStop(0.75, "rgba(56, 48, 36, 0.12)");
  edgeGrad.addColorStop(1, "rgba(28, 24, 18, 0.34)");
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, size, size);

  // Trodden dust speckles along slab perimeter
  for (let i = 0; i < 240; i++) {
    const side = Math.floor(rng() * 4);
    const inset = rng() * 22;
    const along = rng() * size;
    const x = side === 0 ? inset : side === 1 ? size - inset - 4 : along;
    const y = side === 2 ? inset : side === 3 ? size - inset - 4 : along;
    ctx.fillStyle = rng() > 0.45 ? "rgba(88, 76, 56, 0.22)" : "rgba(22, 20, 18, 0.26)";
    ctx.fillRect(x, y, 2 + rng() * 4, 2 + rng() * 4);
  }

  const map = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.88, metalness: 0.08 });
}

/**
 * Exact footprint ground plate spanning `(wTiles, hTiles * Z_DEPTH_SCALE)`.
 * Never team-colored per DS14 section 3.
 */
export function createGroundPlate(THREE, materials, wTiles, hTiles, {
  slabColor = "#66696D",
  curbColor = "#2B2E33",
  seed = 101,
  dockStrip = false
} = {}) {
  const plate = new THREE.Group();
  const depth = hTiles * Z_DEPTH_SCALE;
  const slabMat = createConcreteSlabMaterial(THREE, slabColor, seed);
  if (slabMat.map) slabMat.map.repeat.set(Math.max(1, wTiles / 2), Math.max(1, hTiles / 2));
  const curbMat = materials.createMetalMaterial(curbColor, { seed: seed + 1, roughness: 0.72, metalness: 0.35 });

  // Slight inset (0.04) so 1px contour stays cleanly inside the exact tile footprint
  // B33: tight dark contact footing skirt seats the concrete slab firmly into the ground
  const aoSkirtMat = new THREE.MeshStandardMaterial({
    color: "#221E18",
    roughness: 0.96,
    metalness: 0.04
  });
  const aoSkirt = new THREE.Mesh(new THREE.BoxGeometry(wTiles, 0.03, depth), aoSkirtMat);
  aoSkirt.position.set(0, 0.015, 0);
  aoSkirt.receiveShadow = true;
  plate.add(aoSkirt);

  const baseH = 0.08;
  const base = new THREE.Mesh(new THREE.BoxGeometry(wTiles - 0.04, baseH, depth - 0.04), curbMat);
  base.position.set(0, baseH * 0.5, 0);
  base.receiveShadow = true;
  plate.add(base);

  const top = new THREE.Mesh(new THREE.BoxGeometry(wTiles - 0.14, 0.04, depth - 0.14), slabMat);
  top.position.set(0, baseH + 0.02, 0);
  top.receiveShadow = true;
  plate.add(top);

  // Corner steel anchor bollards
  const bollardMat = createHazardStripeMaterial(THREE, "#D9A428", "#20242A");
  const bx = wTiles * 0.5 - 0.18;
  const bz = depth * 0.5 - 0.18;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.24, 6), bollardMat);
      b.position.set(sx * bx, baseH + 0.14, sz * bz);
      plate.add(b);
    }
  }

  // Optional south-edge hazard ramp strip
  if (dockStrip) {
    const stripW = Math.min(wTiles - 0.8, dockStrip.width ?? wTiles * 0.52);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(stripW, 0.03, 0.34), bollardMat);
    strip.position.set(dockStrip.offsetX ?? 0, baseH + 0.055, depth * 0.5 - 0.28);
    plate.add(strip);
  }

  return plate;
}

/** Steel construction scaffold framing the building during `build` stages. */
export function createScaffoldGroup(THREE, materials, wTiles, hTiles, heightTiles = 2.0, seed = 202) {
  const scaffold = new THREE.Group();
  const depth = hTiles * Z_DEPTH_SCALE;
  const steel = materials.createMetalMaterial("#9BA3AE", { seed, roughness: 0.48, metalness: 0.65 });
  const hazard = createHazardStripeMaterial(THREE, "#E0AC28", "#23262C");

  const insetX = wTiles * 0.5 - 0.22;
  const insetZ = depth * 0.5 - 0.22;

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.11, heightTiles, 0.11), steel);
      pole.position.set(sx * insetX, 0.1 + heightTiles * 0.5, sz * insetZ);
      scaffold.add(pole);
    }
  }

  for (const lvl of [0.42, 0.92]) {
    const y = 0.1 + heightTiles * lvl;
    const mat = lvl > 0.8 ? hazard : steel;
    for (const sz of [-1, 1]) {
      const railX = new THREE.Mesh(new THREE.BoxGeometry(insetX * 2, 0.07, 0.07), mat);
      railX.position.set(0, y, sz * insetZ);
      scaffold.add(railX);
    }
    for (const sx of [-1, 1]) {
      const railZ = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, insetZ * 2), mat);
      railZ.position.set(sx * insetX, y, 0);
      scaffold.add(railZ);
    }
  }

  return scaffold;
}

/** Dark blast scorch plates toggled on during `damaged` and `critical` states. */
export function createDamageScorchGroup(THREE, points = []) {
  const lightScorch = new THREE.Group();
  const heavyScorch = new THREE.Group();
  const scorchMat = new THREE.MeshStandardMaterial({
    color: "#141416",
    roughness: 0.98,
    metalness: 0.02
  });
  const charEdgeMat = new THREE.MeshStandardMaterial({
    color: "#292320",
    roughness: 0.95,
    metalness: 0.05
  });

  points.forEach(([x, y, z, r, isHeavy = false], idx) => {
    const target = isHeavy ? heavyScorch : lightScorch;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.15, 0.06, 9), idx % 2 === 0 ? scorchMat : charEdgeMat);
    disc.position.set(x, y, z);
    target.add(disc);
    const crater = new THREE.Mesh(new THREE.BoxGeometry(r * 0.65, 0.08, r * 0.55), scorchMat);
    crater.position.set(x + r * 0.15, y + 0.03, z - r * 0.1);
    crater.rotation.y = idx * 0.7;
    target.add(crater);
  });

  return { lightScorch, heavyScorch };
}

/** Low destroyed rubble sitting cleanly inside the ground plate (DS14 §5). */
export function createRubbleGroup(THREE, materials, wTiles, hTiles, seed = 303) {
  const rubble = new THREE.Group();
  const rng = mulberry32(seed);
  const depth = hTiles * Z_DEPTH_SCALE;
  const concA = materials.createArmorMaterial("#4A4946", { seed: seed + 1, seamCount: 2, rivetDensity: 0.1 });
  const concB = materials.createArmorMaterial("#353431", { seed: seed + 2, seamCount: 1, rivetDensity: 0.0 });
  const rebar = materials.createMetalMaterial("#282A2E", { seed: seed + 3, roughness: 0.8, metalness: 0.5 });

  // Central scorch stain
  const stain = new THREE.Mesh(
    new THREE.CylinderGeometry(Math.min(wTiles, depth) * 0.4, Math.min(wTiles, depth) * 0.46, 0.04, 12),
    new THREE.MeshStandardMaterial({ color: "#191817", roughness: 1.0, metalness: 0 })
  );
  stain.position.set(0, 0.13, 0);
  rubble.add(stain);

  const count = Math.min(24, Math.max(8, Math.round(wTiles * hTiles * 1.1)));
  for (let i = 0; i < count; i++) {
    const bw = 0.28 + rng() * 0.65;
    const bh = 0.12 + rng() * 0.34;
    const bd = 0.28 + rng() * 0.65;
    const chunk = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), i % 2 === 0 ? concA : concB);
    chunk.position.set(
      (rng() - 0.5) * (wTiles - 0.9),
      0.12 + bh * 0.35,
      (rng() - 0.5) * (depth - 0.9)
    );
    chunk.rotation.set((rng() - 0.5) * 0.45, rng() * Math.PI, (rng() - 0.5) * 0.45);
    rubble.add(chunk);
  }

  // Twisted steel girders sticking modestly out of the pile
  for (let g = 0; g < Math.min(6, Math.max(3, Math.round(wTiles))); g++) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.75 + rng() * 0.7), rebar);
    beam.position.set(
      (rng() - 0.5) * (wTiles - 1.1),
      0.24 + rng() * 0.18,
      (rng() - 0.5) * (depth - 1.1)
    );
    beam.rotation.set(0.35 + rng() * 0.4, rng() * Math.PI, (rng() - 0.5) * 0.5);
    rubble.add(beam);
  }

  rubble.visible = false;
  return rubble;
}

/**
 * Standard DS14 state transitions shared across building models.
 * Handles `build` (8f), `idle` (4f), `active` (6f), `unpowered` (1f),
 * `damaged` (1f), `critical` (1f), and `destroyed` (1f).
 */
export function applyStandardBuildingState({
  body,
  scaffold,
  rubble,
  lightScorch,
  heavyScorch,
  emissiveMats = [],
  baseEmissiveIntensities = [],
  animateMotion = null
}, anim, frameIdx, totalFrames) {
  if (body) {
    body.visible = true;
    body.scale.set(1, 1, 1);
    body.position.y = 0;
  }
  if (scaffold) {
    scaffold.visible = false;
    scaffold.scale.set(1, 1, 1);
  }
  if (rubble) rubble.visible = false;
  if (lightScorch) lightScorch.visible = false;
  if (heavyScorch) heavyScorch.visible = false;

  const setLights = (mult) => {
    for (let i = 0; i < emissiveMats.length; i++) {
      const base = baseEmissiveIntensities[i] ?? 1.0;
      emissiveMats[i].emissiveIntensity = base * mult;
    }
  };

  if (anim === "build") {
    const t = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 1;
    if (t <= 0.15) {
      // Plate and scaffold appear
      if (body) body.visible = false;
      if (scaffold) {
        scaffold.visible = true;
        scaffold.scale.y = 0.5 + (t / 0.15) * 0.5;
      }
      setLights(0.0);
    } else if (t < 0.86) {
      // Building rises cleanly out of the ground plate
      const rise = (t - 0.15) / 0.71;
      if (body) {
        body.visible = true;
        body.scale.y = Math.max(0.08, rise);
      }
      if (scaffold) {
        scaffold.visible = true;
        scaffold.scale.y = 1.0;
      }
      setLights(0.25 * rise);
    } else {
      // Finishing: scaffold clears, lights ignite
      if (scaffold) scaffold.visible = false;
      setLights(1.0);
      if (animateMotion) animateMotion("idle", 0, 1);
    }
  } else if (anim === "unpowered") {
    setLights(0.08);
    if (animateMotion) animateMotion("unpowered", 0, 1);
  } else if (anim === "damaged") {
    if (lightScorch) lightScorch.visible = true;
    setLights(0.75);
    if (animateMotion) animateMotion("idle", 0, 1);
  } else if (anim === "critical") {
    if (lightScorch) lightScorch.visible = true;
    if (heavyScorch) heavyScorch.visible = true;
    setLights(0.18);
    if (animateMotion) animateMotion("critical", 0, 1);
  } else if (anim === "destroyed") {
    if (body) body.visible = false;
    if (rubble) rubble.visible = true;
    setLights(0.0);
  } else if (anim === "active") {
    setLights(1.2);
    if (animateMotion) animateMotion("active", frameIdx, totalFrames);
  } else {
    // idle
    setLights(1.0);
    if (animateMotion) animateMotion("idle", frameIdx, totalFrames);
  }
}
