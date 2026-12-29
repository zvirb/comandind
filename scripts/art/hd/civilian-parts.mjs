/**
 * Shared Three.js HD PBR civilian building parts, kits and state switcher (CV01).
 *
 * Pure ESM: safe to import in Node/Jest for catalog, frame and state logic,
 * and served directly at `/hd/civilian-parts.mjs` in Three.js render harnesses.
 *
 * Coordinate convention matches DS14 / `building-parts.mjs`:
 *   - 1 world X unit = 1 tile (48 px)
 *   - Z depth scaled by `Math.SQRT2` so ground plates project to exact tile footprints
 *   - Vertical +Y lifts by `0.707 * height * 48` px under the 45-degree orthographic camera
 *
 * Rules (CV01 / docs/gameplay/civilian-buildings.md):
 *   - No team colour anywhere on civilian buildings (`team: false`).
 *   - Only the town hall flies a national/faction flag (`isTownHall: true`).
 *   - No red cross or red crescent: medicine uses a pale blue flag & lamp (`#7CC4E8`).
 *   - Four states from one model: `lit`, `dark`, `damaged`, `ruined`.
 */

export const Z_DEPTH_SCALE = Math.SQRT2;
export const CIVILIAN_TILE_PX = 48;
export const CIVILIAN_FRAME_MARGIN = 8;

/** Pale blue used for clinic/medical flags and lamps (never red cross/crescent). */
export const MEDICINE_FLAG_COLOR = "#7CC4E8";
export const MEDICINE_LAMP_COLOR = "#A6E1FA";

export const CIVILIAN_STATES = Object.freeze(["lit", "dark", "damaged", "ruined"]);

export const CIVILIAN_ANIMS = Object.freeze({
    lit: Object.freeze({ frames: 4, fps: 4, loop: true }),
    dark: Object.freeze({ frames: 1, fps: 1, loop: true }),
    damaged: Object.freeze({ frames: 1, fps: 1, loop: true }),
    ruined: Object.freeze({ frames: 1, fps: 1, loop: true })
});

/** Four architectural kits swapping walls, roofs, fronts, awnings, vents and signs. */
export const CIVILIAN_KITS = Object.freeze({
    "coastal-stone": Object.freeze({
        id: "coastal-stone",
        label: "Coastal Stone",
        era: "1950s",
        wallKind: "stone",
        wallColors: Object.freeze(["#D8C8AE", "#CAB89A", "#DFD3BD"]),
        secondaryWallKind: "plaster",
        secondaryWallColor: "#E0D1B5",
        trimColor: "#A99478",
        plinthColor: "#8E7E67",
        groundKind: "cobble",
        groundColor: "#B8A586",
        curbColor: "#756752",
        roofStyle: "flat",
        roofColor: "#A7947A",
        parapetColor: "#C8B69A",
        beamEndColor: "#5C432D",
        snowCapColor: "#E4EAF0",
        supportsSnow: false,
        shutterStyle: "louvered",
        shutterColors: Object.freeze(["#4A7B80", "#8F6B3A", "#567058"]),
        doorColor: "#5C402B",
        windowFrameColor: "#4E4135",
        awningStyle: "striped",
        awningColors: Object.freeze(["#8C5242", "#DFD2B8"]),
        ventStyle: "terracotta",
        ventColor: "#B06D4A",
        signStyle: "painted-timber",
        signBg: "#3E3228",
        signFg: "#F0E2C4",
        chimneyColor: "#B79F81",
        waterTankStyle: "timber",
        lampColor: "#FFCA7A"
    }),
    "european-brick": Object.freeze({
        id: "european-brick",
        label: "European Brick",
        era: "1950s",
        wallKind: "brick",
        wallColors: Object.freeze(["#8D5443", "#7F4D3E", "#99604E"]),
        secondaryWallKind: "timber",
        secondaryWallColor: "#6B5038",
        trimColor: "#C9BDA9",
        plinthColor: "#64615E",
        groundKind: "cobble",
        groundColor: "#7D7A74",
        curbColor: "#4E4C48",
        roofStyle: "tiled",
        roofColor: "#7C4537",
        parapetColor: "#6E5A4F",
        beamEndColor: "#4A3625",
        snowCapColor: "#E8EEF3",
        supportsSnow: true,
        shutterStyle: "panelled",
        shutterColors: Object.freeze(["#3B5241", "#4A433D", "#3B4A59"]),
        doorColor: "#3F2B1E",
        windowFrameColor: "#CFC6B6",
        awningStyle: "canvas",
        awningColors: Object.freeze(["#365242", "#CFC5AE"]),
        ventStyle: "brick-stack",
        ventColor: "#704236",
        signStyle: "enamel",
        signBg: "#263746",
        signFg: "#ECE8DF",
        chimneyColor: "#794537",
        waterTankStyle: "iron",
        lampColor: "#FFD187"
    }),
    "plain-concrete": Object.freeze({
        id: "plain-concrete",
        label: "Plain Concrete",
        era: "1950s",
        wallKind: "concrete",
        wallColors: Object.freeze(["#9B9A93", "#8E8F8A", "#A8A498"]),
        secondaryWallKind: "plaster",
        secondaryWallColor: "#A9A59B",
        trimColor: "#6F706D",
        plinthColor: "#5E5F5C",
        groundKind: "paved",
        groundColor: "#767774",
        curbColor: "#494A48",
        roofStyle: "flat",
        roofColor: "#4E4E4B",
        parapetColor: "#80807B",
        beamEndColor: "#4A4B49",
        snowCapColor: "#E2E8EE",
        supportsSnow: true,
        shutterStyle: "steel-louvre",
        shutterColors: Object.freeze(["#555C60", "#615A52", "#4E5753"]),
        doorColor: "#484D51",
        windowFrameColor: "#393D40",
        awningStyle: "corrugated",
        awningColors: Object.freeze(["#636A6E", "#4A5054"]),
        ventStyle: "sheet-metal",
        ventColor: "#6C7276",
        signStyle: "fascia",
        signBg: "#333638",
        signFg: "#DFE0DA",
        chimneyColor: "#6B6A66",
        waterTankStyle: "iron",
        lampColor: "#FFD894"
    }),
    "white-composite": Object.freeze({
        id: "white-composite",
        label: "White Composite",
        era: "2050",
        wallKind: "composite",
        wallColors: Object.freeze(["#DDE2E6", "#CED5DB", "#E4E8EB"]),
        secondaryWallKind: "concrete",
        secondaryWallColor: "#BAC3CA",
        trimColor: "#7C8894",
        plinthColor: "#5E6872",
        groundKind: "paved",
        groundColor: "#8A929A",
        curbColor: "#4F5760",
        roofStyle: "composite",
        roofColor: "#A9B4BE",
        parapetColor: "#CBD3DA",
        beamEndColor: "#606B75",
        snowCapColor: "#F0F4F8",
        supportsSnow: true,
        shutterStyle: "recessed-blind",
        shutterColors: Object.freeze(["#5C6874", "#707C88", "#50606D"]),
        doorColor: "#46525E",
        windowFrameColor: "#39444F",
        awningStyle: "modern-canopy",
        awningColors: Object.freeze(["#566370", "#CFD6DC"]),
        ventStyle: "low-profile",
        ventColor: "#8E99A4",
        signStyle: "modern-fascia",
        signBg: "#2B3640",
        signFg: "#EDF2F6",
        chimneyColor: "#8B96A0",
        waterTankStyle: "composite",
        lampColor: "#DCEEFB"
    })
});

export const CIVILIAN_KIT_IDS = Object.freeze(Object.keys(CIVILIAN_KITS));

/** Four roles demonstrated on the same three-storey block (CV01 gate). */
export const BLOCK_ROLES = Object.freeze({
    bank: Object.freeze({
        id: "bank",
        label: "Bank",
        signText: "MERIDIAN BANK",
        groundFrontage: "portico",
        awning: false,
        canopy: false,
        roofFeature: "pediment",
        hasMedicineMarker: false,
        windowGlowColor: "#FFCE82"
    }),
    clinic: Object.freeze({
        id: "clinic",
        label: "Clinic",
        signText: "TOWN CLINIC",
        groundFrontage: "clinical",
        awning: false,
        canopy: true,
        roofFeature: "vent-unit",
        hasMedicineMarker: true,
        medicineFlagColor: MEDICINE_FLAG_COLOR,
        windowGlowColor: "#E8F6FF"
    }),
    newspaper: Object.freeze({
        id: "newspaper",
        label: "Newspaper",
        signText: "DAILY CHRONICLE",
        groundFrontage: "press-shop",
        awning: false,
        canopy: true,
        roofFeature: "skylight-mast",
        hasMedicineMarker: false,
        windowGlowColor: "#FFD280"
    }),
    hotel: Object.freeze({
        id: "hotel",
        label: "Hotel",
        signText: "PARK HOTEL",
        groundFrontage: "lobby",
        awning: true,
        canopy: false,
        roofFeature: "water-tank",
        hasMedicineMarker: false,
        windowGlowColor: "#FFC570"
    })
});

