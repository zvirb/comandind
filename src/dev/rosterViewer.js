/**
 * `?debug=roster` — interactive unit roster & sprite QA gallery (GA/GB/GC gate).
 *
 * Loads the packed atlas manifest (`/assets/atlases/manifest.json`) and shows
 * every packed unit beside its siblings with:
 *   - Overview mode: 100% sprite, 50% sprite, and DS10 cameo side-by-side
 *   - Turntable mode: all clockwise facings (Q52)
 *   - Silhouette mode: solid-black fill at 100% and 50% (DS01 Pillar 1 check)
 *   - Set (`&set=1950` or `&set=2050`): the 1950s units, the 2050 ones, or each pair side by side
 *   - Live DS03 team-colour mask tinting (Players 1-8)
 */

import { ROSTER_1950 } from "../data/roster1950.js";
import {
    MINE_GROWTH_2050_PLANNED,
    MINE_GROWTH_CLIMATES,
    MINE_GROWTH_FACTIONS,
    MINE_GROWTH_MOBILE_MINE_UNCHANGED,
    MINE_GROWTH_PIT_ANIMS,
    MINE_GROWTH_WATER_ANIMS,
    MINE_GROWTH_WORKS_ANIMS
} from "../data/mineGrowthCatalog.js";
import {
    SMOG_STEPS,
    SMOG_TIMES_OF_DAY,
    SMOG_LIGHT_AMBIENT,
    SMOG_BANK_TRANSITION_FRAMES,
    SMOG_CHIMNEY_FRAMES,
    SMOG_GLOW_FRAMES
} from "../data/smogCatalog.js";
import {
    GAS_BADGE_ANIMS,
    GAS_CLOUD_LOOP_FRAMES,
    GAS_CLOUD_SHRED_FRAMES,
    GAS_CLOUD_STRENGTHS,
    GAS_CLOUD_VERSIONS,
    GAS_FLASH_FRAMES,
    GAS_SOLDIER_ANIMS,
    GAS_SOURCE_ANIMS,
    GAS_TYPE_LIST,
    GAS_WALL_CORNERS,
    GAS_WALL_DIRS,
    GAS_WALL_ENDS,
    GAS_WALL_FRAMES,
    GAS_WALL_SPECIALS
} from "../data/gasCatalog.js";
import { GV27_GROUPS, getGv27SpriteSpec } from "../data/twentyIdeasCatalog.js";
import { hasFloodSprites, renderFloodViewer } from "./floodViewer.js";
import { hasCharacterSprites, renderCharactersView } from "./charactersViewer.js";
import { hasBushFireSprites, renderBushFireView } from "./bushFireViewer.js";
import { turretScreenOffset } from "../ecs/combat/turretAndFlank.js";
import { REGIONAL_CLOTH_PALETTES, applyClothTintPixels } from "../rendering/clothTint.js";
import { BIOME_COLORS, TEAM_COLORS } from "../theme/colors.js";
import { hasGrassFireSprites, renderGrassFireView } from "./grassFireViewer.js";
import { hasPollutionSprites, renderPollutionView } from "./pollutionViewer.js";
import { hasAcidRainSmogSprites, renderAcidRainSmogView } from "./acidRainSmogViewer.js";
import { hasCrystalVarietySprites, renderCrystalVarietyView } from "./crystalViewer.js";

const FACTION_META = [
    { prefix: "a", id: "factionA", label: "UN Containment Command" },
    { prefix: "b", id: "factionB", label: "Non-Aligned Liberation Front" },
    { prefix: "c", id: "factionC", label: "Geneva Energetics Commission" },
    { prefix: "n", id: "neutral", label: "Neutral" }
];

const WORKING_ROLES = new Set([
    "food-harvester", "mine-truck", "mobile-mine", "supply-truck", "train",
    "oil-rig", "offshore-oil-rig", "tanker-barge",
    "gunboat", "landing-craft", "frigate", "cruiser", "aircraft-carrier"
]);

const ROLE_ORDER = [
    "builder", "harvester", "rifle", "rocket", "engineer", "scout", "apc",
    "light-tank", "main-tank", "artillery", "aa", "special-1", "special-2",
    "air", "heavy-tank", "bomber",
    ...WORKING_ROLES
];

function drawCompositeFrame(ctx, manifest, pages, sprite, animName, facing, frameIdx, tintHex, { silhouette = false, dx = 0, dy = 0, scale = 1 } = {}) {
    const anim = sprite.animations[animName] || sprite.animations.idle;
    const baseList = anim.frames[facing] || anim.frames[0];
    const fIdx = Math.min(frameIdx, baseList.length - 1);
    const [bp, bx, by, bw, bh, box, boy] = manifest.frames[baseList[fIdx]];
    const [sw, sh] = sprite.size;

    const tmp = document.createElement("canvas");
    tmp.width = sw;
    tmp.height = sh;
    const tctx = tmp.getContext("2d");
    tctx.drawImage(pages[bp], bx, by, bw, bh, box, boy, bw, bh);

    if (anim.team && !silhouette) {
        const teamList = anim.team[facing] || anim.team[0];
        const [tp, tx, ty, tw, th, tox, toy] = manifest.frames[teamList[fIdx]];
        const mask = document.createElement("canvas");
        mask.width = sw;
        mask.height = sh;
        const mctx = mask.getContext("2d");
        mctx.drawImage(pages[tp], tx, ty, tw, th, tox, toy, tw, th);
        // Multiply mask luminance by team colour, then composite over base sprite
        const tinted = document.createElement("canvas");
        tinted.width = sw;
        tinted.height = sh;
        const xctx = tinted.getContext("2d");
        xctx.drawImage(mask, 0, 0);
        xctx.globalCompositeOperation = "multiply";
        xctx.fillStyle = tintHex;
        xctx.fillRect(0, 0, sw, sh);
        xctx.globalCompositeOperation = "destination-in";
        xctx.drawImage(mask, 0, 0);
        tctx.drawImage(tinted, 0, 0);
    }

    if (silhouette) {
        tctx.globalCompositeOperation = "source-in";
        tctx.fillStyle = "#000000";
        tctx.fillRect(0, 0, sw, sh);
    }

    ctx.imageSmoothingEnabled = scale < 1;
    ctx.drawImage(tmp, dx, dy, Math.round(sw * scale), Math.round(sh * scale));
}

function loadImage(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`Failed to load ${src}`));
        img.src = src;
    });
}

function injectStyles() {
    if (document.getElementById("roster-viewer-css")) return;
    const style = document.createElement("style");
    style.id = "roster-viewer-css";
    style.textContent = `
      html, body { margin: 0; padding: 0; background: #14181d; color: #f2efe6; font-family: "IBM Plex Sans", system-ui, sans-serif; overflow: auto !important; }
      #loading-screen, #security-notice, #navigation-controls, #game-container { display: none !important; }
      .rv-root { padding: 14px 18px 28px; min-height: 100vh; box-sizing: border-box; }
      .rv-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; padding-bottom: 10px; border-bottom: 2px solid #394238; margin-bottom: 12px; }
      .rv-title { font-family: "Barlow Condensed", sans-serif; font-size: 24px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; margin: 0 8px 0 0; color: #f2efe6; }
      .rv-group { display: flex; align-items: center; gap: 4px; }
      .rv-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #b7b8aa; margin-right: 4px; font-family: "IBM Plex Mono", monospace; }
      .rv-btn { background: #242a26; color: #f2efe6; border: 1px solid #525c50; border-radius: 2px; padding: 4px 8px; font-size: 12px; cursor: pointer; font-family: "IBM Plex Sans", sans-serif; }
      .rv-btn.active { background: #c59b38; color: #101318; border-color: #f5b447; font-weight: 600; }
      .rv-swatch { width: 18px; height: 18px; border: 1px solid #f8fafc55; border-radius: 2px; cursor: pointer; padding: 0; }
      .rv-swatch.active { outline: 2px solid #f8fafc; outline-offset: 1px; }
      .rv-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
      .rv-card { background: #1e2421; border: 1px solid #3b443c; border-radius: 2px; padding: 6px 8px 8px; display: flex; flex-direction: column; gap: 4px; }
      .rv-card.silhouette { background: #8e969e; border-color: #4f575f; }
      .rv-card-head { display: flex; justify-content: space-between; align-items: baseline; font-family: "IBM Plex Mono", monospace; font-size: 11px; color: #d8d9ce; }
      .rv-card.silhouette .rv-card-head { color: #101318; font-weight: 600; }
      .rv-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-height: 76px; }
      .rv-sprite-box { display: flex; align-items: center; justify-content: center; gap: 8px; flex: 1; background: rgba(11, 13, 16, 0.28); border-radius: 2px; padding: 4px; min-height: 76px; }
      .rv-card.silhouette .rv-sprite-box { background: transparent; }
      .rv-cameo { width: 72px; height: 54px; border: 1px solid #525c50; border-radius: 2px; image-rendering: auto; flex-shrink: 0; }
      .rv-facings-grid { display: flex; flex-direction: column; gap: 6px; }
      .rv-facing-row { display: grid; grid-template-columns: 118px repeat(16, minmax(0, 1fr)); align-items: center; background: #1e2421; border: 1px solid #3b443c; border-radius: 2px; padding: 3px 6px; gap: 2px; }
      .rv-facing-label { font-family: "IBM Plex Mono", monospace; font-size: 11px; color: #e2e3d8; }
      .rv-compare-grid { display: grid; grid-template-columns: 110px repeat(3, minmax(0, 1fr)); gap: 6px; }
      .rv-compare-head { font-family: "Barlow Condensed", sans-serif; font-size: 16px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #f5b447; padding: 4px 6px; }
      .rv-compare-cell { background: #1e2421; border: 1px solid #3b443c; border-radius: 2px; padding: 4px 6px; display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 68px; }
    `;
    document.head.appendChild(style);
}

