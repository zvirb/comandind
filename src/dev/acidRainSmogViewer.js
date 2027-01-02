/**
 * GV81 — Isolated QA showcase renderer for `?debug=roster&view=acid-smog`.
 *
 * Previews all PL06 (acid rain) and PL10 (great smog) moving sprite sheets in:
 *   1. A playable-style scene strip placing animated GV81 props/overlays beside
 *      a real packed tank, soldier, and RA02 tree for scale/lighting/grounding QA.
 *   2. Individual animated cards with stage-strip comparisons for multi-stage
 *      sequences (leaf curl/brown/fall, spreading rust, statue face erosion,
 *      fish turning up, lime water clearing, smog roll-in/thicken/swirl/wind-tear).
 *
 * Keeps `src/dev/rosterViewer.js` diff down to a minimal 1-tab hook.
 */

import { BIOME_COLORS } from "../theme/colors.js";
import {
    GV81_CATEGORIES,
    GV81_SPRITES,
    GV81_SPRITE_IDS,
    getGv81CategorySprites
} from "../data/acidRainSmogCatalog.js";

export function hasAcidRainSmogSprites(manifest) {
    return GV81_SPRITE_IDS.every((id) => Boolean(manifest?.sprites?.[id]));
}

function drawSpriteAt(ctx, manifest, pages, id, animName, frameIdx, { facing = 0, dx = 0, dy = 0, scale = 1, anchorAlign = false } = {}) {
    const sp = manifest?.sprites?.[id];
    if (!sp) return;
    const anim = sp.animations?.[animName] || Object.values(sp.animations || {})[0];
    if (!anim) return;
    const fList = anim.frames?.[Math.min(facing, (anim.frames?.length || 1) - 1)] || anim.frames?.[0] || [];
    if (!fList.length) return;
    const key = fList[((frameIdx % fList.length) + fList.length) % fList.length];
    const entry = manifest.frames[key];
    if (!entry) return;
    const [bp, bx, by, bw, bh, box, boy] = entry;
    const [sw, sh] = sp.size;
    const [ax, ay] = sp.anchor || [0.5, 0.5];
    const ox = anchorAlign ? dx - ax * sw * scale : dx;
    const oy = anchorAlign ? dy - ay * sh * scale : dy;
    ctx.drawImage(pages[bp], bx, by, bw, bh, ox + box * scale, oy + boy * scale, bw * scale, bh * scale);
}

function pickRefId(manifest, candidates) {
    return candidates.find((id) => Boolean(manifest?.sprites?.[id])) || null;
}

function drawSceneGround(ctx, w, h, groundMode, isSmog) {
    const groundHex = groundMode === "dark" ? "#2d352c" : (BIOME_COLORS[groundMode]?.ground || "#5c6848");
    const horizonHex = isSmog
        ? "#5d5232"
        : groundMode === "desert"
            ? "#b49f7b"
            : groundMode === "winter"
                ? "#9eaab2"
                : "#7c8d82";
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.42);
    sky.addColorStop(0, horizonHex);
    sky.addColorStop(1, groundHex);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * 0.42);

    ctx.fillStyle = groundHex;
    ctx.fillRect(0, h * 0.40, w, h * 0.60);

    // Subtle paved road lane across foreground for vehicle/bus/walker staging
    ctx.fillStyle = isSmog ? "#403c34" : "#565650";
    ctx.fillRect(0, h * 0.62, w, h * 0.24);
    ctx.fillStyle = "rgba(215, 208, 178, 0.26)";
    for (let x = 18; x < w; x += 48) {
        ctx.fillRect(x, h * 0.735, 22, 2);
    }

    // Subtle vignette so playable-style scene feels cohesive
    ctx.fillStyle = "rgba(18, 22, 16, 0.14)";
    ctx.fillRect(0, h * 0.86, w, h * 0.14);
}

/**
 * Render the GV81 Acid Rain & Great Smog QA viewer into `root`.
 * Returns a cleanup callback cancelling any active animation frame.
 */