export const BLOCK_ROLE_IDS = Object.freeze(Object.keys(BLOCK_ROLES));

/** Pure DS14 frame/anchor calculation identical to `src/theme/art.js#buildingFrame`. */
export function computeCivilianBuildingFrame(
    width,
    height,
    headroomTiles = Math.max(width, height) * 0.5 + 0.5
) {
    const w = width * CIVILIAN_TILE_PX + 2 * CIVILIAN_FRAME_MARGIN;
    const h = Math.round((height + headroomTiles) * CIVILIAN_TILE_PX) + 2 * CIVILIAN_FRAME_MARGIN;
    const centreY = h - CIVILIAN_FRAME_MARGIN - (height * CIVILIAN_TILE_PX) / 2;
    return { size: [w, h], anchor: [0.5, Number((centreY / h).toFixed(4))] };
}

/** Build a DS14-compliant civilian `sprite.json` descriptor (`team: false`, `nightMask: true`). */
export function spriteJsonForCivilianBuilding({ width, height, headroomTiles, facings = 1 }) {
    const frame = computeCivilianBuildingFrame(width, height, headroomTiles);
    return {
        size: frame.size,
        anchor: frame.anchor,
        facings,
        team: false,
        nightMask: true,
        animations: Object.fromEntries(
            Object.entries(CIVILIAN_ANIMS).map(([name, cfg]) => [name, { ...cfg }])
        )
    };
}

/** Tag meshes for the GV09 night window/lamp glow mask pass (never team-coloured). */
export function markNightGlow(obj, color = "#FFCA7A") {
    if (!obj) return obj;
    const apply = (node) => {
        node.userData = node.userData || {};
        node.userData.nightGlow = true;
        node.userData.nightGlowColor = color;
    };
    if (obj.isMesh) apply(obj);
    if (typeof obj.traverse === "function") {
        obj.traverse((child) => {
            if (child.isMesh) apply(child);
        });
    }
    return obj;
}

/**
 * Pure state switcher shared by civilian buildings and Jest tests.
 * Supports `lit` (4 animated smoke/glow frames), `dark`, `damaged`, and `ruined`.
 */
export function applyCivilianBuildingState(parts, state = "lit", frameIdx = 0, totalFrames = 1) {
    const mode = CIVILIAN_STATES.includes(state) ? state : "lit";
    const {
        body,
        rubble,
        scorch,
        lightScorch,
        heavyScorch,
        cracks,
        smokePuffs = [],
        shuttersOpen = [],
        shuttersClosed = [],
        shuttersBroken = [],
        washingIntact,
        washingSlack,
        nightGlowMeshes = [],
        lampsOn = [],
        lampsOff = [],
        emissiveMats = [],
        baseEmissiveIntensities = [],
        flagPivot = null
    } = parts || {};

    const setVisible = (item, vis) => {
        if (!item) return;
        if (Array.isArray(item)) {
            for (const el of item) {
                if (el) el.visible = vis;
            }
        } else {
            item.visible = vis;
        }
    };

    const setEmissive = (mult) => {
        for (let i = 0; i < emissiveMats.length; i++) {
            const mat = emissiveMats[i];
            if (!mat) continue;
            const base = baseEmissiveIntensities[i] ?? 1.0;
            mat.emissiveIntensity = base * mult;
        }
    };

    const isLit = mode === "lit";
    const isDark = mode === "dark";
    const isDamaged = mode === "damaged";
    const isRuined = mode === "ruined";

    setVisible(body, !isRuined);
    setVisible(rubble, isRuined);

    setVisible(scorch, isDamaged || isRuined);
    setVisible(lightScorch, isDamaged || isRuined);
    setVisible(heavyScorch, isRuined);
    setVisible(cracks, isDamaged);

    setVisible(shuttersOpen, isLit);
    setVisible(shuttersClosed, isDark);
    setVisible(shuttersBroken, isDamaged);

    setVisible(washingIntact, isLit || isDark);
    setVisible(washingSlack, isDamaged);

    setVisible(nightGlowMeshes, isLit);
    setVisible(lampsOn, isLit);
    setVisible(lampsOff, !isLit && !isRuined);

    if (isLit) {
        const phase = totalFrames > 1 ? (frameIdx / totalFrames) * Math.PI * 2 : 0;
        const flicker = 0.94 + Math.sin(phase) * 0.08;
        setEmissive(flicker);

        for (let i = 0; i < smokePuffs.length; i++) {
            const puff = smokePuffs[i];
            if (!puff) continue;
            puff.visible = true;
            if (puff.position && puff.userData && puff.userData.basePos) {
                const cycle = ((frameIdx / Math.max(1, totalFrames)) + i / Math.max(1, smokePuffs.length)) % 1;
                const bp = puff.userData.basePos;
                puff.position.set(
                    bp.x + cycle * 0.28 + Math.sin(cycle * Math.PI * 2) * 0.04,
                    bp.y + cycle * 0.62,
                    bp.z - cycle * 0.14
                );
                if (puff.scale && typeof puff.scale.setScalar === "function") {
                    puff.scale.setScalar(0.65 + cycle * 0.85);
                }
            }
        }

        if (flagPivot && flagPivot.rotation) {
            flagPivot.rotation.y = Math.sin(phase) * 0.18;
        }
    } else {
        setEmissive(0);
        setVisible(smokePuffs, false);
        if (flagPivot && flagPivot.rotation) {
            flagPivot.rotation.y = isDamaged ? 0.22 : 0;
        }
    }
}

/* -------------------------------------------------------------------------- */
/* Three.js procedural textures & geometry helpers (browser harness only)     */
/* -------------------------------------------------------------------------- */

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

function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    const num = parseInt(clean, 16);
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function clampByte(v) {
    return Math.max(0, Math.min(255, Math.round(v)));
}

function makeCanvasPair(size = 256) {
    const albedo = document.createElement("canvas");
    albedo.width = size;
    albedo.height = size;
    const bump = document.createElement("canvas");
    bump.width = size;
    bump.height = size;
    return {
        albedo,
        actx: albedo.getContext("2d"),
        bump,
        bctx: bump.getContext("2d"),
        size
    };
}

function finalizeMaterial(THREE, albedo, bump, { roughness = 0.88, metalness = 0.04, bumpScale = 0.04, repeatX = 1, repeatY = 1 } = {}) {
    const map = new THREE.CanvasTexture(albedo);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(repeatX, repeatY);

    const bumpMap = new THREE.CanvasTexture(bump);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(repeatX, repeatY);

    return new THREE.MeshStandardMaterial({
        map,
        bumpMap,
        bumpScale,
        roughness,
        metalness
    });
}

/**
 * Procedural worn civilian wall material: plaster, stone, brick, timber,
 * concrete or composite (2050).
 */
