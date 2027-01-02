/**
 * Isolated `?debug=roster&view=flood` QA viewer module for GV73.
 * Keeps `src/dev/rosterViewer.js` diff down to a minimal 1-tab hook so parallel
 * artwork PRs merge cleanly.
 */

import {
    FLOOD_BUILDING_STATES,
    FLOOD_CLIMATES,
    FLOOD_DEBRIS_ITEMS,
    FLOOD_DEPTHS,
    FLOOD_DEPTH_CONFIGS,
    FLOOD_DIKE_STATES,
    FLOOD_DIRECTIONS,
    FLOOD_DRAIN_STATES,
    FLOOD_RIPPLE_OBSTACLES,
    FLOOD_RIVER_STEPS,
    FLOOD_ROOF_WAVERS,
    FLOOD_TIMES_OF_DAY,
    FLOOD_WAVE_DIRECTIONS,
    GV73_SPRITE_IDS,
    getFloodTint
} from "../data/floodCatalog.js";

export function hasFloodSprites(manifest) {
    return GV73_SPRITE_IDS.every((id) => Boolean(manifest?.sprites?.[id]));
}

function drawSpriteFrame(ctx, manifest, pages, sprite, animName, frameIdx, { dx = 0, dy = 0, dw, dh, tint = null, tintAlpha = 0 } = {}) {
    const anim = sprite?.animations?.[animName];
    if (!anim) return;
    const list = anim.frames?.[0] || [];
    if (!list.length) return;
    const fIdx = ((frameIdx % list.length) + list.length) % list.length;
    const [bp, bx, by, bw, bh, box, boy] = manifest.frames[list[fIdx]];
    const [sw, sh] = sprite.size;
    const outW = dw ?? sw;
    const outH = dh ?? sh;

    if (!tint || tint === "#FFFFFF" || tintAlpha <= 0) {
        const sx = outW / sw;
        const sy = outH / sh;
        ctx.drawImage(pages[bp], bx, by, bw, bh, dx + box * sx, dy + boy * sy, bw * sx, bh * sy);
        return;
    }

    const tmp = document.createElement("canvas");
    tmp.width = sw;
    tmp.height = sh;
    const tctx = tmp.getContext("2d");
    tctx.drawImage(pages[bp], bx, by, bw, bh, box, boy, bw, bh);
    tctx.globalCompositeOperation = "multiply";
    tctx.fillStyle = tint;
    tctx.fillRect(0, 0, sw, sh);
    tctx.globalCompositeOperation = "destination-in";
    tctx.drawImage(pages[bp], bx, by, bw, bh, box, boy, bw, bh);
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.drawImage(tmp, dx, dy, outW, outH);
    ctx.restore();
}

function applyAmbient(ctx, w, h, tokens) {
    if (tokens.ambientAlpha <= 0.001) return;
    ctx.save();
    ctx.fillStyle = tokens.ambientOverlay;
    ctx.globalAlpha = tokens.ambientAlpha;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
}

function makeSection(title, summary) {
    const sec = document.createElement("div");
    sec.style.cssText = "display:flex;flex-direction:column;gap:5px;";
    const head = document.createElement("div");
    head.style.cssText = "display:flex;align-items:baseline;justify-content:space-between;border-bottom:1px solid #394238;padding-bottom:2px;";
    head.innerHTML = `<span style="font-family:'Barlow Condensed',sans-serif;font-size:15px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:#f5b447;">${title}</span><span style="font-family:'IBM Plex Mono',monospace;font-size:10px;color:#b7b8aa;">${summary}</span>`;
    sec.appendChild(head);
    return sec;
}

function makeTileCard(label, canvas, subLabel = "") {
    const card = document.createElement("div");
    card.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:2px;font-family:'IBM Plex Mono',monospace;font-size:10px;color:#d8d9ce;";
    canvas.style.cssText = "border:1px solid #3b443c;border-radius:2px;display:block;image-rendering:auto;";
    card.appendChild(canvas);
    const cap = document.createElement("span");
    cap.textContent = subLabel ? `${label} · ${subLabel}` : label;
    card.appendChild(cap);
    return card;
}