/** Open the `?debug=roster` QA viewer in place of the game scene. */
export async function openRosterViewer() {
    injectStyles();
    const params = new URLSearchParams(window.location.search);
    const state = {
        faction: params.get("faction") || "factionA",
        view: params.get("view") || "overview",
        anim: params.get("anim") || "idle",
        set: ["1950", "2050"].includes(params.get("set")) ? params.get("set") : "both",
        team: Math.max(0, Math.min(TEAM_COLORS.length - 1, Number(params.get("team") ?? 0) || 0)),
        turretOffset: ((Math.trunc(Number(params.get("turretOffset") ?? 0)) || 0) % 16 + 16) % 16,
        ground: ["temperate", "desert", "winter"].includes(params.get("ground")) ? params.get("ground") : "dark",
        smogTod: ["all", "day", "dusk", "night"].includes(params.get("tod")) ? params.get("tod") : "all",
        gasTab: ["clouds", "walls", "soldiers"].includes(params.get("tab")) ? params.get("tab") : "clouds",
        ideasPage: ["all", "1", "2", "3"].includes(params.get("page")) ? params.get("page") : "all"
    };
    let activeRaf = null;
    let cleanupExtraView = null;
    const stopLoop = () => {
        if (activeRaf !== null) {
            cancelAnimationFrame(activeRaf);
            activeRaf = null;
        }
        if (cleanupExtraView) {
            cleanupExtraView();
            cleanupExtraView = null;
        }
        if (typeof root._gv18Cleanup === "function") {
            root._gv18Cleanup();
            root._gv18Cleanup = null;
        }
        if (typeof root._gv28Cleanup === "function") {
            root._gv28Cleanup();
            root._gv28Cleanup = null;
        }
        if (typeof root._gv81Cleanup === "function") {
            root._gv81Cleanup();
            root._gv81Cleanup = null;
        }
    };

    const root = document.createElement("div");
    root.className = "rv-root";
    document.body.appendChild(root);

    const manifest = await (await fetch("/assets/atlases/manifest.json", { cache: "no-cache" })).json();
    const pages = await Promise.all(manifest.pages.map((p) => loadImage(`/assets/atlases/${p.image}`)));

    const availablePrefixes = new Set(
        Object.entries(manifest.sprites)
            .filter(([, s]) => s.group === "units")
            .map(([id]) => id.split("-")[0])
    );
    if (state.faction !== "all" && !availablePrefixes.has(FACTION_META.find((f) => f.id === state.faction)?.prefix)) {
        const first = FACTION_META.find((f) => availablePrefixes.has(f.prefix));
        if (first) state.faction = first.id;
    }

    /** Drawn sprite ids of the chosen set: the 1950s units that share this role's frame size, then the 2050 unit of the role. */
    const idsOf = (prefix, role) => [
        ...Object.entries(ROSTER_1950[prefix].units).filter(([, { like }]) => like === role).map(([id]) => ["1950", `${prefix}-1950-${id}`]),
        ...(role === "train" ? [["1950", prefix + "-train-engine"], ["1950", prefix + "-train-wagon"]] : []),
        [WORKING_ROLES.has(role) ? "both" : "2050", `${prefix}-${role}`]
    ]
        .filter(([set, id]) => (state.set === "both" || set === "both" || state.set === set) && manifest.sprites[id]?.group === "units")
        .map(([, id]) => id);

    const render = () => {
        stopLoop();
        const tintHex = TEAM_COLORS[state.team].base;
        root.innerHTML = "";

        const bar = document.createElement("div");
        bar.className = "rv-bar";
        const title = document.createElement("h1");
        title.className = "rv-title";
        title.textContent = "Unit Roster QA";
        bar.appendChild(title);

        const mkGroup = (label, items, activeKey, onPick) => {
            const g = document.createElement("div");
            g.className = "rv-group";
            const l = document.createElement("span");
            l.className = "rv-label";
            l.textContent = label;
            g.appendChild(l);
            for (const [k, text] of items) {
                const btn = document.createElement("button");
                btn.className = `rv-btn${k === activeKey ? " active" : ""}`;
                btn.textContent = text;
                btn.onclick = () => onPick(k);
                g.appendChild(btn);
            }
            return g;
        };

        const factionItems = [
            ...FACTION_META.filter((f) => availablePrefixes.has(f.prefix)).map((f) => [f.id, f.label]),
            ...(availablePrefixes.size > 1 ? [["all", "All 3 Factions"]] : [])
        ];
        const hasBuildings = Object.values(manifest.sprites).some((s) => s.group === "buildings");
        const animalEntries = Object.entries(manifest.sprites)
            .filter(([id, s]) => s.group === "shared" && id.startsWith("n-animal-"))
            .sort(([a], [b]) => a.localeCompare(b));
        const hasAnimals = animalEntries.length > 0;
        const civEntries = Object.entries(manifest.sprites)
            .filter(([id, s]) => s.group === "shared" && id.startsWith("n-civ-"))
            .sort(([a], [b]) => a.localeCompare(b));
        const hasCivilians = civEntries.length > 0;
        const hasCharacters = hasCharacterSprites(manifest);
        const hasShared = Object.values(manifest.sprites).some((s) => s.group === "shared");
        const hasMines = Boolean(
            manifest.sprites["n-mine-growth-pit-temperate"]
            || manifest.sprites["n-mine-growth-works-a"]
            || manifest.sprites["n-mine-growth-water"]
        );
        const hasSmog = Boolean(manifest.sprites["n-smog-chimney"] && manifest.sprites["n-smog-bank-4"] && manifest.sprites["n-smog-glow"]);
        const hasGas = Boolean(manifest.sprites["n-gas-cloud-3"] && manifest.sprites["n-gas-wall-crystal"] && manifest.sprites["n-gas-soldier"]);
        const hasGrassFire = hasGrassFireSprites(manifest);
        const hasBushFire = hasBushFireSprites(manifest);
        const hasPollution = hasPollutionSprites(manifest);
        const hasAcidSmog = hasAcidRainSmogSprites(manifest);
        const hasIdeas = GV27_GROUPS.every((g) => g.sprites.every((id) => Boolean(manifest.sprites[id])));
        const hasFlood = hasFloodSprites(manifest);
        const hasCrystals = hasCrystalVarietySprites(manifest);
        const viewItems = [
            ["overview", "Overview"],
            ["facings", "All Facings"],
            ["silhouette", "Silhouette"],
            ...(hasBuildings ? [["buildings", "Buildings"]] : []),
            ...(hasAnimals ? [["animals", "Animals"]] : []),
            ...(hasCivilians ? [["civilians", "Civilians"]] : []),
            ...(hasCharacters ? [["characters", "Characters (GV31)"]] : []),
            ...(hasMines ? [["mines", "Mines (GV66)"]] : []),
            ...(hasSmog ? [["smog", "Smog (GV17)"]] : []),
            ...(hasGas ? [["gas", "Gas (GV16)"]] : []),
            ...(hasGrassFire ? [["grass-fire", "Grass Fire (GV18)"]] : []),
            ...(hasBushFire ? [["bush-fire", "Bush Fires (GV19)"]] : []),
            ...(hasIdeas ? [["ideas", "20 Ideas (GV27)"]] : []),
            ...(hasFlood ? [["flood", "Floods (GV73)"]] : []),
            ...(hasCrystals ? [["crystals", "Crystals (GV132)"]] : []),
            ...(hasPollution ? [["pollution", "Pollution (GV28)"]] : []),
            ...(hasAcidSmog ? [["acid-smog", "Acid & Smog (GV81)"]] : []),
            ...(hasShared ? [["shared", "Shared Art"]] : [])
        ];
        const animalAnims = [["graze", "Graze"], ["idle", "Idle"], ["walk", "Walk"], ["run", "Run"], ["death", "Death"]];
        const isAnimals = state.view === "animals" && hasAnimals;
        const isNeutralFaction = state.faction === "neutral";
        const animItems = isAnimals
            ? animalAnims
            : isNeutralFaction
                ? [["idle", "Idle"], ["move", "Move"], ["flee", "Flee"], ["death", "Death"]]
                : [["idle", "Idle"], ["move", "Move"], ["fire", "Fire"], ["loaded", "Loaded"], ["armoured", "Armoured"], ["death", "Death"]];
        if (isAnimals && !animalAnims.some(([k]) => k === state.anim)) {
            state.anim = "graze";
        }
        if (isNeutralFaction && !animItems.some(([k]) => k === state.anim)) {
            state.anim = "idle";
        }
        bar.appendChild(mkGroup("Faction", factionItems, state.faction, (k) => { state.faction = k; render(); }));
        bar.appendChild(mkGroup("View", viewItems, state.view, (k) => { state.view = k; render(); }));
        bar.appendChild(mkGroup("Anim", animItems, state.anim, (k) => { state.anim = k; render(); }));

        bar.appendChild(mkGroup("Set", [["both", "Both"], ["1950", "1950s"], ["2050", "2050"]], state.set, (k) => { state.set = k; render(); }));
        bar.appendChild(mkGroup("Turret", [[0, "0°"], [2, "+45°"], [4, "+90°"], [6, "+135°"]], state.turretOffset, (k) => { state.turretOffset = k; render(); }));

        const tg = document.createElement("div");
        tg.className = "rv-group";
        const tl = document.createElement("span");
        tl.className = "rv-label";
        tl.textContent = "Team";
        tg.appendChild(tl);
        TEAM_COLORS.forEach((tc, idx) => {
            const sw = document.createElement("button");
            sw.className = `rv-swatch${idx === state.team ? " active" : ""}`;
            sw.style.background = tc.base;
            sw.title = tc.name || `Player ${idx + 1}`;
            sw.onclick = () => { state.team = idx; render(); };
            tg.appendChild(sw);
        });
        bar.appendChild(tg);
        root.appendChild(bar);

        if (isAnimals) {
            const list = document.createElement("div");
            list.className = "rv-facings-grid";
            const animName = state.anim;
            for (const [id, sprite] of animalEntries) {
                const species = id.slice("n-animal-".length);
                const row = document.createElement("div");
                row.className = "rv-facing-row";
                row.style.gridTemplateColumns = "128px 136px repeat(16, minmax(0, 1fr))";
                const lbl = document.createElement("div");
                lbl.className = "rv-facing-label";
                lbl.textContent = `${species} (${id}, ${sprite.size[0]}×${sprite.size[1]})`;
                row.appendChild(lbl);

                const preview = document.createElement("div");
                preview.style.cssText = "display:flex;align-items:center;justify-content:center;gap:6px;background:rgba(11,13,16,0.3);border-radius:2px;padding:3px;";
                const ds = sprite.displayScale || 1;
                const gw = Math.round(sprite.size[0] * ds);
                const gh = Math.round(sprite.size[1] * ds);
                const c100 = document.createElement("canvas");
                c100.width = gw;
                c100.height = gh;
                drawCompositeFrame(c100.getContext("2d"), manifest, pages, sprite, animName, 3, 0, tintHex, { scale: ds });
                preview.appendChild(c100);
                const c50 = document.createElement("canvas");
                c50.width = Math.max(1, Math.round(gw * 0.5));
                c50.height = Math.max(1, Math.round(gh * 0.5));
                drawCompositeFrame(c50.getContext("2d"), manifest, pages, sprite, animName, 3, 0, tintHex, { scale: ds * 0.5 });
                preview.appendChild(c50);
                const silWrap = document.createElement("div");
                silWrap.style.cssText = "background:#8e969e;border-radius:2px;display:flex;align-items:center;justify-content:center;padding:1px;";
                const cSil = document.createElement("canvas");
                cSil.width = Math.max(1, Math.round(gw * 0.75));
                cSil.height = Math.max(1, Math.round(gh * 0.75));
                drawCompositeFrame(cSil.getContext("2d"), manifest, pages, sprite, animName, 3, 0, tintHex, { silhouette: true, scale: ds * 0.75 });
                silWrap.appendChild(cSil);
                preview.appendChild(silWrap);
                row.appendChild(preview);

                for (let facing = 0; facing < sprite.facings; facing++) {
                    const c = document.createElement("canvas");
                    const scale = Math.min(1, 52 / Math.max(sprite.size[0], sprite.size[1]));
                    c.width = Math.round(sprite.size[0] * scale);
                    c.height = Math.round(sprite.size[1] * scale);
                    drawCompositeFrame(c.getContext("2d"), manifest, pages, sprite, animName, facing, 0, tintHex, { scale });
                    row.appendChild(c);
                }
                list.appendChild(row);
            }
            root.appendChild(list);
            return;
        }

        if (state.view === "characters" && hasCharacters) {
            renderCharactersView({ root, state, manifest, pages, mkGroup, drawCompositeFrame, tintHex, rerender: render });
            return;
        }

        if (state.view === "civilians" && hasCivilians) {
            const climateFilter = state.civClimate || "all";
            const animName = ["walk", "idle-watch", "idle-brow", "idle-basket", "idle-talk", "idle-stick", "idle-specs"].includes(state.anim)
                ? state.anim
                : "walk";
            const ctrlBar = document.createElement("div");
            ctrlBar.className = "rv-bar";
            ctrlBar.style.marginTop = "-6px";
            ctrlBar.appendChild(mkGroup(
                "Climate",
                [["all", "All 4"], ["desert", "Desert"], ["temperate", "Temperate"], ["winter", "Winter"], ["wetland", "Wetland"]],
                climateFilter,
                (k) => { state.civClimate = k; render(); }
            ));
            ctrlBar.appendChild(mkGroup(
                "Gesture",
                [["walk", "Walk"], ["idle-watch", "Watch"], ["idle-brow", "Brow"], ["idle-basket", "Basket"], ["idle-talk", "Talk"], ["idle-stick", "Stick"], ["idle-specs", "Specs"]],
                animName,
                (k) => { state.anim = k; render(); }
            ));
            root.appendChild(ctrlBar);

            // Scale reference bar beside rifle soldier (GV30 gate)
            const refId = manifest.sprites["a-1950-rifle"] ? "a-1950-rifle" : (manifest.sprites["a-rifle"] ? "a-rifle" : null);
            const refRow = document.createElement("div");
            refRow.style.cssText = "display:flex;align-items:center;gap:12px;background:#1e2421;border:1px solid #c59b38;border-radius:2px;padding:6px 10px;margin-bottom:10px;";
            if (refId) {
                const refSprite = manifest.sprites[refId];
                const ds = refSprite.displayScale || 1;
                const rc = document.createElement("canvas");
                rc.width = Math.round(refSprite.size[0] * ds);
                rc.height = Math.round(refSprite.size[1] * ds);
                drawCompositeFrame(rc.getContext("2d"), manifest, pages, refSprite, "idle", 3, 0, tintHex, { scale: ds });
                refRow.appendChild(rc);
            }
            const refNote = document.createElement("span");
            refNote.style.cssText = "font-family:'IBM Plex Mono',monospace;font-size:12px;color:#f5b447;";
            refNote.textContent = `Scale ref: ${refId || "rifle"} beside GV30 24 civilian archetypes (4 regions, 2-channel cloth-tint masks, zero red cross, fixed HD sun)`;
            refRow.appendChild(refNote);
            root.appendChild(refRow);

            const shown = civEntries.filter(([id]) => climateFilter === "all" || id.endsWith(`-${climateFilter}`));
            const grid = document.createElement("div");
            grid.className = "rv-grid";
            grid.style.gridTemplateColumns = "repeat(4, minmax(0, 1fr))";
            const maskCache = (state._civMaskCache ??= new Map());

            for (const [id, sprite] of shown) {
                const climate = ["desert", "temperate", "winter", "wetland"].find((c) => id.endsWith(`-${c}`)) || "temperate";
                const card = document.createElement("div");
                card.className = "rv-card";
                const head = document.createElement("div");
                head.className = "rv-card-head";
                head.innerHTML = `<span>${id.replace(/^n-civ-/, "")}</span><span>${climate}</span>`;
                card.appendChild(head);

                const row = document.createElement("div");
                row.style.cssText = "display:flex;align-items:center;justify-content:space-around;gap:4px;background:rgba(11,13,16,0.28);border-radius:2px;padding:4px;min-height:60px;";
                const baseCan = document.createElement("canvas");
                baseCan.width = sprite.size[0];
                baseCan.height = sprite.size[1];
                drawCompositeFrame(baseCan.getContext("2d"), manifest, pages, sprite, animName, 3, 0, tintHex, { scale: 1 });
                row.appendChild(baseCan);

                // Live 4-dye regional cloth-tint preview swatches using sheet.cloth.png
                const palettes = REGIONAL_CLOTH_PALETTES[climate] || REGIONAL_CLOTH_PALETTES.temperate;
                const tintCanvases = palettes.map((pal) => {
                    const tc = document.createElement("canvas");
                    tc.width = 48;
                    tc.height = 48;
                    tc.title = `${pal.name} (${pal.upper} / ${pal.lower})`;
                    tc.getContext("2d").drawImage(baseCan, 0, 0);
                    row.appendChild(tc);
                    return { tc, pal };
                });

                const applyMask = (maskImg) => {
                    const bCtx = baseCan.getContext("2d");
                    const bData = bCtx.getImageData(0, 0, 48, 48);
                    const mTmp = document.createElement("canvas");
                    mTmp.width = 48;
                    mTmp.height = 48;
                    const mCtx = mTmp.getContext("2d");
                    const animOrder = Object.keys(sprite.animations);
                    let col = 0;
                    for (const k of animOrder) {
                        if (k === animName) break;
                        col += sprite.animations[k].frames[0].length;
                    }
                    mCtx.drawImage(maskImg, col * 48, 3 * 48, 48, 48, 0, 0, 48, 48);
                    const mData = mCtx.getImageData(0, 0, 48, 48).data;
                    for (const { tc, pal } of tintCanvases) {
                        const out = applyClothTintPixels(bData.data, mData, pal.upper, pal.lower);
                        const imgData = tc.getContext("2d").createImageData(48, 48);
                        imgData.data.set(out);
                        tc.getContext("2d").putImageData(imgData, 0, 0);
                    }
                };
                if (maskCache.has(id)) {
                    const cached = maskCache.get(id);
                    if (cached) applyMask(cached);
                } else {
                    loadImage(`/assets/cloth-masks/${id}.png`).then((img) => {
                        maskCache.set(id, img);
                        applyMask(img);
                    }).catch(() => { maskCache.set(id, null); });
                }

                card.appendChild(row);
                grid.appendChild(card);
            }
            root.appendChild(grid);
            return;
        }

        if (state.view === "mines" && hasMines) {
            const urlParams = new URLSearchParams(window.location.search);
            const mineTab = state.mineTab || (["works", "pit", "water", "all"].includes(urlParams.get("tab")) ? urlParams.get("tab") : "works");
            const mineClimate = state.mineClimate || (MINE_GROWTH_CLIMATES.includes(urlParams.get("climate")) ? urlParams.get("climate") : "temperate");
            const ctrlBar = document.createElement("div");
            ctrlBar.className = "rv-bar";
            ctrlBar.style.marginTop = "-6px";
            ctrlBar.appendChild(mkGroup(
                "Section",
                [["works", "Works (Lv 2-4)"], ["pit", "Pit Rings & Ramps"], ["water", "Water & Heaps"], ["all", "Compact All"]],
                mineTab,
                (k) => { state.mineTab = k; render(); }
            ));
            ctrlBar.appendChild(mkGroup(
                "Climate",
                MINE_GROWTH_CLIMATES.map((c) => [c, c[0].toUpperCase() + c.slice(1)]),
                mineClimate,
                (k) => { state.mineClimate = k; render(); }
            ));
            root.appendChild(ctrlBar);

            const CLIMATE_BG = {
                temperate: "#5a6648",
                desert: "#9a8562",
                winter: "#9fa8b0"
            };
            const wrap = document.createElement("div");
            wrap.style.cssText = "display:flex;flex-direction:column;gap:12px;";

            const addSectionTitle = (text, sub = "") => {
                const h = document.createElement("div");
                h.style.cssText = "display:flex;align-items:baseline;gap:10px;border-bottom:1px solid #394238;padding-bottom:3px;";
                const s1 = document.createElement("span");
                s1.style.cssText = "font-family:'Barlow Condensed',sans-serif;font-size:17px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:#f5b447;";
                s1.textContent = text;
                h.appendChild(s1);
                if (sub) {
                    const s2 = document.createElement("span");
                    s2.style.cssText = "font-family:'IBM Plex Mono',monospace;font-size:11px;color:#b7b8aa;";
                    s2.textContent = sub;
                    h.appendChild(s2);
                }
                wrap.appendChild(h);
            };

            const drawCell = (sprite, animName, frameIdx, sizePx, bgHex) => {
                const c = document.createElement("canvas");
                c.width = sizePx;
                c.height = sizePx;
                c.style.cssText = `background:${bgHex};border:1px solid #3b443c;border-radius:2px;flex-shrink:0;`;
                if (sprite?.animations?.[animName]) {
                    drawCompositeFrame(c.getContext("2d"), manifest, pages, sprite, animName, 0, frameIdx, tintHex, { scale: sizePx / sprite.size[0] });
                }
                return c;
            };

            if (mineTab === "works" || mineTab === "all") {
                addSectionTitle(
                    "1950s Mine Works — Levels 2, 3 & 4 (All 3 Factions)",
                    `Mobile mines unchanged: ${MINE_GROWTH_MOBILE_MINE_UNCHANGED.join(", ")}`
                );
                const cellPx = mineTab === "all" ? 72 : 96;
                const grid = document.createElement("div");
                grid.style.cssText = `display:grid;grid-template-columns:168px repeat(${MINE_GROWTH_FACTIONS.length}, minmax(0, 1fr));gap:6px;align-items:center;`;
                const head0 = document.createElement("div");
                grid.appendChild(head0);
                for (const f of MINE_GROWTH_FACTIONS) {
                    const fh = document.createElement("div");
                    fh.className = "rv-compare-head";
                    fh.style.cssText = "font-size:14px;padding:2px 4px;";
                    fh.textContent = `${f.era1950} (${f.id})`;
                    grid.appendChild(fh);
                }
                for (const spec of MINE_GROWTH_WORKS_ANIMS) {
                    const lbl = document.createElement("div");
                    lbl.className = "rv-facing-label";
                    lbl.textContent = spec.label;
                    grid.appendChild(lbl);
                    for (const f of MINE_GROWTH_FACTIONS) {
                        const sp = manifest.sprites[`n-mine-growth-works-${f.prefix}`];
                        const box = document.createElement("div");
                        box.style.cssText = "display:flex;align-items:center;gap:4px;background:#1e2421;border:1px solid #3b443c;border-radius:2px;padding:4px;overflow:hidden;";
                        if (spec.name === "winding-tower" && mineTab === "works") {
                            for (let fi = 0; fi < spec.frames; fi++) {
                                box.appendChild(drawCell(sp, spec.name, fi, 52, CLIMATE_BG[mineClimate]));
                            }
                        } else {
                            box.appendChild(drawCell(sp, spec.name, 0, cellPx, CLIMATE_BG[mineClimate]));
                            if (spec.frames > 1 && mineTab === "works") {
                                box.appendChild(drawCell(sp, spec.name, Math.min(2, spec.frames - 1), cellPx, CLIMATE_BG[mineClimate]));
                            }
                        }
                        grid.appendChild(box);
                    }
                }
                wrap.appendChild(grid);
            }

            if (mineTab === "pit" || mineTab === "all") {
                addSectionTitle(
                    "Pit Expansion Pieces — Steel, Copper & Stone Bench Rings, Long Ramps & Edge Clearing",
                    "All 3 climates on matching DS15 ground swatches"
                );
                const cellPx = mineTab === "all" ? 64 : 80;
                const pitNames = mineTab === "all"
                    ? [
                        "bench-ring-steel-south", "bench-ring-copper-south", "bench-ring-stone-south",
                        "long-ramp-south", "edge-clearing-south",
                        "waste-heap-1", "waste-heap-2", "waste-heap-3", "waste-heap-4",
                        "ramp-cracks-1", "ramp-cracks-2", "ramp-slide-1", "ramp-slide-2"
                    ]
                    : MINE_GROWTH_PIT_ANIMS.map((a) => a.name);
                const pGrid = document.createElement("div");
                pGrid.style.cssText = `display:grid;grid-template-columns:repeat(${mineTab === "all" ? 7 : 4}, minmax(0, 1fr));gap:6px;`;
                for (const name of pitNames) {
                    const card = document.createElement("div");
                    card.className = "rv-card";
                    card.style.padding = "4px 6px";
                    const head = document.createElement("div");
                    head.className = "rv-card-head";
                    head.style.fontSize = "10px";
                    head.textContent = name;
                    card.appendChild(head);
                    const row = document.createElement("div");
                    row.style.cssText = "display:flex;gap:4px;justify-content:center;";
                    for (const clim of (mineTab === "all" ? [mineClimate] : MINE_GROWTH_CLIMATES)) {
                        const sp = manifest.sprites[`n-mine-growth-pit-${clim}`];
                        row.appendChild(drawCell(sp, name, 0, cellPx, CLIMATE_BG[clim]));
                    }
                    card.appendChild(row);
                    pGrid.appendChild(card);
                }
                wrap.appendChild(pGrid);
            }

            if (mineTab === "water" || mineTab === "all") {
                addSectionTitle(
                    "Rising Pit Water (4 Levels × 4 Frames), Waste Heaps (4 Sizes) & Ramp Damage",
                    "Animated water ripples, escalating spoil dumps, cracks & rockslides"
                );
                const wGrid = document.createElement("div");
                wGrid.style.cssText = "display:grid;grid-template-columns:repeat(4, minmax(0, 1fr));gap:6px;";
                const wSp = manifest.sprites["n-mine-growth-water"];
                for (const spec of MINE_GROWTH_WATER_ANIMS) {
                    const card = document.createElement("div");
                    card.className = "rv-card";
                    card.style.padding = "4px 6px";
                    const head = document.createElement("div");
                    head.className = "rv-card-head";
                    head.textContent = spec.label;
                    card.appendChild(head);
                    const row = document.createElement("div");
                    row.style.cssText = "display:flex;gap:4px;justify-content:center;";
                    for (let fi = 0; fi < (mineTab === "all" ? 2 : spec.frames); fi++) {
                        row.appendChild(drawCell(wSp, spec.name, fi, 64, "#3b362f"));
                    }
                    card.appendChild(row);
                    wGrid.appendChild(card);
                }
                wrap.appendChild(wGrid);

                if (mineTab === "water") {
                    const hGrid = document.createElement("div");
                    hGrid.style.cssText = "display:grid;grid-template-columns:repeat(4, minmax(0, 1fr));gap:6px;";
                    const pSp = manifest.sprites[`n-mine-growth-pit-${mineClimate}`];
                    for (const name of ["waste-heap-1", "waste-heap-2", "waste-heap-3", "waste-heap-4", "ramp-cracks-1", "ramp-cracks-2", "ramp-slide-1", "ramp-slide-2"]) {
                        const card = document.createElement("div");
                        card.className = "rv-card";
                        card.style.padding = "4px 6px";
                        const head = document.createElement("div");
                        head.className = "rv-card-head";
                        head.textContent = name;
                        card.appendChild(head);
                        const row = document.createElement("div");
                        row.style.cssText = "display:flex;gap:4px;justify-content:center;";
                        row.appendChild(drawCell(pSp, name, 0, 88, CLIMATE_BG[mineClimate]));
                        row.appendChild(drawCell(pSp, name, 1, 88, CLIMATE_BG[mineClimate]));
                        card.appendChild(row);
                        hGrid.appendChild(card);
                    }
                    wrap.appendChild(hGrid);
                }
            }

            if (mineTab === "works" || mineTab === "all") {
                addSectionTitle(
                    `2050 Versions — Named, Not Drawn (${MINE_GROWTH_2050_PLANNED.length} entries)`,
                    "Planned names only; zero 2050 art sheets generated in GV66"
                );
                const tbl = document.createElement("div");
                tbl.style.cssText = "display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));gap:4px;font-family:'IBM Plex Mono',monospace;font-size:10px;";
                for (const item of MINE_GROWTH_2050_PLANNED) {
                    const row = document.createElement("div");
                    row.style.cssText = "background:#1e2421;border:1px solid #3b443c;border-radius:2px;padding:4px 6px;color:#d8d9ce;";
                    row.textContent = `[Lv${item.level} ${item.faction2050}] ${item.id} — ${item.name} (not drawn)`;
                    tbl.appendChild(row);
                }
                wrap.appendChild(tbl);
            }

            root.appendChild(wrap);
            return;
        }

        if (state.view === "shared") {
            const urlParams = new URLSearchParams(window.location.search);
            const filter = urlParams.get("filter") || "";
            const animFilter = urlParams.get("anims") ? urlParams.get("anims").split(",").map((s) => s.trim()).filter(Boolean) : null;
            const groundBar = document.createElement("div");
            groundBar.className = "rv-bar";
            groundBar.style.marginTop = "-6px";
            groundBar.appendChild(mkGroup(
                "Ground",
                [["dark", "Dark"], ["temperate", "Grass"], ["desert", "Sand"], ["winter", "Snow"]],
                state.ground,
                (k) => { state.ground = k; render(); }
            ));
            root.appendChild(groundBar);

            const groundHex = state.ground === "dark" ? "#1e2421" : BIOME_COLORS[state.ground].ground;
            const groundText = state.ground === "winter" ? "#101318" : "#f2efe6";

            const sSprites = Object.entries(manifest.sprites)
                .filter(([id, s]) => s.group === "shared" && (!filter || id.startsWith(filter)))
                .sort(([a], [b]) => a.localeCompare(b));
            const list = document.createElement("div");
            list.className = "rv-facings-grid";
            const isFullBleed = (id) => id.startsWith("terrain-") || id === "strip-mine-pit" || id.startsWith("n-cliffs-") || id.startsWith("n-quarry-") || id.startsWith("n-smog-bank-");
            for (const [id, sprite] of sSprites) {
                const row = document.createElement("div");
                row.style.cssText = `display:flex;align-items:center;gap:8px;flex-wrap:wrap;background:${groundHex};color:${groundText};border:1px solid #3b443c;border-radius:2px;padding:6px 8px;`;
                const animEntries = Object.entries(sprite.animations);
                let clipped = 0;
                const checkClip = !isFullBleed(id);
                if (checkClip) {
                    const tmp = document.createElement("canvas");
                    tmp.width = sprite.size[0];
                    tmp.height = sprite.size[1];
                    const tctx = tmp.getContext("2d");
                    for (const [, anim] of animEntries) {
                        const frames = anim.frames[0] || [];
                        for (let fi = 0; fi < frames.length; fi++) {
                            const [bp, bx, by, bw, bh, box, boy] = manifest.frames[frames[fi]];
                            tctx.clearRect(0, 0, tmp.width, tmp.height);
                            tctx.drawImage(pages[bp], bx, by, bw, bh, box, boy, bw, bh);
                            const d = tctx.getImageData(0, 0, tmp.width, tmp.height).data;
                            let edgeHit = false;
                            for (let x = 0; x < tmp.width && !edgeHit; x++) {
                                if (d[x * 4 + 3] > 2 || d[((tmp.height - 1) * tmp.width + x) * 4 + 3] > 2) edgeHit = true;
                            }
                            for (let y = 0; y < tmp.height && !edgeHit; y++) {
                                if (d[y * tmp.width * 4 + 3] > 2 || d[(y * tmp.width + tmp.width - 1) * 4 + 3] > 2) edgeHit = true;
                            }
                            if (edgeHit) clipped++;
                        }
                    }
                }
                const lbl = document.createElement("div");
                lbl.className = "rv-facing-label";
                lbl.style.minWidth = "210px";
                lbl.style.color = groundText;
                lbl.textContent = `${id} (${sprite.size[0]}×${sprite.size[1]})${checkClip ? ` · ${clipped} clipped cells` : " · full-bleed"}`;
                row.appendChild(lbl);
                const shownAnims = animFilter
                    ? animFilter.map((name) => [name, sprite.animations[name]]).filter(([, anim]) => Boolean(anim))
                    : animEntries.slice(0, 8);
                const thumbMax = animFilter ? 144 : 56;
                for (const [animName, anim] of shownAnims) {
                    const wrap = document.createElement("div");
                    wrap.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:2px;font-size:10px;font-family:'IBM Plex Mono',monospace;";
                    const c = document.createElement("canvas");
                    const scale = Math.min(1, thumbMax / Math.max(sprite.size[0], sprite.size[1]));
                    c.width = Math.round(sprite.size[0] * scale);
                    c.height = Math.round(sprite.size[1] * scale);
                    const lastFrame = Math.max(0, (anim.frames[0]?.length || 1) - 1);
                    drawCompositeFrame(c.getContext("2d"), manifest, pages, sprite, animName, 0, lastFrame, tintHex, { scale });
                    c.title = animName;
                    wrap.appendChild(c);
                    if (animFilter) {
                        const cap = document.createElement("span");
                        cap.textContent = animName;
                        cap.style.color = groundText;
                        wrap.appendChild(cap);
                    }
                    row.appendChild(wrap);
                }
                list.appendChild(row);
            }
            root.appendChild(list);
            return;
        }

        if (state.view === "buildings") {
            const filter = new URLSearchParams(window.location.search).get("filter") || "";
            const bSprites = Object.entries(manifest.sprites)
                .filter(([id, s]) => s.group === "buildings" && (!filter || id.startsWith(filter)))
                .sort(([a], [b]) => a.localeCompare(b));
            const list = document.createElement("div");
            list.className = "rv-facings-grid";
            const militaryStates = [
                ["build", 0, "Build 0"],
                ["build", 3, "Build 3"],
                ["build", 7, "Build 7"],
                ["idle", 0, "Idle"],
                ["active", 2, "Active"],
                ["unpowered", 0, "Unpowered"],
                ["damaged", 0, "Damaged"],
                ["critical", 0, "Critical"],
                ["destroyed", 0, "Rubble"]
            ];
            const civilianStates = [
                ["lit", 0, "Lit (0)"],
                ["lit", 2, "Lit (2)"],
                ["dark", 0, "Dark"],
                ["damaged", 0, "Damaged"],
                ["ruined", 0, "Ruined"]
            ];
            for (const [id, sprite] of bSprites) {
                const isCiv = Boolean(sprite.animations.lit);
                const states = isCiv ? civilianStates : militaryStates;
                const row = document.createElement("div");
                row.className = "rv-facing-row";
                if (isCiv) {
                    row.style.gridTemplateColumns = "220px repeat(5, minmax(0, 1fr))";
                }
                const lbl = document.createElement("div");
                lbl.className = "rv-facing-label";
                lbl.textContent = `${id} (${sprite.size[0]}×${sprite.size[1]})`;
                row.appendChild(lbl);
                for (const [animName, fIdx, sLabel] of states) {
                    if (!sprite.animations[animName]) continue;
                    const wrap = document.createElement("div");
                    wrap.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:2px;font-size:10px;color:#b7b8aa;";
                    const c = document.createElement("canvas");
                    const scale = Math.min(1, (isCiv ? 180 : 140) / Math.max(sprite.size[0], sprite.size[1]));
                    c.width = Math.round(sprite.size[0] * scale);
                    c.height = Math.round(sprite.size[1] * scale);
                    const ctx = c.getContext("2d");
                    drawCompositeFrame(ctx, manifest, pages, sprite, animName, 0, fIdx, tintHex, { scale });
                    // 48 px tile footprint grid overlay
                    ctx.strokeStyle = "rgba(121, 192, 255, 0.25)";
                    ctx.lineWidth = 1;
                    const step = 48 * scale;
                    const m = 8 * scale;
                    const ay = sprite.size[1] * scale - m;
                    for (let gx = m; gx <= c.width - m + 1; gx += step) {
                        ctx.beginPath();
                        ctx.moveTo(gx, 0);
                        ctx.lineTo(gx, ay);
                        ctx.stroke();
                    }
                    for (let gy = ay; gy >= 0; gy -= step) {
                        ctx.beginPath();
                        ctx.moveTo(m, gy);
                        ctx.lineTo(c.width - m, gy);
                        ctx.stroke();
                    }
                    wrap.appendChild(c);
                    const sl = document.createElement("span");
                    sl.textContent = sLabel;
                    wrap.appendChild(sl);
                    row.appendChild(wrap);
                }
                const cameo = manifest.sprites[`cameo-${id}`];
                if (cameo) {
                    const cc = document.createElement("canvas");
                    cc.width = 72;
                    cc.height = 54;
                    cc.className = "rv-cameo";
                    drawCompositeFrame(cc.getContext("2d"), manifest, pages, cameo, "idle", 0, 0, tintHex, { scale: 0.5 });
                    row.appendChild(cc);
                }
                list.appendChild(row);
            }
            root.appendChild(list);
            return;
        }

        const drawUnitWithTurret = (ctx, id, sprite, animName, facing, frameIdx, unitTintHex, opts) => {
            drawCompositeFrame(ctx, manifest, pages, sprite, animName, facing, frameIdx, unitTintHex, opts);
            const turret = manifest.sprites[`${id}-turret`];
            if (!turret || animName === "death") return;
            const scale = opts?.scale ?? 1;
            const off = turretScreenOffset(turret.turretPivot || [0, 0], facing, sprite.facings);
            const tFacing = (facing + state.turretOffset) % turret.facings;
            const tAnim = turret.animations[animName] ? animName : "idle";
            const relScale = (turret.displayScale || 1) / (sprite.displayScale || 1);
            const tScale = scale * relScale;
            drawCompositeFrame(ctx, manifest, pages, turret, tAnim, tFacing, frameIdx, unitTintHex, {
                ...opts,
                scale: tScale,
                dx: (opts?.dx ?? 0) + (sprite.anchor[0] * sprite.size[0] + off.x) * scale - turret.anchor[0] * turret.size[0] * tScale,
                dy: (opts?.dy ?? 0) + (sprite.anchor[1] * sprite.size[1] + off.y) * scale - turret.anchor[1] * turret.size[1] * tScale
            });
        };

        if (state.view === "flood" && hasFlood) {
            cleanupExtraView = renderFloodViewer({ root, state, manifest, pages, mkGroup, urlParams: params, onRerender: render });
            return;
        }
        if (state.view === "crystals" && hasCrystals) {
            renderCrystalVarietyView({ root, manifest, pages, urlParams: params });
            return;
        }

        if (state.view === "grass-fire" && hasGrassFire) {
            root._gv18Cleanup = renderGrassFireView({
                root, manifest, pages, params, state, mkGroup, drawCompositeFrame, tintHex, rerender: render
            });
            return;
        }

        if (state.view === "pollution" && hasPollution) {
            root._gv28Cleanup = renderPollutionView({
                root, manifest, pages, params, state, mkGroup, drawCompositeFrame, tintHex, rerender: render
            });
            return;
        }

        if (state.view === "acid-smog" && hasAcidSmog) {
            root._gv81Cleanup = renderAcidRainSmogView({
                root, manifest, pages, params, state, mkGroup, rerender: render
            });
            return;
        }

        if (state.view === "ideas" && hasIdeas) {
            const ctrlBar = document.createElement("div");
            ctrlBar.className = "rv-bar";
            ctrlBar.style.marginTop = "-6px";
            ctrlBar.appendChild(mkGroup(
                "Page",
                [
                    ["all", "All (9)"],
                    ["1", "1: C23 · WL01–09"],
                    ["2", "2: WL06–14"],
                    ["3", "3: WL15–20"]
                ],
                state.ideasPage,
                (k) => { state.ideasPage = k; render(); }
            ));
            ctrlBar.appendChild(mkGroup(
                "Ground",
                [["dark", "Auto"], ["temperate", "Grass"], ["desert", "Sand"], ["winter", "Snow"]],
                state.ground,
                (k) => { state.ground = k; render(); }
            ));
            root.appendChild(ctrlBar);

            const bgFor = (hint) => {
                if (state.ground !== "dark") return BIOME_COLORS[state.ground].ground;
                if (hint === "water") return "#1e4b68";
                if (hint === "desert") return BIOME_COLORS.desert.ground;
                return BIOME_COLORS.temperate.ground;
            };

            const shownGroups = state.ideasPage === "1"
                ? GV27_GROUPS.slice(0, 3)
                : state.ideasPage === "2"
                    ? GV27_GROUPS.slice(3, 6)
                    : state.ideasPage === "3"
                        ? GV27_GROUPS.slice(6, 9)
                        : GV27_GROUPS;

            const wrap = document.createElement("div");
            wrap.style.cssText = "display:flex;flex-direction:column;gap:8px;";

            for (const grp of shownGroups) {
                const sec = document.createElement("div");
                sec.style.cssText = "display:flex;flex-direction:column;gap:5px;";
                const head = document.createElement("div");
                head.style.cssText = "display:flex;align-items:baseline;justify-content:space-between;border-bottom:1px solid #394238;padding-bottom:2px;";
                head.innerHTML = `<span style="font-family:'Barlow Condensed',sans-serif;font-size:15px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:#f5b447;">${grp.label}</span><span style="font-family:'IBM Plex Mono',monospace;font-size:10px;color:#b7b8aa;">${grp.summary}</span>`;
                sec.appendChild(head);

                const grid = document.createElement("div");
                grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit, minmax(290px, 1fr));gap:8px;";

                for (const id of grp.sprites) {
                    const spec = getGv27SpriteSpec(id);
                    const sp = manifest.sprites[id];
                    if (!spec || !sp) continue;

                    const card = document.createElement("div");
                    card.className = "rv-card";
                    card.style.padding = "6px 8px";

                    // Check outer 1 px border clipping across every frame of every animation
                    let clipped = 0;
                    const tmp = document.createElement("canvas");
                    tmp.width = sp.size[0];
                    tmp.height = sp.size[1];
                    const tctx = tmp.getContext("2d");
                    for (const [, anim] of Object.entries(sp.animations)) {
                        const flist = anim.frames[0] || [];
                        for (let fi = 0; fi < flist.length; fi++) {
                            const [bp, bx, by, bw, bh, box, boy] = manifest.frames[flist[fi]];
                            tctx.clearRect(0, 0, tmp.width, tmp.height);
                            tctx.drawImage(pages[bp], bx, by, bw, bh, box, boy, bw, bh);
                            const d = tctx.getImageData(0, 0, tmp.width, tmp.height).data;
                            let hit = false;
                            for (let x = 0; x < tmp.width && !hit; x++) {
                                if (d[x * 4 + 3] > 2 || d[((tmp.height - 1) * tmp.width + x) * 4 + 3] > 2) hit = true;
                            }
                            for (let y = 0; y < tmp.height && !hit; y++) {
                                if (d[y * tmp.width * 4 + 3] > 2 || d[(y * tmp.width + tmp.width - 1) * 4 + 3] > 2) hit = true;
                            }
                            if (hit) clipped++;
                        }
                    }

                    const ch = document.createElement("div");
                    ch.className = "rv-card-head";
                    ch.style.gap = "8px";
                    ch.innerHTML = `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${spec.label} <em style="color:#8a928a;">(${id})</em></span><span style="white-space:nowrap;flex-shrink:0;">${sp.size[0]}×${sp.size[1]} · ${clipped} clip</span>`;
                    card.appendChild(ch);

                    const row = document.createElement("div");
                    row.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;align-items:flex-end;";
                    const bg = bgFor(spec.ground);
                    const scale = Math.max(1, Math.min(2, 92 / Math.max(sp.size[0], sp.size[1])));

                    for (const [animName, anim] of Object.entries(sp.animations)) {
                        const box = document.createElement("div");
                        box.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:2px;font-family:'IBM Plex Mono',monospace;font-size:10px;color:#d8d9ce;";
                        const c = document.createElement("canvas");
                        c.width = Math.round(sp.size[0] * scale);
                        c.height = Math.round(sp.size[1] * scale);
                        c.style.cssText = `background:${bg};border:1px solid #3b443c;border-radius:2px;display:block;`;
                        const keyFrame = Math.min(1, Math.max(0, (anim.frames[0]?.length || 1) - 1));
                        drawCompositeFrame(c.getContext("2d"), manifest, pages, sp, animName, 0, keyFrame, tintHex, { scale });
                        box.appendChild(c);
                        const cap = document.createElement("span");
                        cap.textContent = `${animName} (${anim.frames[0]?.length || 0}f)`;
                        box.appendChild(cap);
                        row.appendChild(box);
                    }

                    card.appendChild(row);
                    grid.appendChild(card);
                }

                sec.appendChild(grid);
                wrap.appendChild(sec);
            }

            root.appendChild(wrap);
            return;
        }

        if (state.view === "bush-fire" && hasBushFire) {
            renderBushFireView({
                root,
                manifest,
                pages,
                mkGroup,
                urlParams: params,
                setRaf: (id) => { activeRaf = id; }
            });
            return;
        }

        if (state.view === "smog" && hasSmog) {
            const smogGround = state.ground === "dark" && !state.smogGroundChosen ? "temperate" : state.ground;
            const ctrlBar = document.createElement("div");
            ctrlBar.className = "rv-bar";
            ctrlBar.style.marginTop = "-6px";
            ctrlBar.appendChild(mkGroup(
                "Ground",
                [["temperate", "Grass"], ["desert", "Sand"], ["winter", "Snow"], ["dark", "Dark"]],
                smogGround,
                (k) => { state.ground = k; state.smogGroundChosen = true; render(); }
            ));
            ctrlBar.appendChild(mkGroup(
                "Time",
                [["all", "All 3"], ["day", "Day"], ["dusk", "Dusk"], ["night", "Night"]],
                state.smogTod,
                (k) => { state.smogTod = k; render(); }
            ));
            root.appendChild(ctrlBar);

            const groundHex = smogGround === "dark" ? "#1e2421" : BIOME_COLORS[smogGround].ground;
            const chimneySp = manifest.sprites["n-smog-chimney"];
            const glowSp = manifest.sprites["n-smog-glow"];
            const activeTod = state.smogTod === "all" ? "day" : state.smogTod;
            const shownTods = state.smogTod === "all" ? SMOG_TIMES_OF_DAY : [state.smogTod];

            const hexRgba = (hex, a) => {
                const n = parseInt(hex.replace("#", ""), 16);
                return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
            };
            const fillAmbientAndTint = (ctx, w, h, tod, stepCfg) => {
                const amb = SMOG_LIGHT_AMBIENT[tod] || SMOG_LIGHT_AMBIENT.day;
                if (amb.backdropAlpha > 0) {
                    ctx.fillStyle = hexRgba(amb.tint, amb.backdropAlpha);
                    ctx.fillRect(0, 0, w, h);
                }
                const mt = stepCfg.mapTint[tod] || stepCfg.mapTint.day;
                ctx.fillStyle = hexRgba(mt.color, mt.alpha);
                ctx.fillRect(0, 0, w, h);
            };
            const fillGroundNightTint = (ctx, w, h, tod, stepCfg) => {
                const amb = SMOG_LIGHT_AMBIENT[tod] || SMOG_LIGHT_AMBIENT.day;
                if (amb.backdropAlpha > 0) {
                    ctx.fillStyle = hexRgba(amb.tint, amb.backdropAlpha * 0.65);
                    ctx.fillRect(0, 0, w, h);
                }
                const mt = stepCfg.mapTint[tod] || stepCfg.mapTint.day;
                ctx.fillStyle = hexRgba(mt.color, mt.alpha * 0.5);
                ctx.fillRect(0, 0, w, h);
            };
            const drawMiniStack = (ctx, x, mouthY) => {
                ctx.fillStyle = "#4d382c";
                ctx.fillRect(x - 7, mouthY, 14, 24);
                ctx.fillStyle = "#6c4e3d";
                ctx.fillRect(x - 7, mouthY, 5, 24);
                ctx.fillStyle = "#2b201a";
                ctx.fillRect(x - 8, mouthY - 1, 16, 4);
                ctx.fillStyle = "#18120e";
                ctx.fillRect(x - 5, mouthY - 1, 10, 2);
            };

            const wrap = document.createElement("div");
            wrap.style.cssText = "display:flex;flex-direction:column;gap:8px;";

            const addHead = (titleText, subText) => {
                const h = document.createElement("div");
                h.style.cssText = "display:flex;align-items:baseline;justify-content:space-between;gap:10px;border-bottom:1px solid #394238;padding-bottom:2px;";
                const s1 = document.createElement("span");
                s1.style.cssText = "font-family:'Barlow Condensed',sans-serif;font-size:15px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:#f5b447;";
                s1.textContent = titleText;
                const s2 = document.createElement("span");
                s2.style.cssText = "font-family:'IBM Plex Mono',monospace;font-size:10px;color:#b7b8aa;";
                s2.textContent = subText;
                h.append(s1, s2);
                wrap.appendChild(h);
            };

            const livePainters = [];

            // Row 1: 4 Smog Strengths — Chimney Plumes + Map Tints
            addHead(
                "1. Dirty Plant Chimney Smoke — 4 Strengths (London, December 1952)",
                `Seamless 8-frame plumes (64×96), DS16 opacity cap ≤60%, map tint (${activeTod})`
            );
            const plumeGrid = document.createElement("div");
            plumeGrid.style.cssText = "display:grid;grid-template-columns:repeat(4, minmax(0, 1fr));gap:8px;";
            for (const cfg of SMOG_STEPS) {
                const mt = cfg.mapTint[activeTod];
                const card = document.createElement("div");
                card.className = "rv-card";
                card.style.padding = "5px 7px";
                const head = document.createElement("div");
                head.className = "rv-card-head";
                head.innerHTML = `<span>Step ${cfg.step}: ${cfg.label}</span><span style="display:inline-flex;align-items:center;gap:4px;"><i style="width:9px;height:9px;border:1px solid #888;background:${mt.color};display:inline-block;"></i>${mt.color} ${Math.round(mt.alpha * 100)}%</span>`;
                card.appendChild(head);

                const mainCan = document.createElement("canvas");
                mainCan.width = 264;
                mainCan.height = 104;
                mainCan.style.cssText = "width:100%;height:auto;border:1px solid #3b443c;border-radius:2px;display:block;";
                const paintPlumeCard = (tick) => {
                    const ctx = mainCan.getContext("2d");
                    ctx.fillStyle = groundHex;
                    ctx.fillRect(0, 0, mainCan.width, mainCan.height);
                    const bankSp = manifest.sprites[cfg.bankSpriteId];
                    const bFrame = Math.floor(tick / 14) % 4;
                    if (bankSp) {
                        for (let bx = 0; bx < mainCan.width; bx += 48) {
                            drawCompositeFrame(ctx, manifest, pages, bankSp, "m15", 0, bFrame, tintHex, { dx: bx, dy: mainCan.height - 40, scale: 1 });
                        }
                    }
                    fillAmbientAndTint(ctx, mainCan.width, mainCan.height, activeTod, cfg);
                    const pFrame = Math.floor(tick / 6) % SMOG_CHIMNEY_FRAMES;
                    drawMiniStack(ctx, 48, 80);
                    drawCompositeFrame(ctx, manifest, pages, chimneySp, cfg.chimneyAnim, 0, pFrame, tintHex, { dx: 16, dy: -6, scale: 1 });
                    for (let i = 0; i < 3; i++) {
                        const sx = 104 + i * 52;
                        drawMiniStack(ctx, sx + 22, 83);
                        drawCompositeFrame(ctx, manifest, pages, chimneySp, cfg.chimneyAnim, 0, (i * 2 + 1) % SMOG_CHIMNEY_FRAMES, tintHex, { dx: sx, dy: 20, scale: 0.72 });
                    }
                };
                paintPlumeCard(0);
                livePainters.push(paintPlumeCard);
                card.appendChild(mainCan);

                const foot = document.createElement("div");
                foot.style.cssText = "font-family:'IBM Plex Mono',monospace;font-size:10px;color:#b7b8aa;";
                foot.textContent = `plume ≤${Math.round(cfg.plumeMaxAlpha * 100)}% · bank ≤${Math.round(cfg.bankMaxAlpha * 100)}% · lamp ×${cfg.lampHaloScale.toFixed(2)}`;
                card.appendChild(foot);
                plumeGrid.appendChild(card);
            }
            wrap.appendChild(plumeGrid);

            // Row 2: Joined Dual-Grid 16-Corner Banks (m1..m15) + Gather & Thin lifecycle strips
            addHead(
                "2. Joined Seamless Smog Banks (Dual-Grid m1..m15) & Gather / Thin",
                "48×48 periodic tiles · outer corners, straight edges, concave inner bend & interior drift"
            );
            const BANK_CORNERS = [
                [0, 1, 1, 0, 0, 0],
                [1, 1, 1, 1, 0, 0],
                [1, 1, 0, 1, 1, 0],
                [0, 1, 1, 1, 0, 0]
            ];
            const bankRow = document.createElement("div");
            bankRow.style.cssText = "display:grid;grid-template-columns:repeat(4, minmax(0, 1fr));gap:8px;";
            for (const cfg of SMOG_STEPS) {
                const card = document.createElement("div");
                card.className = "rv-card";
                card.style.padding = "4px 6px";
                const head = document.createElement("div");
                head.className = "rv-card-head";
                head.innerHTML = `<span>${cfg.bankSpriteId}</span><span>${cfg.shortLabel}</span>`;
                card.appendChild(head);

                const island = document.createElement("canvas");
                island.width = 5 * 48;
                island.height = 3 * 48;
                island.style.cssText = "width:100%;height:auto;border:1px solid #3b443c;border-radius:2px;display:block;";
                const bankSp = manifest.sprites[cfg.bankSpriteId];
                const paintIsland = (tick) => {
                    const ctx = island.getContext("2d");
                    ctx.fillStyle = groundHex;
                    ctx.fillRect(0, 0, island.width, island.height);
                    // Subtle scattered terrain patches so seamless fog transparency reads naturally
                    ctx.fillStyle = "rgba(0,0,0,0.08)";
                    for (let i = 0; i < 16; i++) {
                        const hx = Math.sin(i * 12.9898) * 43758.5453;
                        const hy = Math.sin(i * 78.233 + 1.7) * 43758.5453;
                        const rx = (hx - Math.floor(hx)) * (island.width - 18) + 9;
                        const ry = (hy - Math.floor(hy)) * (island.height - 16) + 8;
                        ctx.beginPath();
                        ctx.ellipse(rx, ry, 7 + (i % 5), 3.5 + (i % 3), (i % 4) * 0.2, 0, Math.PI * 2);
                        ctx.fill();
                    }
                    const f = Math.floor(tick / 15) % 4;
                    if (bankSp) {
                        for (let ty = 0; ty < 3; ty++) {
                            for (let tx = 0; tx < 5; tx++) {
                                const m = BANK_CORNERS[ty][tx] * 1
                                    + BANK_CORNERS[ty][tx + 1] * 2
                                    + BANK_CORNERS[ty + 1][tx + 1] * 4
                                    + BANK_CORNERS[ty + 1][tx] * 8;
                                if (m > 0) {
                                    drawCompositeFrame(ctx, manifest, pages, bankSp, `m${m}`, 0, f, tintHex, { dx: tx * 48, dy: ty * 48, scale: 1 });
                                }
                            }
                        }
                    }
                };
                paintIsland(0);
                livePainters.push(paintIsland);
                card.appendChild(island);
                bankRow.appendChild(card);
            }
            wrap.appendChild(bankRow);

            const lifeRow = document.createElement("div");
            lifeRow.style.cssText = "display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:8px;";
            for (const [animName, label] of [["gather", "Gather (Step 4: wisps → dense pea-souper)"], ["thin", "Thin Out (Step 4: dense bank → drifting wisps)"]]) {
                const card = document.createElement("div");
                card.className = "rv-card";
                card.style.padding = "4px 6px";
                const head = document.createElement("div");
                head.className = "rv-card-head";
                head.textContent = label;
                card.appendChild(head);
                const strip = document.createElement("canvas");
                strip.width = SMOG_BANK_TRANSITION_FRAMES * 56;
                strip.height = 50;
                strip.style.cssText = "width:100%;height:auto;border:1px solid #3b443c;border-radius:2px;display:block;";
                const sctx = strip.getContext("2d");
                sctx.fillStyle = groundHex;
                sctx.fillRect(0, 0, strip.width, strip.height);
                const b4 = manifest.sprites["n-smog-bank-4"];
                for (let f = 0; f < SMOG_BANK_TRANSITION_FRAMES; f++) {
                    if (b4) drawCompositeFrame(sctx, manifest, pages, b4, animName, 0, f, tintHex, { dx: f * 56 + 4, dy: 1, scale: 1 });
                    sctx.fillStyle = "#f2efe6";
                    sctx.font = "9px monospace";
                    sctx.fillText(`f${f}`, f * 56 + 6, 46);
                }
                card.appendChild(strip);
                lifeRow.appendChild(card);
            }
            wrap.appendChild(lifeRow);

            // Row 3: Day/Dusk/Night Halos + Step-4 Unit Readability
            const bottomSplit = document.createElement("div");
            bottomSplit.style.cssText = "display:grid;grid-template-columns:1.2fr 1fr;gap:10px;";

            const lightWrap = document.createElement("div");
            lightWrap.style.cssText = "display:flex;flex-direction:column;gap:5px;";
            const lh = document.createElement("div");
            lh.style.cssText = "font-family:'Barlow Condensed',sans-serif;font-size:15px;font-weight:700;text-transform:uppercase;color:#f5b447;border-bottom:1px solid #394238;padding-bottom:2px;";
            lh.textContent = "3. Day, Dusk & Night — Lamp Halos & Dull Fire Glows";
            lightWrap.appendChild(lh);
            const todGrid = document.createElement("div");
            todGrid.style.cssText = `display:grid;grid-template-columns:repeat(${shownTods.length}, minmax(0, 1fr));gap:6px;align-items:start;`;
            const step4 = SMOG_STEPS[3];
            for (const tod of shownTods) {
                const card = document.createElement("div");
                card.className = "rv-card";
                card.style.padding = "4px 6px";
                const head = document.createElement("div");
                head.className = "rv-card-head";
                const mt = step4.mapTint[tod];
                head.innerHTML = `<span>${tod.toUpperCase()}</span><span>${mt.color} · ${Math.round(mt.alpha * 100)}%</span>`;
                card.appendChild(head);
                const c = document.createElement("canvas");
                c.width = shownTods.length === 1 ? 612 : 204;
                c.height = 96;
                c.style.cssText = "width:100%;height:auto;border:1px solid #3b443c;border-radius:2px;display:block;";
                const paintTod = (tick) => {
                    const ctx = c.getContext("2d");
                    ctx.fillStyle = groundHex;
                    ctx.fillRect(0, 0, c.width, c.height);
                    const b4 = manifest.sprites["n-smog-bank-4"];
                    const bf = Math.floor(tick / 16) % 4;
                    if (b4) {
                        for (let y = 0; y < c.height; y += 48) {
                            for (let x = 0; x < c.width; x += 48) {
                                drawCompositeFrame(ctx, manifest, pages, b4, "m15", 0, bf, tintHex, { dx: x, dy: y, scale: 1 });
                            }
                        }
                    }
                    fillAmbientAndTint(ctx, c.width, c.height, tod, step4);
                    const gf = Math.floor(tick / 10) % SMOG_GLOW_FRAMES;
                    const lampX = Math.round(c.width * 0.28);
                    const fireX = Math.round(c.width * 0.72);
                    const lightY = 46;
                    const gSize = 96 * 0.96;
                    ctx.fillStyle = "#1d1f21";
                    ctx.fillRect(lampX - 2, lightY + 2, 4, 24);
                    ctx.fillRect(lampX - 5, lightY + 24, 10, 3);
                    drawCompositeFrame(ctx, manifest, pages, glowSp, `lamp-halo-${tod}`, 0, gf, tintHex, { dx: lampX - gSize * 0.5, dy: lightY - gSize * 0.5, scale: 0.96 });
                    ctx.fillStyle = "#ffe8ad";
                    ctx.beginPath();
                    ctx.arc(lampX, lightY, 3, 0, Math.PI * 2);
                    ctx.fill();
                    drawCompositeFrame(ctx, manifest, pages, glowSp, `fire-glow-${tod}`, 0, gf, tintHex, { dx: fireX - gSize * 0.5, dy: lightY - gSize * 0.5, scale: 0.96 });
                    ctx.fillStyle = "#5c2a14";
                    ctx.beginPath();
                    ctx.arc(fireX, lightY, 5, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = "#d96c2a";
                    ctx.beginPath();
                    ctx.arc(fireX, lightY - 1, 2.8, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = "#f2efe6";
                    ctx.font = "10px monospace";
                    ctx.textAlign = "center";
                    ctx.fillText("Lamp halo", lampX, 88);
                    ctx.fillText("Dull fire glow", fireX, 88);
                    ctx.textAlign = "left";
                };
                paintTod(0);
                livePainters.push(paintTod);
                card.appendChild(c);
                todGrid.appendChild(card);
            }
            lightWrap.appendChild(todGrid);
            bottomSplit.appendChild(lightWrap);

            const readWrap = document.createElement("div");
            readWrap.style.cssText = "display:flex;flex-direction:column;gap:5px;";
            const rh = document.createElement("div");
            rh.style.cssText = "font-family:'Barlow Condensed',sans-serif;font-size:15px;font-weight:700;text-transform:uppercase;color:#f5b447;border-bottom:1px solid #394238;padding-bottom:2px;";
            rh.textContent = "4. Unit & Faction Readability — Clear vs Step-4 Smog";
            readWrap.appendChild(rh);

            const pickUnit = (candidates) => candidates.find((id) => manifest.sprites[id]?.group === "units") || null;
            const showcaseUnits = [
                { id: pickUnit(["a-1950-line-tank", "a-1950-medium-tank", "a-main-tank", "a-light-tank"]), teamIdx: 0, tag: "UNCC · P1" },
                { id: pickUnit(["b-1950-t34-tank", "b-1950-medium-tank", "b-main-tank", "b-light-tank"]), teamIdx: 1, tag: "NALF · P2" },
                { id: pickUnit(["c-1950-light-tank", "c-1950-medium-tank", "c-main-tank", "c-light-tank"]), teamIdx: 2, tag: "GEC · P3" }
            ].filter((u) => Boolean(u.id));
            const readGrid = document.createElement("div");
            readGrid.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:6px;";
            for (const [withSmog, title] of [[false, "Clear Ground"], [true, "Step-4 Pea-Souper + Tint"]]) {
                const card = document.createElement("div");
                card.className = "rv-card";
                card.style.padding = "4px 6px";
                const head = document.createElement("div");
                head.className = "rv-card-head";
                head.textContent = title;
                card.appendChild(head);
                const c = document.createElement("canvas");
                c.width = 252;
                c.height = 96;
                c.style.cssText = "width:100%;height:auto;border:1px solid #3b443c;border-radius:2px;display:block;";
                const paintRead = (tick) => {
                    const ctx = c.getContext("2d");
                    ctx.fillStyle = groundHex;
                    ctx.fillRect(0, 0, c.width, c.height);
                    if (withSmog) fillGroundNightTint(ctx, c.width, c.height, activeTod, step4);
                    showcaseUnits.forEach((u, i) => {
                        const sp = manifest.sprites[u.id];
                        const tc = TEAM_COLORS[u.teamIdx];
                        const ds = sp.displayScale || 1;
                        const w = sp.size[0] * ds;
                        const h = sp.size[1] * ds;
                        const cx = 42 + i * 84;
                        drawUnitWithTurret(ctx, u.id, sp, "idle", 3, 0, tc.base, {
                            dx: cx - w * 0.5,
                            dy: 42 - h * 0.5,
                            scale: ds
                        });
                        ctx.fillStyle = tc.base;
                        ctx.fillRect(cx - 28, 70, 56, 14);
                        ctx.fillStyle = "#0b0d10";
                        ctx.font = "bold 9px monospace";
                        ctx.textAlign = "center";
                        ctx.fillText(u.tag, cx, 80);
                        ctx.textAlign = "left";
                    });
                    if (withSmog) {
                        const b4 = manifest.sprites["n-smog-bank-4"];
                        const bf = Math.floor(tick / 16) % 4;
                        if (b4) {
                            for (let y = 0; y < c.height; y += 48) {
                                for (let x = 0; x < c.width; x += 48) {
                                    drawCompositeFrame(ctx, manifest, pages, b4, "m15", 0, bf, tintHex, { dx: x, dy: y, scale: 1 });
                                }
                            }
                        }
                        // Map tint on units stays gentle (matching entityTintAt rule in M16) so team enamel pops
                        const mt = step4.mapTint[activeTod] || step4.mapTint.day;
                        ctx.fillStyle = hexRgba(mt.color, mt.alpha * 0.75);
                        ctx.fillRect(0, 0, c.width, c.height);
                        showcaseUnits.forEach((u, i) => {
                            const tc = TEAM_COLORS[u.teamIdx];
                            const cx = 42 + i * 84;
                            ctx.fillStyle = tc.base;
                            ctx.fillRect(cx - 28, 70, 56, 14);
                            ctx.fillStyle = "#0b0d10";
                            ctx.font = "bold 9px monospace";
                            ctx.textAlign = "center";
                            ctx.fillText(u.tag, cx, 80);
                            ctx.textAlign = "left";
                        });
                    }
                };
                paintRead(0);
                livePainters.push(paintRead);
                card.appendChild(c);
                readGrid.appendChild(card);
            }
            readWrap.appendChild(readGrid);
            bottomSplit.appendChild(readWrap);

            wrap.appendChild(bottomSplit);
            root.appendChild(wrap);

            const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
            if (!reducedMotion) {
                let tick = 0;
                const stepLoop = () => {
                    tick++;
                    if (tick % 3 === 0) livePainters.forEach((fn) => fn(tick));
                    activeRaf = requestAnimationFrame(stepLoop);
                };
                activeRaf = requestAnimationFrame(stepLoop);
            }
            return;
        }

        if (state.view === "gas" && hasGas) {
            const gasGround = state.ground === "dark" && !state.gasGroundChosen ? "temperate" : state.ground;
            const ctrlBar = document.createElement("div");
            ctrlBar.className = "rv-bar";
            ctrlBar.style.marginTop = "-6px";
            ctrlBar.appendChild(mkGroup(
                "Section",
                [["clouds", "Clouds & Sources"], ["walls", "C19 Walls (3 Types)"], ["soldiers", "Soldiers & Readability"]],
                state.gasTab,
                (k) => { state.gasTab = k; render(); }
            ));
            ctrlBar.appendChild(mkGroup(
                "Ground",
                [["temperate", "Grass"], ["desert", "Sand"], ["winter", "Snow"], ["dark", "Dark"]],
                gasGround,
                (k) => { state.ground = k; state.gasGroundChosen = true; render(); }
            ));
            root.appendChild(ctrlBar);

            const groundHex = gasGround === "dark" ? "#1e2421" : BIOME_COLORS[gasGround].ground;
            const wrap = document.createElement("div");
            wrap.style.cssText = "display:flex;flex-direction:column;gap:8px;";
            const addGasHead = (titleText, subText) => {
                const h = document.createElement("div");
                h.style.cssText = "display:flex;align-items:baseline;justify-content:space-between;gap:10px;border-bottom:1px solid #394238;padding-bottom:2px;";
                const s1 = document.createElement("span");
                s1.style.cssText = "font-family:'Barlow Condensed',sans-serif;font-size:15px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:#8ec5e8;";
                s1.textContent = titleText;
                const s2 = document.createElement("span");
                s2.style.cssText = "font-family:'IBM Plex Mono',monospace;font-size:10px;color:#b7b8aa;";
                s2.textContent = subText;
                h.append(s1, s2);
                wrap.appendChild(h);
            };
            const paintGroundBg = (ctx, w, h) => {
                ctx.fillStyle = groundHex;
                ctx.fillRect(0, 0, w, h);
                ctx.fillStyle = "rgba(0,0,0,0.08)";
                for (let i = 0; i < 14; i++) {
                    const hx = Math.sin(i * 12.9898) * 43758.5453;
                    const hy = Math.sin(i * 78.233 + 1.3) * 43758.5453;
                    const rx = (hx - Math.floor(hx)) * (w - 16) + 8;
                    const ry = (hy - Math.floor(hy)) * (h - 14) + 7;
                    ctx.beginPath();
                    ctx.ellipse(rx, ry, 7 + (i % 5), 3.5 + (i % 3), (i % 4) * 0.25, 0, Math.PI * 2);
                    ctx.fill();
                }
            };
            const livePainters = [];

            if (state.gasTab === "clouds") {
                addGasHead(
                    "1. Low Rolling Crystal Gas — 3 Strengths & Joined Dual-Grid Shapes (C18 / C10)",
                    "Pale blue-grey Cherenkovite (NEVER green) · α ≤ 60% · seamless 48×48 Wang masks m1..m15"
                );
                const CLOUD_CORNERS = [
                    [0, 1, 1, 1, 0, 0],
                    [1, 1, 1, 1, 1, 0],
                    [1, 1, 1, 1, 0, 0],
                    [0, 1, 1, 0, 0, 0]
                ];
                const strRow = document.createElement("div");
                strRow.style.cssText = "display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));gap:8px;";
                for (const cfg of GAS_CLOUD_STRENGTHS) {
                    const card = document.createElement("div");
                    card.className = "rv-card";
                    card.style.padding = "4px 6px";
                    const head = document.createElement("div");
                    head.className = "rv-card-head";
                    head.innerHTML = `<span>Strength ${cfg.strength}: ${cfg.label}</span><span>α ≤ ${Math.round(cfg.maxAlpha * 100)}%</span>`;
                    card.appendChild(head);
                    const c = document.createElement("canvas");
                    c.width = 5 * 48;
                    c.height = 3 * 48;
                    c.style.cssText = "width:100%;height:auto;border:1px solid #3b443c;border-radius:2px;display:block;";
                    const sp = manifest.sprites[cfg.spriteId];
                    const paint = (tick) => {
                        const ctx = c.getContext("2d");
                        paintGroundBg(ctx, c.width, c.height);
                        const f = Math.floor(tick / 12) % GAS_CLOUD_LOOP_FRAMES;
                        if (sp) {
                            for (let ty = 0; ty < 3; ty++) {
                                for (let tx = 0; tx < 5; tx++) {
                                    const m = CLOUD_CORNERS[ty][tx] * 1 + CLOUD_CORNERS[ty][tx + 1] * 2
                                        + CLOUD_CORNERS[ty + 1][tx + 1] * 4 + CLOUD_CORNERS[ty + 1][tx] * 8;
                                    if (m > 0) drawCompositeFrame(ctx, manifest, pages, sp, `m${m}`, 0, f, tintHex, { dx: tx * 48, dy: ty * 48 });
                                }
                            }
                        }
                    };
                    paint(0);
                    livePainters.push(paint);
                    card.appendChild(c);
                    strRow.appendChild(card);
                }
                wrap.appendChild(strRow);

                addGasHead(
                    "2. Joining Versions (v1..v4) & Cloud Behaviours (Wind Lean, Wall Flow, Crater Sink, Shred)",
                    "4 distinct drawn versions per mask + directional shear & dispersal"
                );
                const midRow = document.createElement("div");
                midRow.style.cssText = "display:grid;grid-template-columns:1fr 1.6fr;gap:8px;";
                const vCard = document.createElement("div");
                vCard.className = "rv-card";
                vCard.style.padding = "4px 6px";
                const vHead = document.createElement("div");
                vHead.className = "rv-card-head";
                vHead.textContent = "4 Distinct Joining Versions (v1..v4 on m15)";
                vCard.appendChild(vHead);
                const vc = document.createElement("canvas");
                vc.width = 4 * 58;
                vc.height = 56;
                vc.style.cssText = "width:100%;height:auto;border:1px solid #3b443c;border-radius:2px;display:block;";
                const paintVers = (tick) => {
                    const ctx = vc.getContext("2d");
                    paintGroundBg(ctx, vc.width, vc.height);
                    const f = Math.floor(tick / 14) % GAS_CLOUD_LOOP_FRAMES;
                    GAS_CLOUD_VERSIONS.forEach((v, i) => {
                        const sp = manifest.sprites[`n-gas-join-v${v}`];
                        if (sp) drawCompositeFrame(ctx, manifest, pages, sp, "m15", 0, f, tintHex, { dx: i * 58 + 5, dy: 4 });
                        ctx.fillStyle = "#f2efe6";
                        ctx.font = "9px monospace";
                        ctx.fillText(`v${v}`, i * 58 + 7, 52);
                    });
                };
                paintVers(0);
                livePainters.push(paintVers);
                vCard.appendChild(vc);
                midRow.appendChild(vCard);

                const bCard = document.createElement("div");
                bCard.className = "rv-card";
                bCard.style.padding = "4px 6px";
                const bHead = document.createElement("div");
                bHead.className = "rv-card-head";
                bHead.textContent = "Behaviours (lean-e/w/n/s, wall-flow, crater-sink, shred)";
                bCard.appendChild(bHead);
                const bc = document.createElement("canvas");
                bc.width = 7 * 58;
                bc.height = 56;
                bc.style.cssText = "width:100%;height:auto;border:1px solid #3b443c;border-radius:2px;display:block;";
                const behAnims = [["lean-e", "Lean E"], ["lean-w", "Lean W"], ["lean-n", "Lean N"], ["lean-s", "Lean S"], ["wall-flow", "Wall Flow"], ["crater-sink", "Crater Sink"], ["shred", "Shred"]];
                const paintBeh = (tick) => {
                    const ctx = bc.getContext("2d");
                    paintGroundBg(ctx, bc.width, bc.height);
                    const sp3 = manifest.sprites["n-gas-cloud-3"];
                    behAnims.forEach(([an, lbl], i) => {
                        const nf = an === "shred" ? GAS_CLOUD_SHRED_FRAMES : GAS_CLOUD_LOOP_FRAMES;
                        const f = Math.floor(tick / 12) % nf;
                        if (sp3) drawCompositeFrame(ctx, manifest, pages, sp3, an, 0, f, tintHex, { dx: i * 58 + 5, dy: 2 });
                        ctx.fillStyle = "#f2efe6";
                        ctx.font = "9px monospace";
                        ctx.textAlign = "center";
                        ctx.fillText(lbl, i * 58 + 29, 53);
                        ctx.textAlign = "left";
                    });
                };
                paintBeh(0);
                livePainters.push(paintBeh);
                bCard.appendChild(bc);
                midRow.appendChild(bCard);
                wrap.appendChild(midRow);

                addGasHead(
                    "3. Gas Sources — Bursts, Hisses, Spray & Crack Jets (n-gas-sources)",
                    "Rocket, mortar, cracked tank, hazmat spray, wall/tank/pipe crack jets, 3 building bursts"
                );
                const srcGrid = document.createElement("div");
                srcGrid.style.cssText = "display:grid;grid-template-columns:repeat(5, minmax(0, 1fr));gap:6px;";
                const srcSp = manifest.sprites["n-gas-sources"];
                for (const spec of GAS_SOURCE_ANIMS) {
                    const card = document.createElement("div");
                    card.className = "rv-card";
                    card.style.padding = "4px 6px";
                    const head = document.createElement("div");
                    head.className = "rv-card-head";
                    head.innerHTML = `<span>${spec.label}</span><span>${spec.frames}f</span>`;
                    card.appendChild(head);
                    const c = document.createElement("canvas");
                    c.width = 192;
                    c.height = 68;
                    c.style.cssText = "width:100%;height:auto;border:1px solid #3b443c;border-radius:2px;display:block;";
                    const paint = (tick) => {
                        const ctx = c.getContext("2d");
                        paintGroundBg(ctx, c.width, c.height);
                        const f0 = Math.floor(tick / 10) % spec.frames;
                        const picks = spec.loop ? [0, Math.floor(spec.frames / 3), f0] : [0, Math.floor(spec.frames / 2), spec.frames - 1];
                        picks.forEach((pf, i) => {
                            if (srcSp) drawCompositeFrame(ctx, manifest, pages, srcSp, spec.name, 0, pf, tintHex, { dx: i * 64, dy: 2 });
                            ctx.fillStyle = "#f2efe6";
                            ctx.font = "9px monospace";
                            ctx.fillText(`f${pf}`, i * 64 + 4, 64);
                        });
                    };
                    paint(0);
                    livePainters.push(paint);
                    card.appendChild(c);
                    srcGrid.appendChild(card);
                }
                wrap.appendChild(srcGrid);
            } else if (state.gasTab === "walls") {
                addGasHead(
                    "C19 Rolling Gas Walls — 3 Distinct Kinds (Shape + Colour, DS22)",
                    "8 compass directions · ends · 4 corners · curling top · split round building · pour into pit · town flash"
                );
                for (const gType of GAS_TYPE_LIST) {
                    const sp = manifest.sprites[gType.wallSpriteId];
                    const card = document.createElement("div");
                    card.className = "rv-card";
                    card.style.padding = "5px 7px";
                    const head = document.createElement("div");
                    head.className = "rv-card-head";
                    head.innerHTML = `<span style="color:${gType.crestColor};font-weight:700;">${gType.label} (${gType.wallSpriteId})</span><span>${gType.shapeNote} · α ≤ ${Math.round(gType.maxAlpha * 100)}%</span>`;
                    card.appendChild(head);

                    const row = document.createElement("canvas");
                    const items = [
                        ...GAS_WALL_DIRS.map((d) => [`front-${d}`, d.toUpperCase()]),
                        ...GAS_WALL_ENDS.map((e) => [e, e === "end-l" ? "End L" : "End R"]),
                        ...GAS_WALL_CORNERS.map((c) => [c, c.replace("corner-", "C-").toUpperCase()]),
                        ...GAS_WALL_SPECIALS.map((s) => [s, s === "curl-top" ? "Curl" : s === "split-building" ? "Split" : "Pit"])
                    ];
                    row.width = items.length * 64;
                    row.height = 76;
                    row.style.cssText = "width:100%;height:auto;border:1px solid #3b443c;border-radius:2px;display:block;";
                    const paint = (tick) => {
                        const ctx = row.getContext("2d");
                        paintGroundBg(ctx, row.width, row.height);
                        const f = Math.floor(tick / 12) % GAS_WALL_FRAMES;
                        items.forEach(([an, lbl], i) => {
                            if (sp) drawCompositeFrame(ctx, manifest, pages, sp, an, 0, f, tintHex, { dx: i * 64, dy: 0 });
                            ctx.fillStyle = "#f2efe6";
                            ctx.font = "9px monospace";
                            ctx.textAlign = "center";
                            ctx.fillText(lbl, i * 64 + 32, 72);
                            ctx.textAlign = "left";
                        });
                    };
                    paint(0);
                    livePainters.push(paint);
                    card.appendChild(row);
                    wrap.appendChild(card);
                }

                // Town Gas 1-Flash Ignition + Chlorine Crack Jet Filmstrips
                const extraRow = document.createElement("div");
                extraRow.style.cssText = "display:grid;grid-template-columns:1.5fr 1fr;gap:8px;";
                const flashCard = document.createElement("div");
                flashCard.className = "rv-card";
                flashCard.style.padding = "4px 6px";
                const fh = document.createElement("div");
                fh.className = "rv-card-head";
                fh.textContent = "Town Gas — One-Flash Ignition (6 frames, DS16 bounded)";
                flashCard.appendChild(fh);
                const fc = document.createElement("canvas");
                fc.width = GAS_FLASH_FRAMES * 68;
                fc.height = 72;
                fc.style.cssText = "width:100%;height:auto;border:1px solid #3b443c;border-radius:2px;display:block;";
                const fctx = fc.getContext("2d");
                paintGroundBg(fctx, fc.width, fc.height);
                const townSp = manifest.sprites["n-gas-wall-town"];
                for (let f = 0; f < GAS_FLASH_FRAMES; f++) {
                    if (townSp) drawCompositeFrame(fctx, manifest, pages, townSp, "flash", 0, f, tintHex, { dx: f * 68 + 2, dy: 2 });
                    fctx.fillStyle = "#f2efe6";
                    fctx.font = "9px monospace";
                    fctx.fillText(`f${f}`, f * 68 + 6, 68);
                }
                flashCard.appendChild(fc);
                extraRow.appendChild(flashCard);

                const clCard = document.createElement("div");
                clCard.className = "rv-card";
                clCard.style.padding = "4px 6px";
                const ch = document.createElement("div");
                ch.className = "rv-card-head";
                ch.textContent = "Chlorine — Crack Jet (4 frames, dull yellow)";
                clCard.appendChild(ch);
                const cc = document.createElement("canvas");
                cc.width = 4 * 68;
                cc.height = 72;
                cc.style.cssText = "width:100%;height:auto;border:1px solid #3b443c;border-radius:2px;display:block;";
                const cctx = cc.getContext("2d");
                paintGroundBg(cctx, cc.width, cc.height);
                const clSp = manifest.sprites["n-gas-wall-chlorine"];
                for (let f = 0; f < 4; f++) {
                    if (clSp) drawCompositeFrame(cctx, manifest, pages, clSp, "crack-jet", 0, f, tintHex, { dx: f * 68 + 2, dy: 2 });
                    cctx.fillStyle = "#f2efe6";
                    cctx.font = "9px monospace";
                    cctx.fillText(`f${f}`, f * 68 + 6, 68);
                }
                clCard.appendChild(cc);
                extraRow.appendChild(clCard);
                wrap.appendChild(extraRow);
            } else {
                addGasHead(
                    "1. Overhead Soldier Signs (n-gas-badges) & Unit Readability Under 60%-Capped Gas",
                    "Mask on · coughing · choking alert · UNCC, NALF & GEC tanks stay crisp behind α ≤ 60% clouds & walls"
                );
                const topSplit = document.createElement("div");
                topSplit.style.cssText = "display:grid;grid-template-columns:1fr 1.8fr;gap:8px;";

                const badgeCard = document.createElement("div");
                badgeCard.className = "rv-card";
                badgeCard.style.padding = "5px 7px";
                const bh = document.createElement("div");
                bh.className = "rv-card-head";
                bh.textContent = "Overhead Badges (32×32, 1× + 2×)";
                badgeCard.appendChild(bh);
                const bc = document.createElement("canvas");
                bc.width = 336;
                bc.height = 104;
                bc.style.cssText = "width:100%;height:auto;border:1px solid #3b443c;border-radius:2px;display:block;";
                const badgeSp = manifest.sprites["n-gas-badges"];
                const paintBadges = (tick) => {
                    const ctx = bc.getContext("2d");
                    paintGroundBg(ctx, bc.width, bc.height);
                    GAS_BADGE_ANIMS.forEach((spec, i) => {
                        const f = Math.floor(tick / 12) % spec.frames;
                        const x = i * 112 + 24;
                        if (badgeSp) {
                            drawCompositeFrame(ctx, manifest, pages, badgeSp, spec.name, 0, f, tintHex, { dx: x, dy: 12, scale: 2 });
                            drawCompositeFrame(ctx, manifest, pages, badgeSp, spec.name, 0, f, tintHex, { dx: x + 62, dy: 28, scale: 1 });
                        }
                        ctx.fillStyle = "#f2efe6";
                        ctx.font = "10px monospace";
                        ctx.textAlign = "center";
                        ctx.fillText(spec.label, x + 32, 92);
                        ctx.textAlign = "left";
                    });
                };
                paintBadges(0);
                livePainters.push(paintBadges);
                badgeCard.appendChild(bc);
                topSplit.appendChild(badgeCard);

                const readCard = document.createElement("div");
                readCard.className = "rv-card";
                readCard.style.padding = "5px 7px";
                const rh = document.createElement("div");
                rh.className = "rv-card-head";
                rh.textContent = "Unit Readability: Clear vs Heavy Crystal (α≤60%) vs Chlorine Wall (α≤60%)";
                readCard.appendChild(rh);
                const rc = document.createElement("canvas");
                rc.width = 620;
                rc.height = 104;
                rc.style.cssText = "width:100%;height:auto;border:1px solid #3b443c;border-radius:2px;display:block;";
                const pickUnit = (cands) => cands.find((id) => manifest.sprites[id]?.group === "units") || null;
                const demoUnits = [
                    { id: pickUnit(["a-1950-line-tank", "a-main-tank", "a-light-tank"]), teamIdx: 0, tag: "UNCC" },
                    { id: pickUnit(["b-1950-t34-tank", "b-main-tank", "b-light-tank"]), teamIdx: 1, tag: "NALF" },
                    { id: pickUnit(["c-1950-light-tank", "c-main-tank", "c-light-tank"]), teamIdx: 2, tag: "GEC" }
                ].filter((u) => Boolean(u.id));
                const paintRead = (tick) => {
                    const ctx = rc.getContext("2d");
                    paintGroundBg(ctx, rc.width, rc.height);
                    const panels = [
                        { x: 0, w: 196, label: "Clear Ground", overlay: null },
                        { x: 212, w: 196, label: "Crystal Gas (α≤60%)", overlay: "crystal" },
                        { x: 424, w: 196, label: "Chlorine Wall (α≤60%)", overlay: "chlorine" }
                    ];
                    const f = Math.floor(tick / 12) % GAS_CLOUD_LOOP_FRAMES;
                    const cloud3 = manifest.sprites["n-gas-cloud-3"];
                    const clWall = manifest.sprites["n-gas-wall-chlorine"];
                    for (const p of panels) {
                        ctx.save();
                        ctx.beginPath();
                        ctx.rect(p.x, 0, p.w, rc.height);
                        ctx.clip();
                        demoUnits.forEach((u, i) => {
                            const sp = manifest.sprites[u.id];
                            const ds = sp.displayScale || 1;
                            const ux = p.x + 34 + i * 64;
                            drawUnitWithTurret(ctx, u.id, sp, "idle", 3, 0, TEAM_COLORS[u.teamIdx].base, {
                                dx: ux - sp.size[0] * ds * 0.5,
                                dy: 44 - sp.size[1] * ds * 0.5,
                                scale: ds
                            });
                        });
                        if (p.overlay === "crystal" && cloud3) {
                            for (let y = 0; y < rc.height; y += 48) {
                                for (let x = p.x; x < p.x + p.w; x += 48) {
                                    drawCompositeFrame(ctx, manifest, pages, cloud3, "m15", 0, f, tintHex, { dx: x, dy: y });
                                }
                            }
                        } else if (p.overlay === "chlorine" && clWall) {
                            for (let x = p.x; x < p.x + p.w; x += 64) {
                                drawCompositeFrame(ctx, manifest, pages, clWall, "front-s", 0, f, tintHex, { dx: x, dy: 16 });
                            }
                        }
                        ctx.fillStyle = "rgba(11,13,16,0.72)";
                        ctx.fillRect(p.x, 82, p.w, 22);
                        ctx.fillStyle = "#f2efe6";
                        ctx.font = "bold 10px monospace";
                        ctx.textAlign = "center";
                        ctx.fillText(p.label, p.x + p.w * 0.5, 96);
                        ctx.textAlign = "left";
                        ctx.restore();
                    }
                };
                paintRead(0);
                livePainters.push(paintRead);
                readCard.appendChild(rc);
                topSplit.appendChild(readCard);
                wrap.appendChild(topSplit);

                addGasHead(
                    "2. Period 1950s Soldier Reactions (n-gas-soldier — ZERO blood)",
                    "Mask on · coughing · choking · stumbling · falling · crawling · carried away by two comrades"
                );
                const solSp = manifest.sprites["n-gas-soldier"];
                for (const spec of GAS_SOLDIER_ANIMS) {
                    const card = document.createElement("div");
                    card.className = "rv-card";
                    card.style.padding = "3px 6px";
                    const head = document.createElement("div");
                    head.className = "rv-card-head";
                    head.innerHTML = `<span>${spec.label} (${spec.name})</span><span>${spec.frames} frames · ${spec.loop ? "loop" : "one-shot"}</span>`;
                    card.appendChild(head);
                    const sc = document.createElement("canvas");
                    sc.width = spec.frames * 64 + 68;
                    sc.height = 56;
                    sc.style.cssText = "height:56px;width:auto;align-self:flex-start;max-width:100%;border:1px solid #3b443c;border-radius:2px;display:block;";
                    const sctx = sc.getContext("2d");
                    paintGroundBg(sctx, sc.width, sc.height);
                    for (let f = 0; f < spec.frames; f++) {
                        if (solSp) drawCompositeFrame(sctx, manifest, pages, solSp, spec.name, 0, f, tintHex, { dx: f * 64 + 8, dy: 2 });
                        sctx.fillStyle = "#f2efe6";
                        sctx.font = "9px monospace";
                        sctx.fillText(`f${f}`, f * 64 + 6, 51);
                    }
                    const paintLive = (tick) => {
                        const lx = spec.frames * 64;
                        sctx.fillStyle = "#161b20";
                        sctx.fillRect(lx, 0, 68, sc.height);
                        if (solSp) drawCompositeFrame(sctx, manifest, pages, solSp, spec.name, 0, Math.floor(tick / 10) % spec.frames, tintHex, { dx: lx + 10, dy: 2 });
                        sctx.fillStyle = "#8ec5e8";
                        sctx.font = "9px monospace";
                        sctx.fillText("LIVE", lx + 22, 51);
                    };
                    paintLive(0);
                    livePainters.push(paintLive);
                    card.appendChild(sc);
                    wrap.appendChild(card);
                }
            }

            root.appendChild(wrap);
            const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
            if (!reducedMotion) {
                let tick = 0;
                const stepLoop = () => {
                    tick++;
                    if (tick % 3 === 0) livePainters.forEach((fn) => fn(tick));
                    activeRaf = requestAnimationFrame(stepLoop);
                };
                activeRaf = requestAnimationFrame(stepLoop);
            }
            return;
        }

        if (state.faction === "all") {
            const grid = document.createElement("div");
            grid.className = "rv-compare-grid";
            grid.appendChild(document.createElement("div"));
            for (const f of FACTION_META) {
                const h = document.createElement("div");
                h.className = "rv-compare-head";
                h.textContent = f.label;
                grid.appendChild(h);
            }
            for (const role of ROLE_ORDER) {
                const rl = document.createElement("div");
                rl.className = "rv-facing-label";
                rl.textContent = role;
                grid.appendChild(rl);
                for (const f of FACTION_META) {
                    const cell = document.createElement("div");
                    cell.className = "rv-compare-cell";
                    for (const id of idsOf(f.prefix, role)) {
                        const sprite = manifest.sprites[id];
                        const ds = sprite.displayScale || 1;
                        const c = document.createElement("canvas");
                        c.width = Math.round(sprite.size[0] * ds);
                        c.height = Math.round(sprite.size[1] * ds);
                        drawUnitWithTurret(c.getContext("2d"), id, sprite, state.anim, 3, 0, tintHex, { silhouette: state.view === "silhouette", scale: ds });
                        cell.appendChild(c);
                        const cameo = manifest.sprites[`cameo-${id}`];
                        if (cameo && state.view !== "silhouette") {
                            const cc = document.createElement("canvas");
                            cc.width = 72;
                            cc.height = 54;
                            cc.className = "rv-cameo";
                            drawCompositeFrame(cc.getContext("2d"), manifest, pages, cameo, "idle", 0, 0, tintHex, { scale: 0.5 });
                            cell.appendChild(cc);
                        }
                    }
                    grid.appendChild(cell);
                }
            }
            root.appendChild(grid);
            return;
        }

        const meta = FACTION_META.find((f) => f.id === state.faction) || FACTION_META[0];
        const sprites = meta.prefix === "n"
            ? [
                ...Object.entries(manifest.sprites)
                    .filter(([id, s]) => s.group === "units" && id.startsWith("n-"))
                    .sort(([a], [b]) => a.localeCompare(b))
                    .map(([id, s]) => [id.slice(2), id, s]),
                ...(manifest.sprites["a-rifle"] ? [["rifle-scale-ref", "a-rifle", manifest.sprites["a-rifle"]]] : [])
            ]
            : ROLE_ORDER
                .flatMap((role) => idsOf(meta.prefix, role).map((id) => [role, id, manifest.sprites[id]]));

        if (state.view === "facings") {
            const list = document.createElement("div");
            list.className = "rv-facings-grid";
            const filter = params.get("role");
            for (const [role, id, sprite] of sprites) {
                if (filter && filter !== role) continue;
                // The packer trims to non-transparent pixels. Test every facing and animation
                // at full resolution, independent of the scaled thumbnails below.
                const [width, height] = sprite.size;
                const clipped = Object.values(sprite.animations).flatMap((anim) => anim.frames.flat())
                    .filter((index) => {
                        const [, , , w, h, x, y] = manifest.frames[index];
                        return x === 0 || y === 0 || x + w === width || y + h === height;
                    }).length;
                for (let start = 0; start < sprite.facings; start += 16) {
                    const row = document.createElement("div");
                    row.className = "rv-facing-row";
                    const lbl = document.createElement("div");
                    lbl.className = "rv-facing-label";
                    const end = Math.min(sprite.facings, start + 16);
                    lbl.textContent = id + " (" + start + "–" + (end - 1) + ") · " + clipped + " clipped cells";
                    row.appendChild(lbl);
                    for (let facing = start; facing < end; facing++) {
                        const c = document.createElement("canvas");
                        const scale = Math.min(1, 56 / Math.max(width, height));
                        c.width = Math.round(width * scale);
                        c.height = Math.round(height * scale);
                        drawUnitWithTurret(c.getContext("2d"), id, sprite, state.anim, facing, 0, tintHex, { scale });
                        row.appendChild(c);
                    }
                    list.appendChild(row);
                }
            }
            root.appendChild(list);
            return;
        }

        const isSil = state.view === "silhouette";
        const grid = document.createElement("div");
        grid.className = "rv-grid";
        for (const [role, id, sprite] of sprites) {
            const card = document.createElement("div");
            card.className = `rv-card${isSil ? " silhouette" : ""}`;
            const head = document.createElement("div");
            head.className = "rv-card-head";
            head.innerHTML = `<span>${id}</span><span>${sprite.size[0]}×${sprite.size[1]} · ${sprite.facings}f</span>`;
            card.appendChild(head);

            const row = document.createElement("div");
            row.className = "rv-row";
            const box = document.createElement("div");
            box.className = "rv-sprite-box";

            const ds = sprite.displayScale || 1;
            const gw = Math.round(sprite.size[0] * ds);
            const gh = Math.round(sprite.size[1] * ds);

            // 100% game scale (facing 3 = front-right 3/4 view for strongest silhouette read)
            const c100 = document.createElement("canvas");
            c100.width = gw;
            c100.height = gh;
            drawUnitWithTurret(c100.getContext("2d"), id, sprite, state.anim, 3, 0, tintHex, { silhouette: isSil, scale: ds });
            box.appendChild(c100);

            // 50% game scale
            const c50 = document.createElement("canvas");
            c50.width = Math.round(gw * 0.5);
            c50.height = Math.round(gh * 0.5);
            drawUnitWithTurret(c50.getContext("2d"), id, sprite, state.anim, 3, 0, tintHex, { silhouette: isSil, scale: ds * 0.5 });
            box.appendChild(c50);

            row.appendChild(box);
            const cameo = manifest.sprites[`cameo-${id}`];
            if (cameo && !isSil) {
                const cc = document.createElement("canvas");
                cc.width = 72;
                cc.height = 54;
                cc.className = "rv-cameo";
                drawCompositeFrame(cc.getContext("2d"), manifest, pages, cameo, "idle", 0, 0, tintHex, { scale: 0.5 });
                row.appendChild(cc);
            }
            void role;
            card.appendChild(row);
            grid.appendChild(card);
        }
        root.appendChild(grid);
    };

    render();
}