export function createWallMaterial(THREE, kind = "plaster", baseHex = "#CAB89A", { seed = 11, repeatX = 1, repeatY = 1 } = {}) {
    const { albedo, actx, bump, bctx, size } = makeCanvasPair(256);
    const rng = mulberry32(seed);
    const base = hexToRgb(baseHex);

    actx.fillStyle = baseHex;
    actx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, size, size);

    if (kind === "brick") {
        const rows = 16;
        const cols = 8;
        const bh = size / rows;
        const bw = size / cols;
        // Mortar bed
        actx.fillStyle = `rgb(${clampByte(base.r + 38)},${clampByte(base.g + 35)},${clampByte(base.b + 28)})`;
        actx.fillRect(0, 0, size, size);
        bctx.fillStyle = "rgb(78,78,78)";
        bctx.fillRect(0, 0, size, size);
        for (let r = 0; r < rows; r++) {
            const offset = r % 2 === 0 ? 0 : bw * 0.5;
            for (let c = -1; c <= cols; c++) {
                const shift = (rng() - 0.5) * 30;
                actx.fillStyle = `rgb(${clampByte(base.r + shift)},${clampByte(base.g + shift * 0.8)},${clampByte(base.b + shift * 0.7)})`;
                actx.fillRect(c * bw + offset + 1.5, r * bh + 1.5, bw - 3, bh - 3);
                const bv = clampByte(138 + (rng() - 0.5) * 34);
                bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
                bctx.fillRect(c * bw + offset + 1.5, r * bh + 1.5, bw - 3, bh - 3);
            }
        }
    } else if (kind === "stone") {
        const rows = 8;
        const bh = size / rows;
        actx.fillStyle = `rgb(${clampByte(base.r - 36)},${clampByte(base.g - 34)},${clampByte(base.b - 30)})`;
        actx.fillRect(0, 0, size, size);
        bctx.fillStyle = "rgb(70,70,70)";
        bctx.fillRect(0, 0, size, size);
        for (let r = 0; r < rows; r++) {
            let x = -(rng() * 18);
            while (x < size) {
                const bw = 34 + rng() * 34;
                const shift = (rng() - 0.5) * 26;
                actx.fillStyle = `rgb(${clampByte(base.r + shift)},${clampByte(base.g + shift * 0.92)},${clampByte(base.b + shift * 0.82)})`;
                actx.fillRect(x + 2, r * bh + 2, bw - 4, bh - 4);
                const bv = clampByte(142 + (rng() - 0.5) * 40);
                bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
                bctx.fillRect(x + 2, r * bh + 2, bw - 4, bh - 4);
                x += bw;
            }
        }
    } else if (kind === "timber") {
        const planks = 12;
        const pw = size / planks;
        for (let p = 0; p < planks; p++) {
            const shift = (rng() - 0.5) * 22;
            actx.fillStyle = `rgb(${clampByte(base.r + shift)},${clampByte(base.g + shift * 0.82)},${clampByte(base.b + shift * 0.65)})`;
            actx.fillRect(p * pw, 0, pw - 1.5, size);
            actx.fillStyle = "rgba(28,18,10,0.48)";
            actx.fillRect((p + 1) * pw - 1.5, 0, 1.5, size);
            bctx.fillStyle = `rgb(${clampByte(136 + (rng() - 0.5) * 24)},${clampByte(136 + (rng() - 0.5) * 24)},${clampByte(136 + (rng() - 0.5) * 24)})`;
            bctx.fillRect(p * pw, 0, pw - 2, size);
            bctx.fillStyle = "rgb(60,60,60)";
            bctx.fillRect((p + 1) * pw - 2, 0, 2, size);
            for (let g = 0; g < 6; g++) {
                actx.fillStyle = rng() > 0.5 ? "rgba(38,24,12,0.14)" : "rgba(220,196,162,0.08)";
                actx.fillRect(p * pw + rng() * (pw - 3), 0, 1, size);
            }
        }
    } else if (kind === "concrete") {
        // Poured shuttering panels & tie holes
        const panels = 4;
        const step = size / panels;
        actx.strokeStyle = "rgba(32,34,34,0.28)";
        actx.lineWidth = 2;
        bctx.strokeStyle = "rgb(90,90,90)";
        bctx.lineWidth = 2;
        for (let r = 0; r < panels; r++) {
            for (let c = 0; c < panels; c++) {
                const shift = (rng() - 0.5) * 14;
                actx.fillStyle = `rgb(${clampByte(base.r + shift)},${clampByte(base.g + shift)},${clampByte(base.b + shift)})`;
                actx.fillRect(c * step, r * step, step, step);
                actx.strokeRect(c * step + 1, r * step + 1, step - 2, step - 2);
                bctx.strokeRect(c * step + 1, r * step + 1, step - 2, step - 2);
                // Formwork tie dots
                actx.fillStyle = "rgba(36,36,34,0.38)";
                actx.fillRect(c * step + 10, r * step + 10, 3, 3);
                actx.fillRect((c + 1) * step - 13, r * step + 10, 3, 3);
                actx.fillRect(c * step + 10, (r + 1) * step - 13, 3, 3);
                actx.fillRect((c + 1) * step - 13, (r + 1) * step - 13, 3, 3);
            }
        }
    } else if (kind === "composite") {
        // Clean 2050 insulated modular panel cladding
        const rows = 4;
        const cols = 4;
        const pw = size / cols;
        const ph = size / rows;
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const shift = (rng() - 0.5) * 8;
                actx.fillStyle = `rgb(${clampByte(base.r + shift)},${clampByte(base.g + shift)},${clampByte(base.b + shift)})`;
                actx.fillRect(c * pw + 1, r * ph + 1, pw - 2, ph - 2);
                actx.strokeStyle = "rgba(70,82,92,0.36)";
                actx.lineWidth = 2;
                actx.strokeRect(c * pw + 1, r * ph + 1, pw - 2, ph - 2);
                bctx.strokeStyle = "rgb(82,82,82)";
                bctx.strokeRect(c * pw + 1, r * ph + 1, pw - 2, ph - 2);
            }
        }
    }

    // Subtle rain streaking and plaster wear across all kits (lighter on 2050 composite)
    const wearCount = kind === "composite" ? 240 : 680;
    for (let i = 0; i < wearCount; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const w = 1 + rng() * 3;
        const h = kind === "brick" || kind === "stone" ? 2 + rng() * 4 : 3 + rng() * 14;
        actx.fillStyle = rng() > 0.45 ? "rgba(30,26,22,0.09)" : "rgba(240,235,222,0.07)";
        actx.fillRect(x, y, w, h);
    }
    // Lower damp/dust gradient near footing
    const grad = actx.createLinearGradient(0, size * 0.65, 0, size);
    grad.addColorStop(0, "rgba(48,40,32,0)");
    grad.addColorStop(1, kind === "composite" ? "rgba(58,64,70,0.16)" : "rgba(48,40,32,0.28)");
    actx.fillStyle = grad;
    actx.fillRect(0, size * 0.65, size, size * 0.35);

    return finalizeMaterial(THREE, albedo, bump, {
        roughness: kind === "composite" ? 0.56 : 0.90,
        metalness: kind === "composite" ? 0.14 : 0.03,
        bumpScale: kind === "brick" || kind === "stone" ? 0.07 : 0.035,
        repeatX,
        repeatY
    });
}

export function createRoofTileMaterial(THREE, baseHex = "#7C4537", seed = 77) {
    const { albedo, actx, bump, bctx, size } = makeCanvasPair(256);
    const rng = mulberry32(seed);
    const base = hexToRgb(baseHex);
    const rows = 12;
    const cols = 10;
    const rh = size / rows;
    const cw = size / cols;

    actx.fillStyle = baseHex;
    actx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(110,110,110)";
    bctx.fillRect(0, 0, size, size);

    for (let r = 0; r < rows; r++) {
        const off = r % 2 === 0 ? 0 : cw * 0.5;
        for (let c = -1; c <= cols; c++) {
            const shift = (rng() - 0.5) * 26;
            actx.fillStyle = `rgb(${clampByte(base.r + shift)},${clampByte(base.g + shift * 0.85)},${clampByte(base.b + shift * 0.75)})`;
            actx.fillRect(c * cw + off + 1, r * rh + 1, cw - 2, rh - 2);
            actx.fillStyle = "rgba(18,12,10,0.34)";
            actx.fillRect(c * cw + off, (r + 1) * rh - 2, cw, 2);
            bctx.fillStyle = "rgb(165,165,165)";
            bctx.fillRect(c * cw + off + 1, r * rh + 1, cw - 2, rh - 3);
            bctx.fillStyle = "rgb(55,55,55)";
            bctx.fillRect(c * cw + off, (r + 1) * rh - 2, cw, 2);
        }
    }
    return finalizeMaterial(THREE, albedo, bump, { roughness: 0.84, metalness: 0.04, bumpScale: 0.08 });
}

function createAwningMaterial(THREE, style, colors, seed = 55) {
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const [a, b] = colors;

    if (style === "striped") {
        const stripes = 8;
        const sw = size / stripes;
        for (let i = 0; i < stripes; i++) {
            ctx.fillStyle = i % 2 === 0 ? a : b;
            ctx.fillRect(i * sw, 0, sw, size);
        }
    } else if (style === "corrugated") {
        ctx.fillStyle = a;
        ctx.fillRect(0, 0, size, size);
        for (let x = 0; x < size; x += 8) {
            ctx.fillStyle = "rgba(255,255,255,0.14)";
            ctx.fillRect(x, 0, 3, size);
            ctx.fillStyle = "rgba(0,0,0,0.22)";
            ctx.fillRect(x + 4, 0, 3, size);
        }
    } else if (style === "modern-canopy") {
        ctx.fillStyle = a;
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = b;
        ctx.fillRect(0, size - 18, size, 18);
    } else {
        ctx.fillStyle = a;
        ctx.fillRect(0, 0, size, size);
        const rng = mulberry32(seed);
        for (let i = 0; i < 160; i++) {
            ctx.fillStyle = rng() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.08)";
            ctx.fillRect(rng() * size, rng() * size, 3, 6);
        }
        ctx.fillStyle = b;
        ctx.fillRect(0, size - 14, size, 10);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: style === "corrugated" ? 0.62 : 0.90, metalness: style === "corrugated" ? 0.35 : 0.02 });
}