function drawTankSilhouette(ctx, cx, cy) {
    ctx.save();
    ctx.translate(cx, cy);
    // Tracks
    ctx.fillStyle = "#262925";
    ctx.fillRect(-14, -9, 28, 5);
    ctx.fillRect(-14, 4, 28, 5);
    // Olive 1950s hull + P1 Signal Blue team stripe
    ctx.fillStyle = "#5B644A";
    ctx.fillRect(-12, -6, 24, 12);
    ctx.fillStyle = "#2E86DE";
    ctx.fillRect(-10, -5, 4, 10);
    // Turret & barrel
    ctx.fillStyle = "#485139";
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(4, -1.5, 13, 3);
    ctx.restore();
}

function drawObstacleSilhouette(ctx, kind, cx, cy) {
    ctx.save();
    ctx.fillStyle = kind === "wall" ? "#6C6A64" : kind === "tree" ? "#3B4F32" : "#5B644A";
    ctx.strokeStyle = "#141412";
    ctx.lineWidth = 1.1;
    if (kind === "wall") {
        ctx.fillRect(6, cy - 11, 52, 8);
        ctx.strokeRect(6, cy - 11, 52, 8);
    } else if (kind === "tree") {
        ctx.fillStyle = "#4E3622";
        ctx.beginPath();
        ctx.arc(cx - 4, cy, 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    } else {
        ctx.fillRect(cx - 14, cy - 7, 24, 14);
        ctx.strokeRect(cx - 14, cy - 7, 24, 14);
        ctx.fillStyle = "#2E86DE";
        ctx.fillRect(cx - 12, cy - 6, 4, 12);
    }
    ctx.restore();
}

/**
 * Render the GV73 Flood QA gallery into `root`. Returns a cleanup function.
 */
export function renderFloodViewer({ root, state, manifest, pages, mkGroup, urlParams, onRerender }) {
    if (!state.floodClimate) {
        const pClim = urlParams.get("climate");
        state.floodClimate = FLOOD_CLIMATES.includes(pClim) ? pClim : "temperate";
    }
    if (!state.floodTod) {
        const pTod = urlParams.get("tod");
        state.floodTod = FLOOD_TIMES_OF_DAY.includes(pTod) ? pTod : "day";
    }
    if (!state.floodPage) {
        const pPage = urlParams.get("page");
        state.floodPage = ["all", "water", "props", "structures"].includes(pPage) ? pPage : "all";
    }
    if (state.floodPaused === undefined) {
        state.floodPaused = urlParams.get("pause") === "1";
    }

    const tokens = getFloodTint(state.floodClimate, state.floodTod);
    const ctrlBar = document.createElement("div");
    ctrlBar.className = "rv-bar";
    ctrlBar.style.marginTop = "-6px";
    ctrlBar.appendChild(mkGroup(
        "Climate",
        [["temperate", "Temperate"], ["desert", "Desert"], ["winter", "Winter"]],
        state.floodClimate,
        (k) => { state.floodClimate = k; onRerender(); }
    ));
    ctrlBar.appendChild(mkGroup(
        "Time",
        [["day", "Day"], ["night", "Night"]],
        state.floodTod,
        (k) => { state.floodTod = k; onRerender(); }
    ));
    ctrlBar.appendChild(mkGroup(
        "Page",
        [["all", "All"], ["water", "Water & River"], ["props", "Debris & Roofs"], ["structures", "Buildings & Dikes"]],
        state.floodPage,
        (k) => { state.floodPage = k; onRerender(); }
    ));
    ctrlBar.appendChild(mkGroup(
        "Playback",
        [[false, "Play"], [true, "Freeze"]],
        state.floodPaused,
        (k) => { state.floodPaused = k; onRerender(); }
    ));
    root.appendChild(ctrlBar);

    const wrap = document.createElement("div");
    wrap.style.cssText = "display:flex;flex-direction:column;gap:8px;padding-bottom:12px;";
    const animated = [];

    const spWater = manifest.sprites["n-flood-water"];
    const spEdge = manifest.sprites["n-flood-edge"];
    const spRipples = manifest.sprites["n-flood-ripples"];
    const spRiver = manifest.sprites["n-flood-river"];
    const spWave = manifest.sprites["n-flood-wavefront"];
    const spDebris = manifest.sprites["n-flood-debris"];
    const spDrain = manifest.sprites["n-flood-drain"];
    const spRoofs = manifest.sprites["n-flood-roof-wavers"];
    const spBldg = manifest.sprites["n-flood-building"];
    const spDike = manifest.sprites["n-flood-dike"];

    const drawAll = (frameTick) => {
        for (const draw of animated) draw(frameTick);
    };

    const showWater = state.floodPage === "all" || state.floodPage === "water";
    const showProps = state.floodPage === "all" || state.floodPage === "props";
    const showStructures = state.floodPage === "all" || state.floodPage === "structures";

    const waterTintArg = tokens.waterTint;
    const waterTintAlpha = waterTintArg === "#FFFFFF" ? 0 : 1;

    if (showWater) {
        const sec = makeSection(
            `Flood Water, Soft Edges & Wave Front (${tokens.climate} · ${tokens.timeOfDay})`,
            "3 depths <= 0.65 alpha (tank stays readable) · 8 flow directions · Wang soft edges · 4-step river"
        );
        const topRow = document.createElement("div");
        topRow.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit, minmax(300px, 1fr));gap:8px;";

        // Card 1: 3 Depths over climate ground + tank readability check + Soft-edge Wang island
        const cDepth = document.createElement("div");
        cDepth.className = "rv-card";
        cDepth.style.padding = "6px 8px";
        cDepth.innerHTML = "<div class=\"rv-card-head\"><span>3 Depths &amp; Soft Edge</span><span>α <= 0.65 · unit readable</span></div>";
        const dRow = document.createElement("div");
        dRow.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;align-items:center;";
        for (const depth of FLOOD_DEPTHS) {
            const cfg = FLOOD_DEPTH_CONFIGS[depth];
            const cv = document.createElement("canvas");
            cv.width = 72;
            cv.height = 72;
            const ctx = cv.getContext("2d");
            animated.push((f) => {
                ctx.fillStyle = tokens.bgHex;
                ctx.fillRect(0, 0, 72, 72);
                drawTankSilhouette(ctx, 36, 36);
                drawSpriteFrame(ctx, manifest, pages, spWater, `${depth}-e`, f, { dw: 72, dh: 72, tint: waterTintArg, tintAlpha: waterTintAlpha });
                applyAmbient(ctx, 72, 72, tokens);
            });
            dRow.appendChild(makeTileCard(cfg.label.split(" ")[0], cv, `${Math.round(cfg.maxAlpha * 100)}%`));
        }
        // 2x2 Wang soft edge flood pool preview (m4, m8, m2, m1 -> Wait: TL*1+TR*2+BR*4+BL*8)
        const cvPool = document.createElement("canvas");
        cvPool.width = 96;
        cvPool.height = 96;
        const pCtx = cvPool.getContext("2d");
        const poolMasks = [
            ["m4", 0, 0], ["m8", 48, 0],
            ["m2", 0, 48], ["m1", 48, 48]
        ];
        animated.push((f) => {
            pCtx.fillStyle = tokens.bgHex;
            pCtx.fillRect(0, 0, 96, 96);
            for (const [mName, ox, oy] of poolMasks) {
                drawSpriteFrame(pCtx, manifest, pages, spEdge, mName, f, { dx: ox, dy: oy, dw: 48, dh: 48, tint: waterTintArg, tintAlpha: waterTintAlpha });
            }
            applyAmbient(pCtx, 96, 96, tokens);
        });
        dRow.appendChild(makeTileCard("Soft Edge", cvPool, "Wang"));
        cDepth.appendChild(dRow);
        topRow.appendChild(cDepth);

        // Card 2: 8 Flow Directions compass strip
        const cDirs = document.createElement("div");
        cDirs.className = "rv-card";
        cDirs.style.padding = "6px 8px";
        cDirs.innerHTML = "<div class=\"rv-card-head\"><span>8 Flow Directions</span><span>seamless periodic loop</span></div>";
        const dirRow = document.createElement("div");
        dirRow.style.cssText = "display:grid;grid-template-columns:repeat(4, minmax(0, 1fr));gap:5px;";
        for (const dir of FLOOD_DIRECTIONS) {
            const cv = document.createElement("canvas");
            cv.width = 56;
            cv.height = 56;
            const ctx = cv.getContext("2d");
            animated.push((f) => {
                ctx.fillStyle = tokens.bgHex;
                ctx.fillRect(0, 0, 56, 56);
                drawSpriteFrame(ctx, manifest, pages, spWater, `mid-${dir.id}`, f, { dw: 56, dh: 56, tint: waterTintArg, tintAlpha: waterTintAlpha });
                applyAmbient(ctx, 56, 56, tokens);
            });
            dirRow.appendChild(makeTileCard(dir.label, cv));
        }
        cDirs.appendChild(dirRow);
        topRow.appendChild(cDirs);

        // Card 3: Obstacle Ripples & Wave Front
        const cRip = document.createElement("div");
        cRip.className = "rv-card";
        cRip.style.padding = "6px 8px";
        cRip.innerHTML = "<div class=\"rv-card-head\" style=\"gap:8px;\"><span>Obstacle Ripples &amp; Bore Front</span><span>wall · tree · vehicle · 4 dirs</span></div>";
        const rRow = document.createElement("div");
        rRow.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;align-items:center;";
        for (const obs of FLOOD_RIPPLE_OBSTACLES) {
            const cv = document.createElement("canvas");
            cv.width = 76;
            cv.height = 58;
            const ctx = cv.getContext("2d");
            animated.push((f) => {
                ctx.fillStyle = tokens.bgHex;
                ctx.fillRect(0, 0, 76, 58);
                drawSpriteFrame(ctx, manifest, pages, spWater, "mid-e", f, { dw: 76, dh: 58, tint: waterTintArg, tintAlpha: waterTintAlpha });
                drawObstacleSilhouette(ctx, obs, 36, 29);
                drawSpriteFrame(ctx, manifest, pages, spRipples, obs, f, { dw: 76, dh: 58 });
                applyAmbient(ctx, 76, 58, tokens);
            });
            rRow.appendChild(makeTileCard(obs, cv));
        }
        for (const wf of FLOOD_WAVE_DIRECTIONS) {
            const cv = document.createElement("canvas");
            cv.width = 58;
            cv.height = 58;
            const ctx = cv.getContext("2d");
            animated.push((f) => {
                ctx.fillStyle = tokens.bgHex;
                ctx.fillRect(0, 0, 58, 58);
                drawSpriteFrame(ctx, manifest, pages, spWave, wf, f, { dw: 58, dh: 58, tint: waterTintArg, tintAlpha: waterTintAlpha });
                applyAmbient(ctx, 58, 58, tokens);
            });
            rRow.appendChild(makeTileCard(wf.replace("bore-", "wave "), cv));
        }
        cRip.appendChild(rRow);
        topRow.appendChild(cRip);

        sec.appendChild(topRow);

        // Swelling river 4 steps (chained 2-tile strips proving seamless horizontal tiling!)
        const cRiv = document.createElement("div");
        cRiv.className = "rv-card";
        cRiv.style.padding = "6px 8px";
        cRiv.innerHTML = "<div class=\"rv-card-head\"><span>Swelling River (4 Steps, 2× Chained Seamless Strips)</span><span>bank-full → crest → overflow → torrent</span></div>";
        const rivRow = document.createElement("div");
        rivRow.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:8px;";
        const stepLabels = ["1 Bank-full", "2 Crest", "3 Overflow", "4 Torrent"];
        FLOOD_RIVER_STEPS.forEach((stepName, idx) => {
            const cv = document.createElement("canvas");
            cv.width = 160;
            cv.height = 80;
            const ctx = cv.getContext("2d");
            animated.push((f) => {
                ctx.fillStyle = tokens.bgHex;
                ctx.fillRect(0, 0, 160, 80);
                drawSpriteFrame(ctx, manifest, pages, spRiver, stepName, f, { dx: 0, dy: 0, dw: 80, dh: 80, tint: waterTintArg, tintAlpha: waterTintAlpha });
                drawSpriteFrame(ctx, manifest, pages, spRiver, stepName, f, { dx: 80, dy: 0, dw: 80, dh: 80, tint: waterTintArg, tintAlpha: waterTintAlpha });
                applyAmbient(ctx, 160, 80, tokens);
            });
            rivRow.appendChild(makeTileCard(stepLabels[idx], cv));
        });
        cRiv.appendChild(rivRow);
        sec.appendChild(cRiv);
        wrap.appendChild(sec);
    }

    if (showProps) {
        const sec = makeSection(
            "Floating Debris, Spouting Drains & Roof Wavers",
            "5 turning debris items · 3 drain states · 1950s soldiers & townspeople waving (no blood)"
        );
        const grid = document.createElement("div");
        grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit, minmax(300px, 1fr));gap:8px;";

        const cDeb = document.createElement("div");
        cDeb.className = "rv-card";
        cDeb.style.padding = "6px 8px";
        cDeb.innerHTML = "<div class=\"rv-card-head\"><span>Floating &amp; Turning Debris</span><span>6-frame seamless loops</span></div>";
        const dRow = document.createElement("div");
        dRow.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;";
        for (const item of FLOOD_DEBRIS_ITEMS) {
            const cv = document.createElement("canvas");
            cv.width = 76;
            cv.height = 76;
            const ctx = cv.getContext("2d");
            animated.push((f) => {
                ctx.fillStyle = tokens.bgHex;
                ctx.fillRect(0, 0, 76, 76);
                drawSpriteFrame(ctx, manifest, pages, spWater, "mid-e", f, { dw: 76, dh: 76, tint: waterTintArg, tintAlpha: waterTintAlpha });
                drawSpriteFrame(ctx, manifest, pages, spDebris, item, f, { dw: 76, dh: 76 });
                applyAmbient(ctx, 76, 76, tokens);
            });
            dRow.appendChild(makeTileCard(item, cv));
        }
        cDeb.appendChild(dRow);
        grid.appendChild(cDeb);

        const cDr = document.createElement("div");
        cDr.className = "rv-card";
        cDr.style.padding = "6px 8px";
        cDr.innerHTML = "<div class=\"rv-card-head\"><span>Spouting Drains &amp; Culvert</span><span>seep · spout · culvert</span></div>";
        const drRow = document.createElement("div");
        drRow.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;";
        for (const st of FLOOD_DRAIN_STATES) {
            const cv = document.createElement("canvas");
            cv.width = 72;
            cv.height = 72;
            const ctx = cv.getContext("2d");
            animated.push((f) => {
                ctx.fillStyle = tokens.bgHex;
                ctx.fillRect(0, 0, 72, 72);
                drawSpriteFrame(ctx, manifest, pages, spDrain, st, f, { dw: 72, dh: 72 });
                applyAmbient(ctx, 72, 72, tokens);
            });
            drRow.appendChild(makeTileCard(st, cv));
        }
        cDr.appendChild(drRow);
        grid.appendChild(cDr);

        const cRf = document.createElement("div");
        cRf.className = "rv-card";
        cRf.style.padding = "6px 8px";
        cRf.innerHTML = "<div class=\"rv-card-head\"><span>Soldiers &amp; Townspeople on Roofs</span><span>waving · night lantern glow</span></div>";
        const rfRow = document.createElement("div");
        rfRow.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;";
        for (const wf of FLOOD_ROOF_WAVERS) {
            const cv = document.createElement("canvas");
            cv.width = 88;
            cv.height = 88;
            const ctx = cv.getContext("2d");
            animated.push((f) => {
                ctx.fillStyle = tokens.bgHex;
                ctx.fillRect(0, 0, 88, 88);
                drawSpriteFrame(ctx, manifest, pages, spWater, "deep-e", f, { dw: 88, dh: 88, tint: waterTintArg, tintAlpha: waterTintAlpha });
                drawSpriteFrame(ctx, manifest, pages, spRoofs, wf, f, { dw: 88, dh: 88 });
                applyAmbient(ctx, 88, 88, tokens);
                if (wf === "family-lantern" && tokens.lanternAlpha > 0.25) {
                    const g = ctx.createRadialGradient(24, 34, 2, 24, 34, 26);
                    g.addColorStop(0, `rgba(255, 224, 128, ${(tokens.lanternAlpha * 0.72).toFixed(2)})`);
                    g.addColorStop(1, "rgba(255, 190, 72, 0)");
                    ctx.fillStyle = g;
                    ctx.fillRect(0, 0, 88, 88);
                }
            });
            rfRow.appendChild(makeTileCard(wf.replace("-wave", ""), cv));
        }
        cRf.appendChild(rfRow);
        grid.appendChild(cRf);

        sec.appendChild(grid);
        wrap.appendChild(sec);
    }

    if (showStructures) {
        const sec = makeSection(
            "Flooded Buildings, Wet Lines, Mud & Dikes",
            "Standing water, high-water stain, drying mud afterwards & earthen sandbag dikes (seep, break, pour)"
        );
        const grid = document.createElement("div");
        grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit, minmax(360px, 1fr));gap:8px;";

        const cBl = document.createElement("div");
        cBl.className = "rv-card";
        cBl.style.padding = "6px 8px";
        cBl.innerHTML = "<div class=\"rv-card-head\"><span>Buildings in Water, Wet Line &amp; Mud</span><span>overlays + 1950s house examples</span></div>";
        const bRow = document.createElement("div");
        bRow.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;";
        for (const bs of FLOOD_BUILDING_STATES) {
            const cv = document.createElement("canvas");
            cv.width = 86;
            cv.height = 86;
            const ctx = cv.getContext("2d");
            const showFrame = bs === "wet-line" || bs === "mud-after" || bs === "example-mud" ? 1 : 0;
            animated.push((f) => {
                ctx.fillStyle = tokens.bgHex;
                ctx.fillRect(0, 0, 86, 86);
                drawSpriteFrame(ctx, manifest, pages, spBldg, bs, bs === "standing-water" || bs === "example-submerged" ? f : showFrame, { dw: 86, dh: 86 });
                applyAmbient(ctx, 86, 86, tokens);
            });
            bRow.appendChild(makeTileCard(bs.replace("example-", ""), cv));
        }
        cBl.appendChild(bRow);
        grid.appendChild(cBl);

        const cDk = document.createElement("div");
        cDk.className = "rv-card";
        cDk.style.padding = "6px 8px";
        cDk.innerHTML = "<div class=\"rv-card-head\"><span>Sandbag Dikes</span><span>intact · seep · break (6f) · pour</span></div>";
        const dkRow = document.createElement("div");
        dkRow.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;";
        for (const ds of FLOOD_DIKE_STATES) {
            const cv = document.createElement("canvas");
            cv.width = 100;
            cv.height = 80;
            const ctx = cv.getContext("2d");
            animated.push((f) => {
                ctx.fillStyle = tokens.bgHex;
                ctx.fillRect(0, 0, 100, 80);
                drawSpriteFrame(ctx, manifest, pages, spDike, ds, ds === "break" ? (f % 6) : f, { dw: 100, dh: 80 });
                applyAmbient(ctx, 100, 80, tokens);
            });
            dkRow.appendChild(makeTileCard(ds, cv));
        }
        cDk.appendChild(dkRow);
        grid.appendChild(cDk);

        sec.appendChild(grid);
        wrap.appendChild(sec);
    }

    root.appendChild(wrap);

    const startFrame = Math.max(0, Number(urlParams.get("frame") ?? 1) || 0);
    drawAll(startFrame);

    let rafId = null;
    if (!state.floodPaused) {
        const started = performance.now();
        const step = (now) => {
            const tick = Math.floor((now - started) / 140) + startFrame;
            drawAll(tick);
            rafId = requestAnimationFrame(step);
        };
        rafId = requestAnimationFrame(step);
    }

    return () => {
        if (rafId !== null) cancelAnimationFrame(rafId);
    };
}
