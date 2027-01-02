/**
 * GV18 — Isolated QA showcase renderer for `?debug=roster&view=grass-fire`.
 * Keeps `src/dev/rosterViewer.js` minimal to avoid merge conflicts with parallel art PRs.
 */

import { BIOME_COLORS } from "../theme/colors.js";
import {
    GRASS_FIRE_BEATER_ANIMS,
    GRASS_FIRE_CORNERS,
    GRASS_FIRE_ENDS,
    GRASS_FIRE_FUELS,
    GRASS_FIRE_FUEL_PROFILES,
    GRASS_FIRE_FX_ANIMS,
    GRASS_FIRE_LIGHT_FRAMES,
    GRASS_FIRE_LOOP_FRAMES,
    GRASS_FIRE_STAGE_ANIMS,
    GRASS_FIRE_VERSIONS,
    GRASS_FIRE_WIND_DIRS
} from "../data/grassFireCatalog.js";

export function hasGrassFireSprites(manifest) {
    return Boolean(
        manifest?.sprites?.["n-grass-fire-grass"]
        && manifest?.sprites?.["n-grass-fire-brush"]
        && manifest?.sprites?.["n-grass-fire-wheat"]
        && manifest?.sprites?.["n-grass-fire-fx"]
        && manifest?.sprites?.["n-grass-fire-light"]
        && manifest?.sprites?.["n-grass-fire-beater"]
    );
}

/**
 * Render the GV18 Grass Fire showcase into `root`.
 * Returns a cleanup callback that cancels any active animation frame.
 */