function createSignMaterial(THREE, text, bgHex, fgHex, accentHex = null) {
    const w = 256;
    const h = 64;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = accentHex || fgHex;
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    ctx.fillStyle = fgHex;
    ctx.font = "bold 24px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, w / 2, h / 2 + 1, w - 24);

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0.1 });
}

export function createGroundMaterial(THREE, kind, baseHex, seed = 21) {
    const { albedo, actx, bump, bctx, size } = makeCanvasPair(256);
    const rng = mulberry32(seed);
    const base = hexToRgb(baseHex);
    actx.fillStyle = baseHex;
    actx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(122,122,122)";
    bctx.fillRect(0, 0, size, size);

    if (kind === "cobble") {
        const rows = 10;
        const rh = size / rows;
        for (let r = 0; r < rows; r++) {
            let x = -(rng() * 14);
            while (x < size) {
                const bw = 20 + rng() * 14;
                const shift = (rng() - 0.5) * 26;
                actx.fillStyle = `rgb(${clampByte(base.r + shift)},${clampByte(base.g + shift * 0.94)},${clampByte(base.b + shift * 0.86)})`;
                actx.fillRect(x + 1.5, r * rh + 1.5, bw - 3, rh - 3);
                bctx.fillStyle = "rgb(148,148,148)";
                bctx.fillRect(x + 2, r * rh + 2, bw - 4, rh - 4);
                x += bw;
            }
        }
    } else {
        const step = size / 4;
        actx.strokeStyle = "rgba(30,32,34,0.28)";
        actx.lineWidth = 2;
        for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 4; c++) {
                const shift = (rng() - 0.5) * 14;
                actx.fillStyle = `rgb(${clampByte(base.r + shift)},${clampByte(base.g + shift)},${clampByte(base.b + shift)})`;
                actx.fillRect(c * step, r * step, step, step);
                actx.strokeRect(c * step + 1, r * step + 1, step - 2, step - 2);
            }
        }
    }
    for (let i = 0; i < 650; i++) {
        actx.fillStyle = rng() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(24,20,16,0.10)";
        actx.fillRect(rng() * size, rng() * size, 2, 2);
    }
    return finalizeMaterial(THREE, albedo, bump, { roughness: 0.93, metalness: 0.02, bumpScale: 0.03 });
}

/** Quiet civilian ground plate (no bollards, no hazard stripes, no team colour). */
export function createCivilianGroundPlate(THREE, materials, wTiles, hTiles, { kitId = "coastal-stone", seed = 101 } = {}) {
    const kit = CIVILIAN_KITS[kitId] || CIVILIAN_KITS["coastal-stone"];
    const plate = new THREE.Group();
    const depth = hTiles * Z_DEPTH_SCALE;

    const curbMat = new THREE.MeshStandardMaterial({ color: kit.curbColor, roughness: 0.92, metalness: 0.02 });
    const groundMat = createGroundMaterial(THREE, kit.groundKind, kit.groundColor, seed);
    groundMat.map.repeat.set(Math.max(1, wTiles), Math.max(1, hTiles));
    groundMat.bumpMap.repeat.set(Math.max(1, wTiles), Math.max(1, hTiles));

    const base = new THREE.Mesh(new THREE.BoxGeometry(wTiles, 0.07, depth), curbMat);
    base.position.set(0, 0.035, 0);
    base.receiveShadow = true;
    plate.add(base);

    const top = new THREE.Mesh(new THREE.BoxGeometry(wTiles - 0.08, 0.03, depth - 0.08), groundMat);
    top.position.set(0, 0.085, 0);
    top.receiveShadow = true;
    plate.add(top);

    return plate;
}

/** Add a flat parapet roof, pitched tiled roof, composite roof, or snow-covered variant. */
export function addRoof(THREE, parent, {
    width,
    depth,
    baseY,
    kit,
    snow = false,
    seed = 77
}) {
    const group = new THREE.Group();
    group.position.y = baseY;
    parent.add(group);

    const parapetMat = new THREE.MeshStandardMaterial({ color: kit.parapetColor, roughness: 0.88, metalness: 0.04 });
    const beamMat = new THREE.MeshStandardMaterial({ color: kit.beamEndColor, roughness: 0.92, metalness: 0.02 });
    const snowMat = new THREE.MeshStandardMaterial({ color: kit.snowCapColor, roughness: 0.78, metalness: 0.02 });

    if (kit.roofStyle === "tiled") {
        const tileMat = createRoofTileMaterial(THREE, kit.roofColor, seed);
        const pitchH = Math.min(0.62, depth * 0.34);
        const overhang = 0.09;
        const slopeLen = Math.hypot(depth * 0.5 + overhang, pitchH);
        const angle = Math.atan2(pitchH, depth * 0.5 + overhang);

        for (const side of [-1, 1]) {
            const slope = new THREE.Mesh(new THREE.BoxGeometry(width + overhang * 2, 0.08, slopeLen), snow ? snowMat : tileMat);
            slope.position.set(0, pitchH * 0.5, side * (depth * 0.25 + overhang * 0.25));
            slope.rotation.x = side * angle;
            group.add(slope);
        }
        // Ridge beam
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(width + overhang * 2 + 0.04, 0.09, 0.12), snow ? snowMat : parapetMat);
        ridge.position.set(0, pitchH + 0.02, 0);
        group.add(ridge);

        // Triangular gable ends using extruded shape
        const gableShape = new THREE.Shape();
        gableShape.moveTo(-depth * 0.5, 0);
        gableShape.lineTo(depth * 0.5, 0);
        gableShape.lineTo(0, pitchH);
        gableShape.closePath();
        const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.08, bevelEnabled: false });
        gableGeo.rotateY(Math.PI / 2);
        const gableMat = new THREE.MeshStandardMaterial({ color: kit.wallColors[0], roughness: 0.90, metalness: 0.02 });
        for (const side of [-1, 1]) {
            const g = new THREE.Mesh(gableGeo, gableMat);
            g.position.set(side > 0 ? width * 0.5 - 0.08 : -width * 0.5, 0, 0);
            group.add(g);
        }
        return { group, topY: baseY + pitchH + 0.04, isFlat: false };
    }

    // Flat parapet (coastal-stone, plain-concrete) or clean composite roof (white-composite)
    const roofMat = snow
        ? snowMat
        : new THREE.MeshStandardMaterial({
            color: kit.roofColor,
            roughness: kit.roofStyle === "composite" ? 0.56 : 0.94,
            metalness: kit.roofStyle === "composite" ? 0.18 : 0.03
        });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(width - 0.08, 0.08, depth - 0.08), roofMat);
    deck.position.y = 0.04;
    group.add(deck);

    const pH = kit.roofStyle === "composite" ? 0.10 : 0.15;
    const pT = 0.08;
    for (const sz of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, pH, pT), snow ? snowMat : parapetMat);
        wall.position.set(0, pH * 0.5, sz * (depth * 0.5 - pT * 0.35));
        group.add(wall);
    }
    for (const sx of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(pT, pH, depth + 0.04), snow ? snowMat : parapetMat);
        wall.position.set(sx * (width * 0.5 - pT * 0.35), pH * 0.5, 0);
        group.add(wall);
    }

    // Exposed timber beam ends on coastal stone houses
    if (kit.id === "coastal-stone") {
        const nBeams = Math.max(3, Math.floor(width * 3.5));
        for (let i = 0; i < nBeams; i++) {
            const x = -width * 0.42 + (width * 0.84 * i) / Math.max(1, nBeams - 1);
            const beam = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.05, 0.14), beamMat);
            beam.position.set(x, -0.04, depth * 0.5 + 0.03);
            group.add(beam);
        }
    }

    return { group, topY: baseY + 0.08, isFlat: true };
}