export function renderAcidRainSmogView({
    root,
    manifest,
    pages,
    params,
    state,
    mkGroup,
    rerender
}) {
    if (!state.gv81Tab) {
        const tab = params.get("tab");
        state.gv81Tab = ["all", "acid-rain", "great-smog"].includes(tab) ? tab : "all";
    }
    if (!state.gv81Ground) {
        const g = params.get("ground");
        state.gv81Ground = ["temperate", "desert", "winter", "dark"].includes(g) ? g : "temperate";
    }
    if (state.gv81Playing === undefined) state.gv81Playing = true;
    if (state.gv81Step === undefined) state.gv81Step = 0;

    const ctrlBar = document.createElement("div");
    ctrlBar.className = "rv-bar";
    ctrlBar.style.marginTop = "-6px";
    ctrlBar.appendChild(mkGroup(
        "Section",
        [
            ["all", "All (13)"],
            ["acid-rain", "Acid Rain (PL06 · 9)"],
            ["great-smog", "Great Smog (PL10 · 4)"]
        ],
        state.gv81Tab,
        (k) => { state.gv81Tab = k; rerender(); }
    ));
    ctrlBar.appendChild(mkGroup(
        "Ground",
        [
            ["temperate", "Grass"],
            ["desert", "Sand"],
            ["winter", "Snow"],
            ["dark", "Dark"]
        ],
        state.gv81Ground,
        (k) => { state.gv81Ground = k; rerender(); }
    ));
    ctrlBar.appendChild(mkGroup(
        "Motion",
        [
            ["play", state.gv81Playing ? "Pause" : "Play"],
            ["step", "Next Frame"]
        ],
        state.gv81Playing ? "play" : "step",
        (k) => {
            if (k === "play") state.gv81Playing = !state.gv81Playing;
            else {
                state.gv81Playing = false;
                state.gv81Step = (state.gv81Step + 1) % 240;
            }
            rerender();
        }
    ));
    root.appendChild(ctrlBar);

    // Reference sprites for playable-style scale/lighting context
    const refTankId = pickRefId(manifest, ["a-1950-main-tank", "a-main-tank", "b-1950-main-tank"]);
    const refSoldierId = pickRefId(manifest, ["a-1950-rifle", "a-rifle", "b-1950-rifle"]);
    const refTreeId = pickRefId(manifest, ["n-trees-temperate", "n-tree-damage-temperate"]);

    const container = document.createElement("div");
    container.style.cssText = "display:flex;flex-direction:column;gap:10px;";

    // ── 1. Playable-style Live Diorama Strip ──
    const sceneRow = document.createElement("div");
    sceneRow.style.cssText = state.gv81Tab === "all"
        ? "display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;"
        : "display:grid;grid-template-columns:1fr;gap:10px;";

    const dioramaTargets = [];

    const makeDioramaCard = (kind, title, subtitle) => {
        const card = document.createElement("div");
        card.style.cssText = "background:#1e2421;border:1px solid #485449;border-radius:3px;padding:6px 8px 7px;display:flex;flex-direction:column;gap:4px;";
        const head = document.createElement("div");
        head.style.cssText = "display:flex;justify-content:space-between;align-items:baseline;font-family:'IBM Plex Mono',monospace;font-size:10.5px;color:#f5b447;";
        head.innerHTML = `<strong>${title}</strong><span style="color:#b7b8aa;font-size:9.5px;">${subtitle}</span>`;
        card.appendChild(head);

        const cw = 610;
        const ch = 198;
        const wrap = document.createElement("div");
        wrap.style.cssText = "position:relative;width:100%;";
        const cv = document.createElement("canvas");
        cv.width = cw;
        cv.height = ch;
        cv.style.cssText = "width:100%;height:auto;border-radius:2px;display:block;border:1px solid #2e3631;";
        wrap.appendChild(cv);
        let badgeEl = null;
        if (kind === "smog") {
            badgeEl = document.createElement("span");
            badgeEl.style.cssText = "position:absolute;top:8px;left:8px;padding:2px 7px;background:rgba(18,22,20,0.82);border:1px solid rgba(245,180,71,0.5);border-radius:2px;font-family:'IBM Plex Mono',monospace;font-size:10px;font-weight:700;letter-spacing:0.04em;color:#f5b447;pointer-events:none;";
            badgeEl.textContent = "FOG PHASE: ROLL-IN";
            wrap.appendChild(badgeEl);
        }
        card.appendChild(wrap);
        dioramaTargets.push({ kind, ctx: cv.getContext("2d"), cw, ch, badgeEl });
        return card;
    };

    if (state.gv81Tab === "all" || state.gv81Tab === "acid-rain") {
        sceneRow.appendChild(makeDioramaCard(
            "acid",
            "PL06 Live Scene · Acid Rain & Lime Remediation",
            "Beside tank, soldier & RA02 oak tree (1950s scale)"
        ));
    }
    if (state.gv81Tab === "all" || state.gv81Tab === "great-smog") {
        sceneRow.appendChild(makeDioramaCard(
            "smog",
            "PL10 Live Scene · Great Smog (≤ 0.60α DS16 §5)",
            "Wall walkers, flare + 1950s bus, streetlamps, rolling/wind-torn fog"
        ));
    }
    container.appendChild(sceneRow);

    // ── 2. Sprite Cards Grid ──
    const cardTargets = [];
    const shownCats = GV81_CATEGORIES.filter((c) => state.gv81Tab === "all" || c.id === state.gv81Tab);

    for (const cat of shownCats) {
        const sec = document.createElement("div");
        sec.style.cssText = "display:flex;flex-direction:column;gap:5px;";

        const head = document.createElement("div");
        head.style.cssText = "display:flex;align-items:baseline;justify-content:space-between;gap:12px;border-bottom:1px solid #394238;padding-bottom:2px;";
        head.innerHTML = `<span style="font-family:'Barlow Condensed',sans-serif;font-size:15px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:#f5b447;">${cat.label}</span><span style="font-family:'IBM Plex Mono',monospace;font-size:10px;color:#b7b8aa;">${cat.summary}</span>`;
        sec.appendChild(head);

        const grid = document.createElement("div");
        grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:7px;";

        for (const spec of getGv81CategorySprites(cat.id)) {
            const card = document.createElement("div");
            card.style.cssText = "background:#1e2421;border:1px solid #3b443c;border-radius:3px;padding:6px 8px 7px;display:flex;flex-direction:column;gap:4px;";
            const animNames = Object.keys(spec.animations);
            if (animNames.length >= 4 || spec.id === "n-acid-lime-truck" || spec.id === "n-smog-flare-bus") {
                card.style.gridColumn = "span 2";
            }

            const chead = document.createElement("div");
            chead.style.cssText = "display:flex;justify-content:space-between;align-items:baseline;gap:6px;font-family:'IBM Plex Mono',monospace;font-size:10px;color:#ece9df;";
            chead.innerHTML = `<strong>${spec.label}</strong><span style="color:#9aa095;">${spec.id} · ${spec.size[0]}×${spec.size[1]}${spec.facings > 1 ? ` · ${spec.facings}f` : ""}</span>`;
            card.appendChild(chead);

            const bg = state.gv81Ground === "dark" ? "#1d2220" : (BIOME_COLORS[state.gv81Ground]?.ground || "#556146");
            const strip = document.createElement("div");
            strip.style.cssText = "display:flex;flex-wrap:wrap;gap:5px;align-items:stretch;";

            if (spec.id === "n-acid-lime-truck") {
                // Show 4 compass facings of `spread` + `idle` hero so clockwise rotation reads clearly!
                const slots = [
                    { label: "idle · SW", anim: "idle", facing: 5 },
                    { label: "spread · E", anim: "spread", facing: 2 },
                    { label: "spread · SE", anim: "spread", facing: 3 },
                    { label: "spread · W", anim: "spread", facing: 6 },
                    { label: "spread · NW", anim: "spread", facing: 7 }
                ];
                for (const s of slots) {
                    const box = document.createElement("div");
                    box.style.cssText = "flex:1 1 100px;display:flex;flex-direction:column;align-items:center;gap:2px;background:#14181a;border:1px solid #2e3631;border-radius:2px;padding:3px;";
                    const lbl = document.createElement("span");
                    lbl.style.cssText = "font-family:'IBM Plex Mono',monospace;font-size:8.5px;color:#d6c184;";
                    lbl.textContent = s.label;
                    const cv = document.createElement("canvas");
                    cv.width = spec.size[0];
                    cv.height = spec.size[1];
                    cv.style.cssText = "max-width:100%;height:auto;border-radius:2px;";
                    box.append(lbl, cv);
                    strip.appendChild(box);
                    cardTargets.push({ ctx: cv.getContext("2d"), w: spec.size[0], h: spec.size[1], spec, anim: s.anim, facing: s.facing, bg });
                }
            } else {
                for (const animName of animNames) {
                    const box = document.createElement("div");
                    box.style.cssText = "flex:1 1 112px;display:flex;flex-direction:column;align-items:center;gap:2px;background:#14181a;border:1px solid #2e3631;border-radius:2px;padding:3px;";
                    const lbl = document.createElement("span");
                    lbl.style.cssText = "font-family:'IBM Plex Mono',monospace;font-size:8.5px;color:#d6c184;";
                    lbl.textContent = `${animName} (${spec.animations[animName].frames})`;
                    const maxDim = Math.max(spec.size[0], spec.size[1]);
                    const scale = maxDim >= 160 ? 0.72 : maxDim >= 120 ? 0.86 : 1.0;
                    const cw = Math.round(spec.size[0] * scale);
                    const ch = Math.round(spec.size[1] * scale);
                    const cv = document.createElement("canvas");
                    cv.width = cw;
                    cv.height = ch;
                    cv.style.cssText = "max-width:100%;height:auto;border-radius:2px;";
                    box.append(lbl, cv);
                    strip.appendChild(box);
                    cardTargets.push({ ctx: cv.getContext("2d"), w: cw, h: ch, scale, spec, anim: animName, facing: 0, bg });
                }
            }

            card.appendChild(strip);
            grid.appendChild(card);
        }

        sec.appendChild(grid);
        container.appendChild(sec);
    }

    const footer = document.createElement("div");
    footer.style.cssText = "font-family:'IBM Plex Mono',monospace;font-size:10px;color:#8f968b;padding-top:4px;border-top:1px solid #2e3631;";
    footer.textContent = `GV81: ${GV81_SPRITES.length} animated sheets beside GV28 · RA02 3D HD PBR (50° ortho, sun -8/12/-8, 4× oversample, NO outlines, 2 px α=0 border) · 1950s canon · Fog α <= 0.60.`;
    container.appendChild(footer);
    root.appendChild(container);

    const drawAll = (tick) => {
        // Draw playable-style live dioramas
        for (const d of dioramaTargets) {
            const { kind, ctx, cw, ch } = d;
            ctx.clearRect(0, 0, cw, ch);
            drawSceneGround(ctx, cw, ch, state.gv81Ground, kind === "smog");

            if (kind === "acid") {
                const cycle = Math.floor(tick / 14);
                const treeAnim = ["healthy", "step1-curl", "step2-brown", "step3-fall"][Math.floor(tick / 36) % 4];
                const rustFrame = Math.floor(tick / 10) % 6;
                const pondAnim = Math.floor(tick / 28) % 2 === 0 ? "turn-up" : "dead-surface";
                const limeAnim = Math.floor(tick / 30) % 2 === 0 ? "milky" : "clearing";

                // Reference RA02 healthy oak tree at far left beside declining acid tree
                if (refTreeId) drawSpriteAt(ctx, manifest, pages, refTreeId, "oak", 0, { dx: 52, dy: 120, scale: 0.64, anchorAlign: true });
                drawSpriteAt(ctx, manifest, pages, "n-acid-tree-decline", treeAnim, cycle, { dx: 124, dy: 122, scale: 0.64, anchorAlign: true });

                // Acid pond & lime-clearing pond
                drawSpriteAt(ctx, manifest, pages, "n-acid-fish-pond", pondAnim, Math.floor(tick / 10), { dx: 242, dy: 102, scale: 0.72, anchorAlign: true });
                drawSpriteAt(ctx, manifest, pages, "n-acid-white-water", limeAnim, Math.floor(tick / 10), { dx: 356, dy: 102, scale: 0.72, anchorAlign: true });

                // Stone figure + pipe + lattice pylon
                drawSpriteAt(ctx, manifest, pages, "n-acid-stone-figure", "erode", Math.floor(tick / 12), { dx: 446, dy: 118, scale: 0.85, anchorAlign: true });
                drawSpriteAt(ctx, manifest, pages, "n-acid-rust-pipe", "spread", rustFrame, { dx: 516, dy: 116, scale: 0.85, anchorAlign: true });
                drawSpriteAt(ctx, manifest, pages, "n-acid-rust-pylon", "spread", rustFrame, { dx: 576, dy: 124, scale: 0.82, anchorAlign: true });

                // Foreground road: reference tank + soldier + rusting 1950s car + lime spreader truck!
                if (refTankId) drawSpriteAt(ctx, manifest, pages, refTankId, "idle", 0, { facing: 3, dx: 76, dy: 162, scale: 0.82, anchorAlign: true });
                if (refSoldierId) drawSpriteAt(ctx, manifest, pages, refSoldierId, "idle", 0, { facing: 3, dx: 146, dy: 164, scale: 0.90, anchorAlign: true });
                drawSpriteAt(ctx, manifest, pages, "n-acid-rust-vehicle", "spread", rustFrame, { dx: 256, dy: 164, scale: 0.92, anchorAlign: true });
                drawSpriteAt(ctx, manifest, pages, "n-acid-lime-truck", "spread", Math.floor(tick / 8), { facing: 2, dx: 416, dy: 162, scale: 0.94, anchorAlign: true });

                // Soft volumetric slightly yellow acid rain + hiss/steam wisps rising off hot tank/car metal!
                drawSpriteAt(ctx, manifest, pages, "n-acid-rain-overlay", "hiss-steam", Math.floor(tick / 6), { dx: 166, dy: 132, scale: 0.85, anchorAlign: true });
                drawSpriteAt(ctx, manifest, pages, "n-acid-rain-overlay", "rain-heavy", Math.floor(tick / 5), { dx: 160, dy: 98, scale: 1.85, anchorAlign: true });
                drawSpriteAt(ctx, manifest, pages, "n-acid-rain-overlay", "rain-light", Math.floor(tick / 6), { dx: 455, dy: 98, scale: 1.85, anchorAlign: true });
            } else {
                const fogPhase = ["roll-in", "thicken", "swirl", "wind-tear"][Math.floor(tick / 42) % 4];
                const fogFrame = Math.floor(tick / 8) % 8;

                // Darken ground subtly for 1952 London pea-souper mood while keeping silhouettes crisp
                ctx.fillStyle = "rgba(38, 33, 18, 0.24)";
                ctx.fillRect(0, 0, cw, ch);

                // Background RA02 tree & streetlamps (wall walkers raised cleanly above double-deck bus roof!)
                if (refTreeId) drawSpriteAt(ctx, manifest, pages, refTreeId, "oak", 0, { dx: 56, dy: 118, scale: 0.62, anchorAlign: true });
                drawSpriteAt(ctx, manifest, pages, "n-smog-streetlamp", "lit", Math.floor(tick / 12), { dx: 192, dy: 120, scale: 0.88, anchorAlign: true });
                drawSpriteAt(ctx, manifest, pages, "n-smog-wall-walkers", "feel-wall", Math.floor(tick / 9), { dx: 338, dy: 102, scale: 1.05, anchorAlign: true });
                drawSpriteAt(ctx, manifest, pages, "n-smog-streetlamp", "lit", Math.floor(tick / 12) + 2, { dx: 516, dy: 120, scale: 0.88, anchorAlign: true });

                // Foreground road: reference tank + soldier + flare guide walking before 1950s double-deck bus!
                if (refTankId) drawSpriteAt(ctx, manifest, pages, refTankId, "idle", 0, { facing: 3, dx: 82, dy: 162, scale: 0.82, anchorAlign: true });
                if (refSoldierId) drawSpriteAt(ctx, manifest, pages, refSoldierId, "idle", 0, { facing: 3, dx: 152, dy: 164, scale: 0.90, anchorAlign: true });
                drawSpriteAt(ctx, manifest, pages, "n-smog-flare-bus", "march", Math.floor(tick / 7), { dx: 374, dy: 162, scale: 1.02, anchorAlign: true });

                // Volumetric yellow-black Great Smog rolling / thickening / swirling / torn open by first wind!
                drawSpriteAt(ctx, manifest, pages, "n-smog-roll-overlay", fogPhase, fogFrame, { dx: 205, dy: 108, scale: 2.05, anchorAlign: true });
                drawSpriteAt(ctx, manifest, pages, "n-smog-roll-overlay", "swirl", Math.floor(tick / 8), { dx: 455, dy: 104, scale: 1.75, anchorAlign: true });

                // Update crisp HTML badge naming active smog phase
                if (d.badgeEl) {
                    d.badgeEl.textContent = `FOG PHASE: ${fogPhase.toUpperCase()}`;
                }
            }
        }

        // Draw individual sprite cards
        for (const t of cardTargets) {
            const { ctx, w, h, spec, anim, facing, bg } = t;
            const scale = t.scale ?? 1;
            const isOverlay = spec.kind === "overlay";
            ctx.clearRect(0, 0, w, h);

            // Subtle backdrop so rain/steam/fog overlays read clearly against ground + reference shapes
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, w, h);
            if (isOverlay) {
                ctx.fillStyle = spec.id === "n-smog-roll-overlay" ? "#3b3526" : "#40493e";
                ctx.fillRect(0, Math.round(h * 0.62), w, Math.round(h * 0.38));
                // Subtle warm streetlamp or dark metal silhouette behind atmospheric layers
                ctx.fillStyle = spec.id === "n-smog-roll-overlay" ? "#ffe39a" : "#6c7276";
                if (spec.id === "n-smog-roll-overlay") {
                    ctx.fillRect(Math.round(w * 0.5) - 1, Math.round(h * 0.36), 2, Math.round(h * 0.42));
                    ctx.beginPath();
                    ctx.arc(Math.round(w * 0.5), Math.round(h * 0.36), 4, 0, Math.PI * 2);
                    ctx.fill();
                } else if (anim === "hiss-steam") {
                    ctx.fillRect(Math.round(w * 0.22), Math.round(h * 0.72), Math.round(w * 0.56), Math.round(h * 0.14));
                }
            }

            const fCount = spec.animations[anim]?.frames || 1;
            const fIdx = Math.floor(tick / (isOverlay ? 6 : 10)) % fCount;
            drawSpriteAt(ctx, manifest, pages, spec.id, anim, fIdx, { facing, dx: 0, dy: 0, scale });
        }
    };

    let rafId = null;
    let lastStep = -1;
    let tick = state.gv81Step;
    drawAll(tick);

    if (state.gv81Playing) {
        const start = performance.now();
        const loop = (now) => {
            const nextStep = state.gv81Step + Math.floor((now - start) / 45);
            if (nextStep !== lastStep) {
                lastStep = nextStep;
                tick = nextStep;
                drawAll(tick);
            }
            rafId = requestAnimationFrame(loop);
        };
        rafId = requestAnimationFrame(loop);
    }

    return () => {
        if (rafId !== null) cancelAnimationFrame(rafId);
    };
}