export function renderGrassFireView({
    root,
    manifest,
    pages,
    params,
    state,
    mkGroup,
    drawCompositeFrame,
    tintHex,
    rerender
}) {
    if (!state.gfFuel) {
        const f = params.get("fuel");
        state.gfFuel = ["all", ...GRASS_FIRE_FUELS].includes(f) ? f : "all";
    }
    if (state.gfNight === undefined) {
        state.gfNight = params.get("night") === "1" || params.get("tod") === "night";
    }
    if (!state.gfGround) {
        const g = params.get("ground");
        state.gfGround = ["temperate", "desert", "winter", "dark"].includes(g) ? g : "temperate";
    }
    if (!state.gfPage) {
        const p = params.get("page");
        state.gfPage = ["all", "fronts", "stages", "suppression"].includes(p) ? p : "all";
    }

    const ctrlBar = document.createElement("div");
    ctrlBar.className = "rv-bar";
    ctrlBar.style.marginTop = "-6px";
    ctrlBar.appendChild(mkGroup(
        "Fuel",
        [["all", "All 3"], ["grass", "Grass"], ["brush", "Dry Brush"], ["wheat", "Ripe Wheat"]],
        state.gfFuel,
        (k) => { state.gfFuel = k; rerender(); }
    ));
    ctrlBar.appendChild(mkGroup(
        "Ground",
        [["temperate", "Grass"], ["desert", "Sand"], ["winter", "Snow"], ["dark", "Dark"]],
        state.gfGround,
        (k) => { state.gfGround = k; rerender(); }
    ));
    ctrlBar.appendChild(mkGroup(
        "Light",
        [[false, "Day"], [true, "Night + Firelight"]],
        state.gfNight,
        (k) => { state.gfNight = k; rerender(); }
    ));
    ctrlBar.appendChild(mkGroup(
        "Section",
        [["all", "Overview"], ["stages", "Stages"], ["fronts", "Wind & Joins"], ["suppression", "Smoke & Stop"]],
        state.gfPage,
        (k) => { state.gfPage = k; rerender(); }
    ));
    root.appendChild(ctrlBar);

    const groundHex = state.gfGround === "dark" ? "#1c211d" : BIOME_COLORS[state.gfGround].ground;
    const isNight = Boolean(state.gfNight);
    const activeFuels = state.gfFuel === "all" ? GRASS_FIRE_FUELS : [state.gfFuel];
    const leadFuel = state.gfFuel === "all" ? "grass" : state.gfFuel;

    const fxSp = manifest.sprites["n-grass-fire-fx"];
    const lightSp = manifest.sprites["n-grass-fire-light"];
    const beaterSp = manifest.sprites["n-grass-fire-beater"];

    const drawGroundBg = (ctx, w, h) => {
        ctx.fillStyle = groundHex;
        ctx.fillRect(0, 0, w, h);
        // Subtle organic matte speckles so seamless blending & smoke transparency read cleanly
        ctx.fillStyle = "rgba(0,0,0,0.08)";
        for (let i = 0; i < Math.floor((w * h) / 700); i++) {
            const hx = Math.sin(i * 12.9898) * 43758.5453;
            const hy = Math.sin(i * 78.233 + 1.3) * 43758.5453;
            const rx = (hx - Math.floor(hx)) * w;
            const ry = (hy - Math.floor(hy)) * h;
            ctx.fillRect(rx, ry, 3, 2);
        }
        if (isNight) {
            ctx.fillStyle = "rgba(10, 14, 24, 0.62)";
            ctx.fillRect(0, 0, w, h);
        }
    };

    const drawFirelight = (ctx, anim, tick, cx, cy, scale = 1.15) => {
        if (!isNight || !lightSp) return;
        const lf = Math.floor(tick / 8) % GRASS_FIRE_LIGHT_FRAMES;
        const sz = 64 * scale;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        drawCompositeFrame(ctx, manifest, pages, lightSp, anim, 0, lf, tintHex, {
            dx: cx - sz * 0.5,
            dy: cy - sz * 0.5,
            scale
        });
        ctx.restore();
    };

    const wrap = document.createElement("div");
    wrap.style.cssText = "display:flex;flex-direction:column;gap:5px;";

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

    // 1. Three Fuels — 4 Seamless Joined Versions + Ignition/Lifecycle Stages
    if (state.gfPage === "all" || state.gfPage === "stages") {
        addHead(
            "1. Grass, Dry Brush & Ripe Wheat — 4 Seamless Versions (2×2 Join) & Fire Stages",
            "Separate silhouettes & heights (DS22) · v1–v4 tile with zero seam · spark → small fire → tuft flare → embers → last smoke"
        );
        const fuelGrid = document.createElement("div");
        fuelGrid.style.cssText = `display:grid;grid-template-columns:repeat(${activeFuels.length}, minmax(0, 1fr));gap:8px;`;
        for (const fuelId of activeFuels) {
            const prof = GRASS_FIRE_FUEL_PROFILES[fuelId];
            const sp = manifest.sprites[prof.spriteId];
            const card = document.createElement("div");
            card.className = "rv-card";
            card.style.padding = "5px 7px";
            const head = document.createElement("div");
            head.className = "rv-card-head";
            head.innerHTML = `<span>${prof.label} · v1–v4 join</span><span>${prof.shortLabel}</span>`;
            card.appendChild(head);

            const can = document.createElement("canvas");
            const stageW = GRASS_FIRE_STAGE_ANIMS.length * 48;
            can.width = 96 + 8 + stageW;
            can.height = 96;
            can.style.cssText = "width:100%;height:auto;border:1px solid #3b443c;border-radius:2px;display:block;";

            const paintFuel = (tick) => {
                const ctx = can.getContext("2d");
                drawGroundBg(ctx, can.width, can.height);
                const lf = Math.floor(tick / 8) % GRASS_FIRE_LOOP_FRAMES;
                const sf = Math.floor(tick / 10) % 6;

                // 2x2 seamless join of v1, v2, v3, v4
                GRASS_FIRE_VERSIONS.forEach((v, idx) => {
                    const tx = (idx % 2) * 48;
                    const ty = Math.floor(idx / 2) * 48;
                    drawFirelight(ctx, prof.nightLightAnim, tick + idx * 3, tx + 24, ty + 24, 1.05);
                    drawCompositeFrame(ctx, manifest, pages, sp, v, 0, lf, tintHex, { dx: tx, dy: ty, scale: 1 });
                });

                // Divider
                ctx.fillStyle = "#394238";
                ctx.fillRect(99, 0, 2, can.height);

                // 5 lifecycle stages
                const stageShort = {
                    "spark-smoulder": "spark",
                    "small-fire": "small",
                    "tuft-flare": "flare",
                    "dying-embers": "embers",
                    "last-smoke": "smoke"
                };
                GRASS_FIRE_STAGE_ANIMS.forEach((st, idx) => {
                    const dx = 104 + idx * 48;
                    const isLit = st.name !== "last-smoke";
                    if (isLit) drawFirelight(ctx, st.name === "tuft-flare" ? "night-flare" : prof.nightLightAnim, tick + idx * 4, dx + 24, 52, st.name === "dying-embers" ? 0.78 : 1.0);
                    drawCompositeFrame(ctx, manifest, pages, sp, st.name, 0, sf, tintHex, { dx, dy: 14, scale: 1 });
                    ctx.fillStyle = "#f2efe6";
                    ctx.font = "9px monospace";
                    ctx.textAlign = "center";
                    ctx.fillText(stageShort[st.name] || st.name, dx + 24, 88);
                    ctx.textAlign = "left";
                });
            };
            paintFuel(0);
            livePainters.push(paintFuel);
            card.appendChild(can);
            fuelGrid.appendChild(card);
        }
        wrap.appendChild(fuelGrid);
    }

    // 2. 8-Direction Wind-Leaning Fronts + Joined Corners & Ends
    if (state.gfPage === "all" || state.gfPage === "fronts") {
        const prof = GRASS_FIRE_FUEL_PROFILES[leadFuel];
        const sp = manifest.sprites[prof.spriteId];
        addHead(
            `2. 8-Direction Wind-Leaning Fronts, Corners & Ends — ${prof.label}`,
            "Arrows show wind vector · orthogonal fronts join corner-nw/ne/se/sw and taper into end-n/e/s/w"
        );
        const row2 = document.createElement("div");
        row2.style.cssText = "display:grid;grid-template-columns:1.55fr 1fr;gap:8px;";

        // Left: 8 wind directions strip
        const windCard = document.createElement("div");
        windCard.className = "rv-card";
        windCard.style.padding = "5px 7px";
        const wh = document.createElement("div");
        wh.className = "rv-card-head";
        wh.textContent = "Running Fronts — 8 Wind Directions";
        windCard.appendChild(wh);

        const wc = document.createElement("canvas");
        wc.width = 8 * 68;
        wc.height = 84;
        wc.style.cssText = "width:100%;height:auto;border:1px solid #3b443c;border-radius:2px;display:block;";
        const paintWind = (tick) => {
            const ctx = wc.getContext("2d");
            drawGroundBg(ctx, wc.width, wc.height);
            const lf = Math.floor(tick / 7) % GRASS_FIRE_LOOP_FRAMES;
            GRASS_FIRE_WIND_DIRS.forEach((d, idx) => {
                const cx = idx * 68 + 34;
                const cy = 36;
                drawFirelight(ctx, "night-front", tick + idx * 2, cx, cy, 1.0);
                drawCompositeFrame(ctx, manifest, pages, sp, `front-${d.id}`, 0, lf, tintHex, { dx: cx - 24, dy: cy - 24, scale: 1 });
                // Draw subtle wind arrow beneath
                const ax = cx;
                const ay = 70;
                ctx.strokeStyle = "#f5b447";
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.moveTo(ax - d.wx * 8, ay - d.wy * 6);
                ctx.lineTo(ax + d.wx * 8, ay + d.wy * 6);
                ctx.stroke();
                ctx.fillStyle = "#f5b447";
                ctx.beginPath();
                ctx.arc(ax + d.wx * 8, ay + d.wy * 6, 1.8, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = "#f2efe6";
                ctx.font = "bold 10px monospace";
                ctx.fillText(d.label, cx - 29, 74);
            });
        };
        paintWind(0);
        livePainters.push(paintWind);
        windCard.appendChild(wc);
        row2.appendChild(windCard);

        // Right: Assembled corner/end fire box + labeled corners & ends
        const joinCard = document.createElement("div");
        joinCard.className = "rv-card";
        joinCard.style.padding = "5px 7px";
        const jh = document.createElement("div");
        jh.className = "rv-card-head";
        jh.textContent = "Joined Corners & Ends (48×48 grid)";
        joinCard.appendChild(jh);

        const jc = document.createElement("canvas");
        jc.width = 48 * 7 + 22;
        jc.height = 122;
        jc.style.cssText = "width:100%;height:auto;border:1px solid #3b443c;border-radius:2px;display:block;";
        const paintJoin = (tick) => {
            const ctx = jc.getContext("2d");
            drawGroundBg(ctx, jc.width, jc.height);
            const lf = Math.floor(tick / 8) % GRASS_FIRE_LOOP_FRAMES;
            // Assembled closed burning rectangle (corners + horizontal cardinal fronts!)
            const layout = [
                [0, 0, "corner-nw"], [1, 0, "front-n"], [2, 0, "corner-ne"],
                [0, 1, "corner-sw"], [1, 1, "front-s"], [2, 1, "corner-se"]
            ];
            for (const [gx, gy, anim] of layout) {
                const dx = 4 + gx * 48;
                const dy = 12 + gy * 48;
                drawFirelight(ctx, "night-front", tick + gx + gy, dx + 24, dy + 24, 0.95);
                drawCompositeFrame(ctx, manifest, pages, sp, anim, 0, lf, tintHex, { dx, dy, scale: 1 });
            }
            // Divider
            ctx.fillStyle = "#394238";
            ctx.fillRect(154, 4, 2, jc.height - 8);
            // Individual corners & ends reference strip on right (labels beneath each cell)
            const refs = [...GRASS_FIRE_CORNERS.map((c) => `corner-${c}`), ...GRASS_FIRE_ENDS.map((e) => `end-${e}`)];
            refs.forEach((anim, i) => {
                const col = i % 4;
                const row = Math.floor(i / 4);
                const dx = 162 + col * 48;
                const dy = 4 + row * 59;
                drawFirelight(ctx, "night-low", tick + i, dx + 24, dy + 24, 0.72);
                drawCompositeFrame(ctx, manifest, pages, sp, anim, 0, lf, tintHex, { dx, dy, scale: 1 });
                ctx.fillStyle = "#f2efe6";
                ctx.font = "8px monospace";
                ctx.textAlign = "center";
                ctx.fillText(anim.replace("corner-", "c·").replace("end-", "e·"), dx + 24, dy + 56);
                ctx.textAlign = "left";
            });
        };
        paintJoin(0);
        livePainters.push(paintJoin);
        joinCard.appendChild(jc);
        row2.appendChild(joinCard);
        wrap.appendChild(row2);
    }

    // 3. Low White-Grey Smoke, Glowing Airborne Bits, Night Firelight & Suppression
    if (state.gfPage === "all" || state.gfPage === "suppression") {
        addHead(
            "3. Low White-Grey Smoke, Glowing Bits, Night Firelight & Suppression",
            "DS16 smoke ≤58% alpha · warm amber night firelight (no blue/violet) · 1950s soldiers beating out, foam & rain+steam"
        );
        const supGrid = document.createElement("div");
        supGrid.style.cssText = "display:grid;grid-template-columns:1.25fr 1fr 0.85fr;gap:8px;";

        // Card A: FX (smoke-low, smoke-thin, embers-air, foam, rain-steam)
        const fxCard = document.createElement("div");
        fxCard.className = "rv-card";
        fxCard.style.padding = "5px 7px";
        const fh = document.createElement("div");
        fh.className = "rv-card-head";
        fh.textContent = "Atmosphere & Suppression (n-grass-fire-fx)";
        fxCard.appendChild(fh);
        const fc = document.createElement("canvas");
        fc.width = GRASS_FIRE_FX_ANIMS.length * 76;
        fc.height = 84;
        fc.style.cssText = "width:100%;height:auto;border:1px solid #3b443c;border-radius:2px;display:block;";
        const paintFx = (tick) => {
            const ctx = fc.getContext("2d");
            drawGroundBg(ctx, fc.width, fc.height);
            const f = Math.floor(tick / 8) % 6;
            GRASS_FIRE_FX_ANIMS.forEach((an, idx) => {
                const cx = idx * 76 + 38;
                if (an.name === "embers-air") {
                    drawFirelight(ctx, "night-low", tick + idx, cx, 36, 0.85);
                }
                drawCompositeFrame(ctx, manifest, pages, fxSp, an.name, 0, f, tintHex, { dx: cx - 24, dy: 8, scale: 1 });
                ctx.fillStyle = "#f2efe6";
                ctx.font = "9px monospace";
                ctx.textAlign = "center";
                ctx.fillText(an.name, cx, 74);
                ctx.textAlign = "left";
            });
        };
        paintFx(0);
        livePainters.push(paintFx);
        fxCard.appendChild(fc);
        supGrid.appendChild(fxCard);

        // Card B: Soldiers beating it out (1950s period gear)
        const btCard = document.createElement("div");
        btCard.className = "rv-card";
        btCard.style.padding = "5px 7px";
        const bh = document.createElement("div");
        bh.className = "rv-card-head";
        bh.textContent = "Soldiers Beating Fire (n-grass-fire-beater)";
        btCard.appendChild(bh);
        const bc = document.createElement("canvas");
        bc.width = GRASS_FIRE_BEATER_ANIMS.length * 88;
        bc.height = 84;
        bc.style.cssText = "width:100%;height:auto;border:1px solid #3b443c;border-radius:2px;display:block;";
        const paintBeaters = (tick) => {
            const ctx = bc.getContext("2d");
            drawGroundBg(ctx, bc.width, bc.height);
            const f = Math.floor(tick / 7) % 6;
            GRASS_FIRE_BEATER_ANIMS.forEach((an, idx) => {
                const cx = idx * 88 + 44;
                drawFirelight(ctx, "night-low", tick + idx, cx + 8, 42, 0.78);
                drawCompositeFrame(ctx, manifest, pages, beaterSp, an.name, 0, f, tintHex, { dx: cx - 24, dy: 8, scale: 1 });
                ctx.fillStyle = "#f2efe6";
                ctx.font = "9px monospace";
                ctx.textAlign = "center";
                ctx.fillText(an.name.replace("beat-", ""), cx, 74);
                ctx.textAlign = "left";
            });
        };
        paintBeaters(0);
        livePainters.push(paintBeaters);
        btCard.appendChild(bc);
        supGrid.appendChild(btCard);

        // Card C: Always-dark Night Firelight comparison (low / front / flare)
        const ltCard = document.createElement("div");
        ltCard.className = "rv-card";
        ltCard.style.padding = "5px 7px";
        const lh = document.createElement("div");
        lh.className = "rv-card-head";
        lh.textContent = "Night Firelight Pools";
        ltCard.appendChild(lh);
        const lc = document.createElement("canvas");
        lc.width = 216;
        lc.height = 84;
        lc.style.cssText = "width:100%;height:auto;border:1px solid #3b443c;border-radius:2px;display:block;";
        const paintNight = (tick) => {
            const ctx = lc.getContext("2d");
            ctx.fillStyle = "#101620";
            ctx.fillRect(0, 0, lc.width, lc.height);
            const lf = Math.floor(tick / 8) % GRASS_FIRE_LIGHT_FRAMES;
            const ff = Math.floor(tick / 7) % GRASS_FIRE_LOOP_FRAMES;
            const specs = [
                ["night-low", "n-grass-fire-grass", "small-fire", "low"],
                ["night-front", "n-grass-fire-brush", "v1", "bed"],
                ["night-flare", "n-grass-fire-wheat", "tuft-flare", "flare"]
            ];
            specs.forEach(([lAnim, fId, fAnim, lbl], idx) => {
                const cx = 36 + idx * 72;
                const cy = 36;
                ctx.save();
                ctx.globalCompositeOperation = "lighter";
                drawCompositeFrame(ctx, manifest, pages, lightSp, lAnim, 0, lf, tintHex, { dx: cx - 32, dy: cy - 32, scale: 1 });
                ctx.restore();
                const fSp = manifest.sprites[fId];
                if (fSp) drawCompositeFrame(ctx, manifest, pages, fSp, fAnim, 0, ff, tintHex, { dx: cx - 24, dy: cy - 24, scale: 1 });
                ctx.fillStyle = "#f2efe6";
                ctx.font = "9px monospace";
                ctx.textAlign = "center";
                ctx.fillText(lbl, cx, 74);
                ctx.textAlign = "left";
            });
        };
        paintNight(0);
        livePainters.push(paintNight);
        ltCard.appendChild(lc);
        supGrid.appendChild(ltCard);

        wrap.appendChild(supGrid);
    }

    root.appendChild(wrap);

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (reducedMotion) return () => {};
    let rafId = null;
    let tick = 0;
    const step = () => {
        tick++;
        if (tick % 3 === 0) livePainters.forEach((fn) => fn(tick));
        rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => {
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
    };
}