/** Add a framed window with warm lit-mask pane, dark pane, and open/closed/broken shutters. */
export function addWindow(THREE, parent, stateParts, {
    x, y, z,
    width = 0.22,
    height = 0.28,
    kit,
    glowColor = null,
    withShutters = true,
    rotY = 0
}) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    parent.add(g);

    const frameMat = new THREE.MeshStandardMaterial({ color: kit.windowFrameColor, roughness: 0.72, metalness: 0.12 });
    const darkGlassMat = new THREE.MeshStandardMaterial({ color: "#1A2128", roughness: 0.22, metalness: 0.35 });
    const litColor = glowColor || kit.lampColor || "#FFCA7A";
    const litMat = new THREE.MeshStandardMaterial({
        color: litColor,
        emissive: litColor,
        emissiveIntensity: 1.55,
        roughness: 0.2,
        metalness: 0.0
    });
    stateParts.emissiveMats.push(litMat);
    stateParts.baseEmissiveIntensities.push(1.55);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(width + 0.06, height + 0.06, 0.05), frameMat);
    g.add(frame);

    const sill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.10, 0.035, 0.08), new THREE.MeshStandardMaterial({ color: kit.trimColor, roughness: 0.85 }));
    sill.position.set(0, -height * 0.5 - 0.03, 0.025);
    g.add(sill);

    const darkPane = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.02), darkGlassMat);
    darkPane.position.z = 0.022;
    g.add(darkPane);

    const litPane = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.024), litMat);
    litPane.position.z = 0.025;
    markNightGlow(litPane, litColor);
    g.add(litPane);
    stateParts.nightGlowMeshes.push(litPane);

    // Thin cross mullion
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.018, height, 0.032), frameMat);
    barV.position.z = 0.03;
    g.add(barV);
    const barH = new THREE.Mesh(new THREE.BoxGeometry(width, 0.018, 0.032), frameMat);
    barH.position.z = 0.03;
    g.add(barH);

    if (withShutters) {
        const shutterMat = new THREE.MeshStandardMaterial({ color: kit.shutterColors[0], roughness: 0.82, metalness: 0.06 });
        const sw = width * 0.48;
        for (const side of [-1, 1]) {
            const openS = new THREE.Mesh(new THREE.BoxGeometry(sw, height, 0.025), shutterMat);
            openS.position.set(side * (width * 0.5 + sw * 0.5 + 0.02), 0, 0.032);
            g.add(openS);
            stateParts.shuttersOpen.push(openS);

            const closedS = new THREE.Mesh(new THREE.BoxGeometry(width * 0.49, height, 0.025), shutterMat);
            closedS.position.set(side * width * 0.255, 0, 0.034);
            g.add(closedS);
            stateParts.shuttersClosed.push(closedS);

            const brokenS = new THREE.Mesh(new THREE.BoxGeometry(sw, height, 0.025), shutterMat);
            brokenS.position.set(side * (width * 0.5 + sw * 0.35), side > 0 ? -0.04 : 0.02, 0.04);
            brokenS.rotation.z = side > 0 ? -0.46 : 0.24;
            brokenS.rotation.y = side * 0.32;
            g.add(brokenS);
            stateParts.shuttersBroken.push(brokenS);
        }
    }
    return g;
}

/** Add a recessed door with optional threshold step and overhead bracket lamp. */
export function addDoor(THREE, parent, stateParts, {
    x, y, z,
    width = 0.24,
    height = 0.36,
    kit,
    withLamp = true,
    doubleDoor = false
}) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);

    const frameMat = new THREE.MeshStandardMaterial({ color: kit.trimColor, roughness: 0.85 });
    const doorMat = new THREE.MeshStandardMaterial({ color: kit.doorColor, roughness: 0.84, metalness: 0.08 });

    const frame = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, height + 0.06, 0.06), frameMat);
    g.add(frame);

    const leaf = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.04), doorMat);
    leaf.position.z = 0.024;
    g.add(leaf);

    if (doubleDoor) {
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.015, height, 0.048), frameMat);
        seam.position.z = 0.028;
        g.add(seam);
    }

    const step = new THREE.Mesh(new THREE.BoxGeometry(width + 0.18, 0.05, 0.14), frameMat);
    step.position.set(0, -height * 0.5 + 0.015, 0.07);
    g.add(step);

    if (withLamp) {
        addLamp(THREE, parent, stateParts, {
            x,
            y: y + height * 0.5 + 0.10,
            z: z + 0.06,
            color: kit.lampColor
        });
    }
    return g;
}

/** Add a wall-mounted bracket lamp with separate on/off bulb meshes and nightGlow tag. */
export function addLamp(THREE, parent, stateParts, { x, y, z, color = "#FFCA7A", scale = 1 }) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(scale);
    parent.add(g);

    const ironMat = new THREE.MeshStandardMaterial({ color: "#2D3136", roughness: 0.55, metalness: 0.6 });
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.09), ironMat);
    arm.position.set(0, 0.02, 0.04);
    g.add(arm);

    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.045, 6), ironMat);
    shade.position.set(0, 0.01, 0.075);
    g.add(shade);

    const offMat = new THREE.MeshStandardMaterial({ color: "#686E74", roughness: 0.4, metalness: 0.2 });
    const bulbOff = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 5), offMat);
    bulbOff.position.set(0, -0.015, 0.075);
    g.add(bulbOff);
    stateParts.lampsOff.push(bulbOff);

    const onMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 2.1,
        roughness: 0.15
    });
    stateParts.emissiveMats.push(onMat);
    stateParts.baseEmissiveIntensities.push(2.1);

    const bulbOn = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 5), onMat);
    bulbOn.position.set(0, -0.015, 0.075);
    markNightGlow(bulbOn, color);
    g.add(bulbOn);
    stateParts.lampsOn.push(bulbOn);
    stateParts.nightGlowMeshes.push(bulbOn);

    return g;
}

/** Add a projecting storefront awning or canopy. */
export function addAwning(THREE, parent, { x = 0, y, z, width, depth = 0.28, kit, customColor = null }) {
    const mat = customColor
        ? new THREE.MeshStandardMaterial({ color: customColor, roughness: 0.72, metalness: 0.1 })
        : createAwningMaterial(THREE, kit.awningStyle, kit.awningColors);
    const slope = new THREE.Mesh(new THREE.BoxGeometry(width, 0.04, depth), mat);
    slope.position.set(x, y, z + depth * 0.42);
    slope.rotation.x = kit.awningStyle === "modern-canopy" ? 0.06 : 0.34;
    parent.add(slope);

    const ironMat = new THREE.MeshStandardMaterial({ color: "#34383D", roughness: 0.6, metalness: 0.5 });
    for (const sx of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.24, 0.028), ironMat);
        post.position.set(x + sx * (width * 0.45), y - 0.16, z + depth * 0.72);
        parent.add(post);
    }
    return slope;
}

/** Add exterior concrete or stone entrance stairs. */
export function addStairs(THREE, parent, { x = 0, y = 0.1, z, width = 0.56, steps = 3, color = "#9D968B" }) {
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
    for (let i = 0; i < steps; i++) {
        const stepH = 0.048;
        const stepD = 0.14 * (steps - i);
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, stepH, stepD), mat);
        mesh.position.set(x, y + stepH * (i + 0.5), z + stepD * 0.5);
        parent.add(mesh);
    }
}

/** Add a chimney stack with animated smoke puffs for the `lit` state. */
export function addChimney(THREE, parent, stateParts, { x, y, z, height = 0.36, kit }) {
    const mat = new THREE.MeshStandardMaterial({ color: kit.chimneyColor, roughness: 0.9 });
    const stack = new THREE.Mesh(new THREE.BoxGeometry(0.14, height, 0.14), mat);
    stack.position.set(x, y + height * 0.5, z);
    parent.add(stack);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.18), new THREE.MeshStandardMaterial({ color: "#4A4744", roughness: 0.85 }));
    cap.position.set(x, y + height + 0.02, z);
    parent.add(cap);

    const smokeMat = new THREE.MeshStandardMaterial({ color: "#D4D2CC", roughness: 1.0, transparent: true, opacity: 0.62 });
    for (let i = 0; i < 3; i++) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.068, 0), smokeMat);
        const basePos = { x, y: y + height + 0.08, z };
        puff.position.set(basePos.x, basePos.y + i * 0.16, basePos.z);
        puff.userData.basePos = basePos;
        parent.add(puff);
        stateParts.smokePuffs.push(puff);
    }
}

/** Add a simple roof washing line with intact (lit/dark) and slack (damaged) meshes. */
export function addWashingLine(THREE, parent, stateParts, { x = 0, y, z = 0, span = 0.56 }) {
    const poleMat = new THREE.MeshStandardMaterial({ color: "#584838", roughness: 0.85 });
    for (const sx of [-1, 1]) {
        const pole = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.24, 0.026), poleMat);
        pole.position.set(x + sx * span * 0.5, y + 0.12, z);
        parent.add(pole);
    }

    const intact = new THREE.Group();
    const ropeMat = new THREE.MeshStandardMaterial({ color: "#CFC6B2", roughness: 0.9 });
    const rope = new THREE.Mesh(new THREE.BoxGeometry(span, 0.012, 0.012), ropeMat);
    rope.position.set(x, y + 0.21, z);
    intact.add(rope);
    const clothColors = ["#E4DFD3", "#7F94A2", "#B58D78"];
    for (let i = 0; i < 3; i++) {
        const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.10, 0.014), new THREE.MeshStandardMaterial({ color: clothColors[i], roughness: 0.92 }));
        cloth.position.set(x - span * 0.25 + i * span * 0.25, y + 0.155, z);
        intact.add(cloth);
    }
    parent.add(intact);
    stateParts.washingIntact.push(intact);

    const slack = new THREE.Group();
    const sRope = new THREE.Mesh(new THREE.BoxGeometry(span * 0.82, 0.012, 0.012), ropeMat);
    sRope.position.set(x - span * 0.08, y + 0.12, z);
    sRope.rotation.z = -0.34;
    slack.add(sRope);
    parent.add(slack);
    stateParts.washingSlack.push(slack);
}

