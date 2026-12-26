/**
 * Shared procedural material library for headless Three.js HD unit rendering.
 * Ported from local/sprite-work-2026-12-22 and extended with the Voltaic
 * palette (Faction C) plus `markTeam` helper for team-colour mask passes.
 */

export const PALETTES = {
  gdi: {
    armorHighlight: "#F0CE7A",
    armorPrimary: "#D4A84B",
    armorMid: "#B68934",
    armorShadow: "#6E501C",
    metal: "#565D66",
    darkSteel: "#2B3036",
    accent: "#3BA4E8",
    contour: "#141418"
  },
  nod: {
    armorHighlight: "#5A5E68",
    armorPrimary: "#34363C",
    armorMid: "#24262B",
    armorShadow: "#141518",
    metal: "#9EA4AE",
    darkSteel: "#1C1E22",
    crimsonPrimary: "#C92424",
    crimsonHighlight: "#F04848",
    crimsonShadow: "#781212",
    accent: "#FF3322",
    contour: "#141418"
  },
  shared: {
    armorHighlight: "#E0C98D",
    armorPrimary: "#C7A652",
    armorMid: "#8D7538",
    armorShadow: "#4D4020",
    metal: "#5E656E",
    darkSteel: "#292D33",
    accent: "#3BA4E8",
    tiberiumGreen: "#39FF14",
    contour: "#141418"
  },
  voltaic: {
    armorHighlight: "#EDE8D8",
    armorPrimary: "#DBD4BF",
    armorMid: "#B8B09B",
    armorShadow: "#6E6A5E",
    metal: "#6B7280",
    darkSteel: "#3D444C",
    copper: "#C87643",
    copperHighlight: "#E39B68",
    porcelain: "#E8ECEF",
    accent: "#38BDF8",
    crystal: "#39FF14",
    contour: "#141418"
  }
};

/** Mark a mesh or entire group hierarchy as team-coloured for the team mask pass. */
export function markTeam(obj) {
  if (!obj) return obj;
  obj.userData = obj.userData || {};
  obj.userData.team = true;
  if (typeof obj.traverse === "function") {
    obj.traverse((child) => {
      if (child.isMesh) {
        child.userData = child.userData || {};
        child.userData.team = true;
      }
    });
  }
  return obj;
}

function seededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
}

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function createPlateTextures(THREE, hexColor, { seed = 101, seamCount = 4, rivetDensity = 1, wear = 1 } = {}) {
  const size = 256;
  const rng = seededRandom(seed);
  const base = hexToRgb(hexColor);

  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext("2d");

  actx.fillStyle = `rgb(${base.r},${base.g},${base.b})`;
  actx.fillRect(0, 0, size, size);

  bctx.fillStyle = "rgb(128,128,128)";
  bctx.fillRect(0, 0, size, size);

  // Subtle brushed grit / weathering blotches
  for (let i = 0; i < 900 * wear; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 2 + rng() * 10;
    const h = 2 + rng() * 10;
    const delta = (rng() - 0.5) * 26 * wear;
    actx.fillStyle = `rgba(${clampByte(base.r + delta)},${clampByte(base.g + delta)},${clampByte(base.b + delta)},0.22)`;
    actx.fillRect(x, y, w, h);

    const bVal = clampByte(128 + delta * 0.7);
    bctx.fillStyle = `rgba(${bVal},${bVal},${bVal},0.18)`;
    bctx.fillRect(x, y, w, h);
  }

  // Armor panel seams
  const step = size / Math.max(2, seamCount);
  for (let i = 1; i < seamCount; i++) {
    const p = Math.round(i * step);
    actx.fillStyle = "rgba(18, 20, 24, 0.34)";
    actx.fillRect(0, p, size, 2);
    actx.fillRect(p, 0, 2, size);

    actx.fillStyle = "rgba(255, 255, 255, 0.14)";
    actx.fillRect(0, p + 2, size, 1);
    actx.fillRect(p + 2, 0, 1, size);

    bctx.fillStyle = "rgb(72, 72, 72)";
    bctx.fillRect(0, p, size, 2);
    bctx.fillRect(p, 0, 2, size);
  }

  // Rivets near panel corners
  if (rivetDensity > 0) {
    const rivetsPerCell = Math.round(4 * rivetDensity);
    for (let gx = 0; gx < seamCount; gx++) {
      for (let gy = 0; gy < seamCount; gy++) {
        const x0 = gx * step;
        const y0 = gy * step;
        const pts = [
          [x0 + 8, y0 + 8],
          [x0 + step - 10, y0 + 8],
          [x0 + 8, y0 + step - 10],
          [x0 + step - 10, y0 + step - 10]
        ].slice(0, rivetsPerCell);
        for (const [rx, ry] of pts) {
          actx.fillStyle = "rgba(255,255,255,0.22)";
          actx.fillRect(rx, ry, 2, 2);
          actx.fillStyle = "rgba(16,18,22,0.45)";
          actx.fillRect(rx + 1, ry + 1, 2, 2);
          bctx.fillStyle = "rgb(205,205,205)";
          bctx.fillRect(rx, ry, 2, 2);
        }
      }
    }
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
}

export function createMaterials(THREE) {
  return {
    PALETTES,
    markTeam,

    createArmorMaterial(hexColor, options = {}) {
      const {
        roughness = 0.56,
        metalness = 0.28,
        bumpScale = 0.04,
        seed = 101,
        seamCount = 4,
        rivetDensity = 1,
        wear = 1
      } = options;
      const { map, bumpMap } = createPlateTextures(THREE, hexColor, {
        seed,
        seamCount,
        rivetDensity,
        wear
      });
      return new THREE.MeshStandardMaterial({
        map,
        bumpMap,
        bumpScale,
        roughness,
        metalness
      });
    },

    createMetalMaterial(hexColor = "#565D66", options = {}) {
      const { roughness = 0.42, metalness = 0.62, seed = 202 } = options;
      const { map, bumpMap } = createPlateTextures(THREE, hexColor, {
        seed,
        seamCount: 2,
        rivetDensity: 0,
        wear: 0.7
      });
      return new THREE.MeshStandardMaterial({
        map,
        bumpMap,
        bumpScale: 0.025,
        roughness,
        metalness
      });
    },

    createTreadMaterial(phaseOffset = 0, hexColor = "#2B3036") {
      const size = 128;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");

      const bump = document.createElement("canvas");
      bump.width = size;
      bump.height = size;
      const bctx = bump.getContext("2d");

      ctx.fillStyle = hexColor;
      ctx.fillRect(0, 0, size, size);
      bctx.fillStyle = "rgb(90,90,90)";
      bctx.fillRect(0, 0, size, size);

      const linkPitch = 16;
      const shift = Math.round((phaseOffset % 1) * linkPitch);
      for (let y = -linkPitch; y < size + linkPitch; y += linkPitch) {
        const yy = y + shift;
        ctx.fillStyle = "#171A1F";
        ctx.fillRect(0, yy, size, 5);
        ctx.fillStyle = "#3E454F";
        ctx.fillRect(6, yy + 6, size - 12, 7);
        ctx.fillStyle = "#4E5662";
        ctx.fillRect(10, yy + 7, 14, 4);
        ctx.fillRect(size - 24, yy + 7, 14, 4);

        bctx.fillStyle = "rgb(35,35,35)";
        bctx.fillRect(0, yy, size, 5);
        bctx.fillStyle = "rgb(200,200,200)";
        bctx.fillRect(6, yy + 6, size - 12, 7);
      }

      const map = new THREE.CanvasTexture(canvas);
      if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = THREE.RepeatWrapping;
      map.wrapT = THREE.RepeatWrapping;

      const bumpMap = new THREE.CanvasTexture(bump);
      bumpMap.wrapS = THREE.RepeatWrapping;
      bumpMap.wrapT = THREE.RepeatWrapping;

      return new THREE.MeshStandardMaterial({
        map,
        bumpMap,
        bumpScale: 0.08,
        roughness: 0.85,
        metalness: 0.18
      });
    },

    createGlassMaterial(hexColor = "#3BA4E8") {
      return new THREE.MeshStandardMaterial({
        color: hexColor,
        emissive: hexColor,
        emissiveIntensity: 0.22,
        roughness: 0.18,
        metalness: 0.45
      });
    },

    createEmissiveMaterial(hexColor = "#FFAA22", intensity = 1.6) {
      return new THREE.MeshStandardMaterial({
        color: hexColor,
        emissive: hexColor,
        emissiveIntensity: intensity,
        roughness: 0.3,
        metalness: 0.0
      });
    }
  };
}