/** Add a rooftop water tank matching the kit style. */
export function addWaterTank(THREE, parent, { x, y, z, kit }) {
    const legMat = new THREE.MeshStandardMaterial({ color: "#3C4044", roughness: 0.65, metalness: 0.5 });
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.18, 0.032), legMat);
            leg.position.set(x + sx * 0.11, y + 0.09, z + sz * 0.11);
            parent.add(leg);
        }
    }
    const tankColor = kit.waterTankStyle === "timber" ? "#7C5A3C"
        : kit.waterTankStyle === "composite" ? "#C6CFD6"
        : "#5D666E";
    const tankMat = new THREE.MeshStandardMaterial({
        color: tankColor,
        roughness: kit.waterTankStyle === "timber" ? 0.88 : 0.55,
        metalness: kit.waterTankStyle === "iron" ? 0.55 : 0.12
    });
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.24, 10), tankMat);
    tank.position.set(x, y + 0.30, z);
    parent.add(tank);

    const lid = new THREE.Mesh(new THREE.ConeGeometry(0.175, 0.08, 10), tankMat);
    lid.position.set(x, y + 0.46, z);
    parent.add(lid);
}

/** Add small kit-specific roof vents. */
export function addRoofVents(THREE, parent, { x = 0, y, z = 0, kit, count = 2 }) {
    const mat = new THREE.MeshStandardMaterial({ color: kit.ventColor, roughness: kit.ventStyle === "sheet-metal" ? 0.52 : 0.86, metalness: kit.ventStyle === "sheet-metal" ? 0.5 : 0.08 });
    for (let i = 0; i < count; i++) {
        const ox = x + (i - (count - 1) * 0.5) * 0.26;
        if (kit.ventStyle === "terracotta") {
            const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, 0.16, 7), mat);
            pipe.position.set(ox, y + 0.08, z);
            parent.add(pipe);
        } else if (kit.ventStyle === "low-profile") {
            const box = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.18), mat);
            box.position.set(ox, y + 0.04, z);
            parent.add(box);
        } else {
            const duct = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), mat);
            duct.position.set(ox, y + 0.07, z);
            parent.add(duct);
            const cap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.18), mat);
            cap.position.set(ox, y + 0.155, z);
            parent.add(cap);
        }
    }
}

/** Add a painted fascia sign (invented names only). */
export function addSign(THREE, parent, { x = 0, y, z, width = 1.0, height = 0.22, text, kit, accentHex = null }) {
    const mat = createSignMaterial(THREE, text, kit.signBg, kit.signFg, accentHex);
    const board = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.04), mat);
    board.position.set(x, y, z);
    parent.add(board);
    return board;
}

/**
 * Add pale blue medicine flag + pale blue medicine lamp (NO red cross or red crescent).
 */
export function addMedicineMarker(THREE, parent, stateParts, { x, y, z }) {
    const poleMat = new THREE.MeshStandardMaterial({ color: "#444B52", roughness: 0.55, metalness: 0.5 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.72, 6), poleMat);
    pole.rotation.x = 0.52;
    pole.position.set(x, y + 0.04, z + 0.24);
    parent.add(pole);

    const flagPivot = new THREE.Group();
    flagPivot.position.set(x, y + 0.26, z + 0.42);
    const flagMat = new THREE.MeshStandardMaterial({
        color: MEDICINE_FLAG_COLOR,
        emissive: MEDICINE_FLAG_COLOR,
        emissiveIntensity: 0.22,
        roughness: 0.65,
        metalness: 0.04
    });
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.028), flagMat);
    flag.position.set(0.21, 0, 0);
    flagPivot.add(flag);
    // Clean white-blue horizontal bar accent (never a red cross or crescent)
    const trim = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.05, 0.036),
        new THREE.MeshStandardMaterial({ color: "#EBF7FD", roughness: 0.5 })
    );
    trim.position.set(0.21, 0, 0);
    flagPivot.add(trim);
    parent.add(flagPivot);
    stateParts.flagPivot = flagPivot;

    addLamp(THREE, parent, stateParts, {
        x: x - 0.36,
        y: y - 0.16,
        z: z + 0.10,
        color: MEDICINE_LAMP_COLOR,
        scale: 1.5
    });
}

/** Add a flag mast strictly for town halls (never ordinary houses/shops). */
export function addTownHallFlag(THREE, parent, stateParts, { x, y, z, color = "#CFD6DE" }) {
    const poleMat = new THREE.MeshStandardMaterial({ color: "#4E5358", roughness: 0.45, metalness: 0.6 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.85, 6), poleMat);
    pole.position.set(x, y + 0.425, z);
    parent.add(pole);

    const flagPivot = new THREE.Group();
    flagPivot.position.set(x, y + 0.76, z);
    const flag = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.18, 0.02),
        new THREE.MeshStandardMaterial({ color, roughness: 0.8 })
    );
    flag.position.set(0.16, 0, 0);
    flagPivot.add(flag);
    parent.add(flagPivot);
    stateParts.flagPivot = flagPivot;
}

/** Vertical cast-iron drainpipe along a building corner. */
export function addDrainpipe(THREE, parent, { x, y0 = 0.10, z, height }) {
    const mat = new THREE.MeshStandardMaterial({ color: "#3A3F44", roughness: 0.52, metalness: 0.72 });
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, height, 6), mat);
    pipe.position.set(x, y0 + height * 0.5, z);
    parent.add(pipe);
}

/**
 * Adds a back service door (-Z), side windows (±X), and corner drainpipes so
 * every walled building is modelled on all four sides and ready to turn to its
 * street (CV34).
 */
export function addRearAndSideDetails(THREE, body, parts, { x = 0, y0 = 0.10, z = 0, w, d, h, kit, sideWindows = 1, backDoor = true }) {
    const halfW = w * 0.5;
    const halfD = d * 0.5;
    if (backDoor) {
        const backDoorGrp = new THREE.Group();
        backDoorGrp.rotation.y = Math.PI;
        backDoorGrp.position.set(x, 0, z - halfD - 0.01);
        body.add(backDoorGrp);
        addDoor(THREE, backDoorGrp, parts, {
            x: 0, y: y0 + Math.min(0.22, h * 0.25), z: 0,
            width: Math.min(0.28, w * 0.22), height: Math.min(0.38, h * 0.48),
            kit, withLamp: false
        });
    }
    const count = Math.max(1, sideWindows);
    for (const side of [-1, 1]) {
        for (let i = 0; i < count; i++) {
            const frac = count === 1 ? 0 : (i / (count - 1) - 0.5) * 0.62;
            const winGrp = new THREE.Group();
            winGrp.rotation.y = side * (Math.PI / 2);
            winGrp.position.set(x + side * (halfW + 0.01), 0, z + frac * d);
            body.add(winGrp);
            addWindow(THREE, winGrp, parts, {
                x: 0, y: y0 + Math.min(0.46, h * 0.52), z: 0,
                width: Math.min(0.28, d * 0.30 / Math.max(1, count * 0.7)),
                height: Math.min(0.26, h * 0.34),
                kit, withShutters: false
            });
        }
        addDrainpipe(THREE, body, { x: x + side * (halfW - 0.02), y0, z: z - halfD - 0.02, height: h });
        addDrainpipe(THREE, body, { x: x + side * (halfW - 0.02), y0, z: z + halfD + 0.02, height: h });
    }
}

/** Damage scorch & masonry crack overlays. */
export function createDamageOverlays(THREE, w, d, h) {
    const scorch = new THREE.Group();
    const cracks = new THREE.Group();
    const scorchMat = new THREE.MeshStandardMaterial({ color: "#191716", roughness: 1.0, metalness: 0.02 });
    const crackMat = new THREE.MeshStandardMaterial({ color: "#2A2622", roughness: 0.96 });

    const s1 = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.22, w * 0.27, 0.04, 8), scorchMat);
    s1.position.set(-w * 0.18, h * 0.62, d * 0.5 + 0.01);
    s1.rotation.x = Math.PI / 2;
    scorch.add(s1);

    const s2 = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.18, w * 0.24, 0.04, 8), scorchMat);
    s2.position.set(w * 0.20, h + 0.06, 0.05);
    scorch.add(s2);

    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.035, h * 0.58, 0.03), crackMat);
    c1.position.set(w * 0.08, h * 0.45, d * 0.5 + 0.012);
    c1.rotation.z = 0.28;
    cracks.add(c1);

    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, h * 0.34, 0.03), crackMat);
    c2.position.set(-w * 0.24, h * 0.34, d * 0.5 + 0.012);
    c2.rotation.z = -0.35;
    cracks.add(c2);

    return { scorch, cracks };
}

/** Low ruined masonry/timber rubble sitting inside the footprint. */
export function createCivilianRubble(THREE, wTiles, hTiles, { kitId = "coastal-stone", seed = 303 } = {}) {
    const kit = CIVILIAN_KITS[kitId] || CIVILIAN_KITS["coastal-stone"];
    const rubble = new THREE.Group();
    const rng = mulberry32(seed);
    const depth = hTiles * Z_DEPTH_SCALE;
    const matA = new THREE.MeshStandardMaterial({ color: kit.wallColors[0], roughness: 0.96 });
    const matB = new THREE.MeshStandardMaterial({ color: kit.roofColor, roughness: 0.95 });
    const ashMat = new THREE.MeshStandardMaterial({ color: "#262320", roughness: 1.0 });
    const woodMat = new THREE.MeshStandardMaterial({ color: kit.beamEndColor, roughness: 0.94 });

    const stain = new THREE.Mesh(
        new THREE.CylinderGeometry(Math.min(wTiles, depth) * 0.38, Math.min(wTiles, depth) * 0.44, 0.04, 10),
        ashMat
    );
    stain.position.set(0, 0.11, 0);
    rubble.add(stain);

    // Two low crumbled corner wall stubs so the ruin still reads as a fallen house
    const stubMat = new THREE.MeshStandardMaterial({ color: kit.wallColors[1] || kit.wallColors[0], roughness: 0.96 });
    const stubA = new THREE.Mesh(new THREE.BoxGeometry(wTiles * 0.34, 0.28, 0.10), stubMat);
    stubA.position.set(-wTiles * 0.20, 0.22, -depth * 0.28);
    stubA.rotation.z = -0.06;
    rubble.add(stubA);
    const stubB = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.22, depth * 0.28), stubMat);
    stubB.position.set(-wTiles * 0.32, 0.19, -depth * 0.16);
    stubB.rotation.x = 0.05;
    rubble.add(stubB);

    const count = Math.max(8, Math.round(wTiles * hTiles * 7));
    for (let i = 0; i < count; i++) {
        const bw = 0.12 + rng() * 0.24;
        const bh = 0.06 + rng() * 0.16;
        const bd = 0.12 + rng() * 0.24;
        const chunk = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), i % 3 === 0 ? matB : matA);
        chunk.position.set(
            (rng() - 0.5) * (wTiles - 0.32),
            0.10 + bh * 0.38,
            (rng() - 0.5) * (depth - 0.32)
        );
        chunk.rotation.set((rng() - 0.5) * 0.5, rng() * Math.PI, (rng() - 0.5) * 0.5);
        rubble.add(chunk);
    }

    for (let b = 0; b < Math.max(2, Math.round(wTiles * 2)); b++) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.42 + rng() * 0.32), woodMat);
        beam.position.set((rng() - 0.5) * (wTiles - 0.4), 0.18 + rng() * 0.10, (rng() - 0.5) * (depth - 0.4));
        beam.rotation.set(0.28 + rng() * 0.35, rng() * Math.PI, (rng() - 0.5) * 0.4);
        rubble.add(beam);
    }

    rubble.visible = false;
    return rubble;
}

function makeEmptyStateParts() {
    return {
        body: null,
        rubble: null,
        scorch: null,
        cracks: null,
        smokePuffs: [],
        shuttersOpen: [],
        shuttersClosed: [],
        shuttersBroken: [],
        washingIntact: [],
        washingSlack: [],
        nightGlowMeshes: [],
        lampsOn: [],
        lampsOff: [],
        emissiveMats: [],
        baseEmissiveIntensities: [],
        flagPivot: null
    };
}

/**
 * Shared 2x2 three-storey civic/commercial block rendered as a Bank, Clinic,
 * Newspaper office or Hotel in any of the four kits (CV01 gate proof).
 */
export function buildThreeStoreyBlock(THREE, _materials, {
    kitId = "coastal-stone",
    role = "bank",
    widthTiles = 2,
    heightTiles = 2,
    snow = false,
    seed = 501
} = {}) {
    const kit = CIVILIAN_KITS[kitId] || CIVILIAN_KITS["coastal-stone"];
    const spec = BLOCK_ROLES[role] || BLOCK_ROLES.bank;
    const root = new THREE.Group();
    const parts = makeEmptyStateParts();

    const plate = createCivilianGroundPlate(THREE, _materials, widthTiles, heightTiles, { kitId: kit.id, seed });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const w = widthTiles - 0.28;
    const d = heightTiles * Z_DEPTH_SCALE - 0.56;
    const h = 1.78; // 3 compact civilian storeys
    const baseY = 0.10;

    const wallMat = createWallMaterial(THREE, kit.wallKind, kit.wallColors[0], { seed, repeatX: 2, repeatY: 2 });
    const trimMat = new THREE.MeshStandardMaterial({ color: kit.trimColor, roughness: 0.86, metalness: 0.05 });
    const plinthMat = new THREE.MeshStandardMaterial({ color: kit.plinthColor, roughness: 0.92, metalness: 0.03 });

    // Ground plinth & main 3-storey mass
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.20, d + 0.05), plinthMat);
    plinth.position.set(0, baseY + 0.10, 0);
    body.add(plinth);

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    shell.position.set(0, baseY + h * 0.5, 0);
    body.add(shell);

    // String courses separating floors
    for (const fy of [0.64, 1.22, h - 0.04]) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.055, d + 0.08), trimMat);
        band.position.set(0, baseY + fy, 0);
        body.add(band);
    }

    const frontZ = d * 0.5;
    const sideX = w * 0.5;

    // Upper-floor windows (floors 2 and 3)
    const winCols = [-0.52, 0, 0.52];
    for (const floorY of [baseY + 0.93, baseY + 1.48]) {
        for (const wx of winCols) {
            addWindow(THREE, body, parts, {
                x: wx,
                y: floorY,
                z: frontZ + 0.01,
                width: 0.22,
                height: 0.27,
                kit,
                glowColor: spec.windowGlowColor,
                withShutters: kit.id !== "white-composite"
            });
        }
        for (const sz of [-0.45, 0.45]) {
            addWindow(THREE, body, parts, {
                x: sideX + 0.01,
                y: floorY,
                z: sz,
                width: 0.22,
                height: 0.26,
                kit,
                glowColor: spec.windowGlowColor,
                withShutters: false,
                rotY: Math.PI / 2
            });
            addWindow(THREE, body, parts, {
                x: -sideX - 0.01,
                y: floorY,
                z: sz,
                width: 0.22,
                height: 0.26,
                kit,
                glowColor: spec.windowGlowColor,
                withShutters: false,
                rotY: -Math.PI / 2
            });
        }
    }

    // Ground-floor frontage by role
    if (spec.id === "bank") {
        // Columned stone portico & wide entrance steps
        addStairs(THREE, body, { x: 0, y: baseY, z: frontZ + 0.02, width: 0.96, steps: 3, color: kit.trimColor });
        for (const cx of [-0.42, -0.18, 0.18, 0.42]) {
            const col = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.58, 8), trimMat);
            col.position.set(cx, baseY + 0.38, frontZ + 0.18);
            body.add(col);
        }
        const entablature = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.10, 0.28), trimMat);
        entablature.position.set(0, baseY + 0.71, frontZ + 0.14);
        body.add(entablature);
        addDoor(THREE, body, parts, { x: 0, y: baseY + 0.30, z: frontZ + 0.01, width: 0.30, height: 0.42, kit, doubleDoor: true, withLamp: true });
        addSign(THREE, body, { x: 0, y: baseY + 0.74, z: frontZ + 0.30, width: 1.02, height: 0.18, text: spec.signText, kit });
    } else if (spec.id === "clinic") {
        // Pale-blue trim strip, clean canopy, pale-blue medicine flag & lamp (no red cross!)
        const strip = new THREE.Mesh(
            new THREE.BoxGeometry(w + 0.06, 0.07, 0.06),
            new THREE.MeshStandardMaterial({ color: MEDICINE_FLAG_COLOR, roughness: 0.65 })
        );
        strip.position.set(0, baseY + 0.74, frontZ + 0.04);
        body.add(strip);
        addAwning(THREE, body, { x: 0, y: baseY + 0.64, z: frontZ, width: 0.84, depth: 0.28, kit, customColor: MEDICINE_FLAG_COLOR });
        addDoor(THREE, body, parts, { x: 0, y: baseY + 0.26, z: frontZ + 0.01, width: 0.28, height: 0.38, kit, doubleDoor: true, withLamp: false });
        addMedicineMarker(THREE, body, parts, { x: 0.36, y: baseY + 0.68, z: frontZ + 0.02 });
        addWindow(THREE, body, parts, { x: -0.52, y: baseY + 0.38, z: frontZ + 0.01, width: 0.24, height: 0.28, kit, glowColor: spec.windowGlowColor, withShutters: false });
        addWindow(THREE, body, parts, { x: 0.52, y: baseY + 0.38, z: frontZ + 0.01, width: 0.24, height: 0.28, kit, glowColor: spec.windowGlowColor, withShutters: false });
        addSign(THREE, body, { x: 0, y: baseY + 0.78, z: frontZ + 0.08, width: 1.04, height: 0.18, text: spec.signText, kit, accentHex: MEDICINE_FLAG_COLOR });
    } else if (spec.id === "newspaper") {
        // Double broadsheet shopfront windows, steel canopy & fascia sign
        addAwning(THREE, body, { x: 0, y: baseY + 0.60, z: frontZ, width: w - 0.18, depth: 0.26, kit, customColor: "#3B4248" });
        addDoor(THREE, body, parts, { x: -0.46, y: baseY + 0.26, z: frontZ + 0.01, width: 0.24, height: 0.38, kit, withLamp: true });
        addWindow(THREE, body, parts, { x: 0.06, y: baseY + 0.32, z: frontZ + 0.01, width: 0.42, height: 0.32, kit, glowColor: spec.windowGlowColor, withShutters: false });
        addWindow(THREE, body, parts, { x: 0.54, y: baseY + 0.32, z: frontZ + 0.01, width: 0.28, height: 0.32, kit, glowColor: spec.windowGlowColor, withShutters: false });
        addSign(THREE, body, { x: 0, y: baseY + 0.75, z: frontZ + 0.09, width: 1.18, height: 0.18, text: spec.signText, kit });
    } else {
        // Hotel: projecting striped awning, warm lobby entrance & upper balcony rails
        addAwning(THREE, body, { x: 0, y: baseY + 0.62, z: frontZ, width: 0.92, depth: 0.32, kit });
        addDoor(THREE, body, parts, { x: 0, y: baseY + 0.27, z: frontZ + 0.01, width: 0.30, height: 0.40, kit, doubleDoor: true, withLamp: true });
        addWindow(THREE, body, parts, { x: -0.52, y: baseY + 0.36, z: frontZ + 0.01, width: 0.26, height: 0.30, kit, glowColor: spec.windowGlowColor, withShutters: false });
        addWindow(THREE, body, parts, { x: 0.52, y: baseY + 0.36, z: frontZ + 0.01, width: 0.26, height: 0.30, kit, glowColor: spec.windowGlowColor, withShutters: false });
        const railMat = new THREE.MeshStandardMaterial({ color: "#2D3136", roughness: 0.6, metalness: 0.55 });
        for (const bx of winCols) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.07), railMat);
            rail.position.set(bx, baseY + 0.87, frontZ + 0.06);
            body.add(rail);
        }
        addSign(THREE, body, { x: 0, y: baseY + 0.75, z: frontZ + 0.11, width: 1.02, height: 0.18, text: spec.signText, kit });
    }

    // Roof + role-specific rooftop silhouette
    const { topY } = addRoof(THREE, body, { width: w, depth: d, baseY: baseY + h, kit, snow, seed });
    addChimney(THREE, body, parts, { x: -w * 0.32, y: topY - 0.04, z: -d * 0.26, height: 0.34, kit });

    if (spec.roofFeature === "pediment") {
        const pedZ = kit.roofStyle === "tiled" ? frontZ + 0.04 : frontZ - 0.06;
        const pedY = kit.roofStyle === "tiled" ? baseY + h + 0.24 : baseY + h + 0.18;
        const ped = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.26, 0.16), trimMat);
        ped.position.set(0, pedY, pedZ);
        body.add(ped);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.00, 0.05, 0.20), trimMat);
        cap.position.set(0, pedY + 0.14, pedZ);
        body.add(cap);
        const crest = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.06, 12), new THREE.MeshStandardMaterial({ color: "#C9A85E", roughness: 0.35, metalness: 0.55 }));
        crest.rotation.x = Math.PI / 2;
        crest.position.set(0, pedY, pedZ + 0.085);
        body.add(crest);
    } else if (spec.roofFeature === "vent-unit") {
        addRoofVents(THREE, body, { x: 0.22, y: topY, z: 0.06, kit, count: 2 });
    } else if (spec.roofFeature === "skylight-mast") {
        const skyGlass = new THREE.Mesh(
            new THREE.BoxGeometry(0.68, 0.16, 0.42),
            new THREE.MeshStandardMaterial({ color: "#4D697A", emissive: "#FFD080", emissiveIntensity: 0.55, roughness: 0.2 })
        );
        skyGlass.position.set(0.10, topY + 0.08, -0.05);
        markNightGlow(skyGlass, "#FFD080");
        parts.nightGlowMeshes.push(skyGlass);
        parts.emissiveMats.push(skyGlass.material);
        parts.baseEmissiveIntensities.push(0.55);
        body.add(skyGlass);

        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.024, 0.58, 6), new THREE.MeshStandardMaterial({ color: "#42484E", metalness: 0.6, roughness: 0.5 }));
        mast.position.set(w * 0.34, topY + 0.28, -d * 0.24);
        body.add(mast);
    } else if (spec.roofFeature === "water-tank") {
        addWaterTank(THREE, body, { x: w * 0.24, y: topY, z: -d * 0.14, kit });
        addRoofVents(THREE, body, { x: -0.18, y: topY, z: 0.18, kit, count: 1 });
    }

    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d, h, kit, sideWindows: widthTiles >= 2 ? 2 : 1, backDoor: true });

    const { scorch, cracks } = createDamageOverlays(THREE, w, d, h);
    body.add(scorch);
    body.add(cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    const rubble = createCivilianRubble(THREE, widthTiles, heightTiles, { kitId: kit.id, seed: seed + 19 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}

/**
 * Small 1x1 civilian test house demonstrating `lit`, `dark`, `damaged`, `ruined`
 * by day and night, with washing line, shutters, chimney smoke and lamp.
 */
export function buildTestHouse(THREE, _materials, {
    kitId = "coastal-stone",
    widthTiles = 1,
    heightTiles = 1,
    snow = false,
    seed = 707
} = {}) {
    const kit = CIVILIAN_KITS[kitId] || CIVILIAN_KITS["coastal-stone"];
    const root = new THREE.Group();
    const parts = makeEmptyStateParts();

    const plate = createCivilianGroundPlate(THREE, _materials, widthTiles, heightTiles, { kitId: kit.id, seed });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const w = 0.78;
    const d = 0.78 * Z_DEPTH_SCALE;
    const h = 0.64;
    const baseY = 0.10;

    const wallMat = createWallMaterial(THREE, kit.wallKind, kit.wallColors[0], { seed, repeatX: 1, repeatY: 1 });
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    shell.position.set(0, baseY + h * 0.5, 0);
    body.add(shell);

    const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.04, 0.10, d + 0.04),
        new THREE.MeshStandardMaterial({ color: kit.plinthColor, roughness: 0.92 })
    );
    plinth.position.set(0, baseY + 0.05, 0);
    body.add(plinth);

    const frontZ = d * 0.5;
    addDoor(THREE, body, parts, { x: -0.17, y: baseY + 0.21, z: frontZ + 0.01, width: 0.18, height: 0.30, kit, withLamp: true });
    addWindow(THREE, body, parts, { x: 0.18, y: baseY + 0.31, z: frontZ + 0.01, width: 0.19, height: 0.22, kit, withShutters: true });
    addWindow(THREE, body, parts, { x: w * 0.5 + 0.01, y: baseY + 0.32, z: 0, width: 0.20, height: 0.22, kit, withShutters: true, rotY: Math.PI / 2 });

    const { topY } = addRoof(THREE, body, { width: w, depth: d, baseY: baseY + h, kit, snow, seed });
    addChimney(THREE, body, parts, { x: -0.22, y: topY - 0.03, z: -0.16, height: 0.28, kit });
    addWashingLine(THREE, body, parts, { x: 0.10, y: topY, z: 0.08, span: 0.44 });
    addRoofVents(THREE, body, { x: 0.22, y: topY, z: -0.22, kit, count: 1 });

    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d, h, kit, sideWindows: 1, backDoor: true });

    const { scorch, cracks } = createDamageOverlays(THREE, w, d, h);
    body.add(scorch);
    body.add(cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    const rubble = createCivilianRubble(THREE, widthTiles, heightTiles, { kitId: kit.id, seed: seed + 31 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
