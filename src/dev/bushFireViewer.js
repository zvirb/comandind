/**
 * `?debug=roster&view=bush-fire` — isolated QA viewer for GV19 bush fire effects (M33).
 *
 * Composites `n-bush-fire-{broadleaf,pine,desert}`, `n-bush-fire-smoke`,
 * `n-bush-fire-leaves`, `n-bush-fire-glow`, and `n-bush-fire-suppress` LIVE on top
 * of the real RA02 `n-trees-*` atlas sprites (zero redrawn tree art!).
 */

import {
    BUSH_FIRE_FAMILIES,
    BUSH_FIRE_GLOW_ANIMS,
    BUSH_FIRE_LEAF_ANIMS,
    BUSH_FIRE_SMOKE_ANIMS,
    BUSH_FIRE_SPRITE_IDS,
    BUSH_FIRE_STAGES,
    BUSH_FIRE_SUPPRESS_ANIMS,
    BUSH_FIRE_VERSIONS,
    bushFireAnimName
} from "../data/bushFireCatalog.js";
import { BIOME_COLORS } from "../theme/colors.js";

function drawSpriteFrame(ctx, manifest, pages, spriteId, animName, frameIdx, dx, dy, scale = 1, { alpha = 1, composite = "source-over" } = {}) {
    const sprite = manifest.sprites[spriteId];
    if (!sprite) return false;
    const anim = sprite.animations[animName] || Object.values(sprite.animations)[0];
    if (!anim) return false;
    const list = anim.frames[0];
    if (!list || list.length === 0) return false;
    const idx = ((frameIdx % list.length) + list.length) % list.length;
    const [bp, bx, by, bw, bh, box, boy] = manifest.frames[list[idx]];
    const [sw, sh] = sprite.size;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = composite;
    ctx.imageSmoothingEnabled = scale !== 1;
    ctx.drawImage(pages[bp], bx, by, bw, bh, dx + box * scale, dy + boy * scale, bw * scale, bh * scale);
    ctx.restore();
    void sw;
    void sh;
    return true;
}

/**
 * Draw an overlay sprite aligned to a tree sprite whose top-left sits at `(treeX, treeY)`
 * and whose scale is `scale`. Uses both sprites' `anchor` & `size` so anchors lock 1:1.
 */
function drawAlignedOverlay(ctx, manifest, pages, treeSpriteId, overlaySpriteId, animName, frameIdx, treeX, treeY, scale = 1, opts = {}) {
    const treeSp = manifest.sprites[treeSpriteId];
    const ovSp = manifest.sprites[overlaySpriteId];
    if (!treeSp || !ovSp) return false;
    const pivotX = treeX + treeSp.size[0] * treeSp.anchor[0] * scale;
    const pivotY = treeY + treeSp.size[1] * treeSp.anchor[1] * scale;
    const ovX = pivotX - ovSp.size[0] * ovSp.anchor[0] * scale;
    const ovY = pivotY - ovSp.size[1] * ovSp.anchor[1] * scale;
    return drawSpriteFrame(ctx, manifest, pages, overlaySpriteId, animName, frameIdx, ovX, ovY, scale, opts);
}

export function hasBushFireSprites(manifest) {
    return BUSH_FIRE_SPRITE_IDS.every((id) => Boolean(manifest?.sprites?.[id]));
}

/**
 * Render the GV19 Bush Fire QA view inside `root`.
 * Returns a `{ start() }` controller if animation scheduling is needed.
 */
export function renderBushFireView({ root, manifest, pages, mkGroup, urlParams, setRaf }) {
    const qFamily = urlParams.get("family");
    const qTod = urlParams.get("tod");
    const qPanel = urlParams.get("panel");
    const qVer = urlParams.get("ver");
    const qGround = urlParams.get("ground");

    const viewState = {
        family: ["all", "broadleaf", "pine", "desert"].includes(qFamily) ? qFamily : "all",
        tod: ["day", "night"].includes(qTod) ? qTod : "day",
        panel: ["all", "suppress", "smoke", "overlay"].includes(qPanel) ? qPanel : "all",
        ver: ["all", "1", "2", "3"].includes(qVer) ? qVer : "all",
        ground: ["biome", "temperate", "desert", "winter", "dark"].includes(qGround) ? qGround : "biome"
    };

    const container = document.createElement("div");
    container.style.cssText = "display:flex;flex-direction:column;gap:10px;";
    root.appendChild(container);

    const drawSub = () => {
        container.innerHTML = "";
        const painters = [];
        const isNight = viewState.tod === "night";

        // Filter bar
        const ctrl = document.createElement("div");
        ctrl.className = "rv-bar";
        ctrl.style.marginTop = "-6px";
        ctrl.appendChild(mkGroup(
            "Family",
            [["all", "All 3"], ["broadleaf", "Broad-Leaved"], ["pine", "Pine"], ["desert", "Desert"]],
            viewState.family,
            (k) => { viewState.family = k; drawSub(); }
        ));
        ctrl.appendChild(mkGroup(
            "Light",
            [["day", "Day"], ["night", "Night + Glow"]],
            viewState.tod,
            (k) => { viewState.tod = k; drawSub(); }
        ));
        ctrl.appendChild(mkGroup(
            "Panel",
            [["all", "Full"], ["suppress", "Foam & Rain"], ["smoke", "Smoke & Leaves"], ["overlay", "Overlay Only"]],
            viewState.panel,
            (k) => { viewState.panel = k; drawSub(); }
        ));
        ctrl.appendChild(mkGroup(
            "Ver",
            [["all", "v1–v3"], ["1", "v1"], ["2", "v2"], ["3", "v3"]],
            viewState.ver,
            (k) => { viewState.ver = k; drawSub(); }
        ));
        ctrl.appendChild(mkGroup(
            "Ground",
            [["biome", "Biome"], ["temperate", "Grass"], ["desert", "Sand"], ["winter", "Snow"], ["dark", "Dark"]],
            viewState.ground,
            (k) => { viewState.ground = k; drawSub(); }
        ));
        container.appendChild(ctrl);

        const groundHexFor = (family) => {
            if (viewState.ground === "dark") return "#1a201d";
            if (viewState.ground !== "biome") return BIOME_COLORS[viewState.ground].ground;
            return BIOME_COLORS[family.climate].ground;
        };

        const addHead = (title, sub) => {
            const h = document.createElement("div");
            h.style.cssText = "display:flex;align-items:baseline;justify-content:space-between;gap:10px;border-bottom:1px solid #394238;padding-bottom:2px;";
            const s1 = document.createElement("span");
            s1.style.cssText = "font-family:'Barlow Condensed',sans-serif;font-size:15px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:#f5b447;";
            s1.textContent = title;
            const s2 = document.createElement("span");
            s2.style.cssText = "font-family:'IBM Plex Mono',monospace;font-size:10px;color:#b7b8aa;";
            s2.textContent = sub;
            h.append(s1, s2);
            container.appendChild(h);
        };

        const makeCard = (label, meta, w, h, paintFn) => {
            const card = document.createElement("div");
            card.style.cssText = "background:#1e2421;border:1px solid #3b443c;border-radius:2px;padding:4px;display:flex;flex-direction:column;gap:3px;min-width:0;";
            const top = document.createElement("div");
            top.style.cssText = "display:flex;justify-content:space-between;gap:4px;font-family:'IBM Plex Mono',monospace;font-size:10px;color:#d6d4c8;";
            const l = document.createElement("span");
            l.textContent = label;
            const m = document.createElement("span");
            m.style.color = "#9aa097";
            m.textContent = meta;
            top.append(l, m);
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            canvas.style.cssText = "width:100%;height:auto;display:block;border:1px solid #2b332d;";
            card.append(top, canvas);
            const ctx = canvas.getContext("2d");
            painters.push((tick) => paintFn(ctx, w, h, tick));
            return card;
        };

        const paintBg = (ctx, w, h, bgHex, nightOverlay = isNight) => {
            ctx.clearRect(0, 0, w, h);
            if (viewState.panel === "overlay") {
                // Crisp subtle dark checkerboard proving strict alpha transparency & zero baked tree art
                const s = 12;
                for (let y = 0; y < h; y += s) {
                    for (let x = 0; x < w; x += s) {
                        ctx.fillStyle = ((x / s + y / s) & 1) === 0 ? "#242a2e" : "#1b2024";
                        ctx.fillRect(x, y, s, s);
                    }
                }
                return;
            }
            ctx.fillStyle = bgHex;
            ctx.fillRect(0, 0, w, h);
            if (nightOverlay) {
                ctx.fillStyle = "rgba(14, 18, 28, 0.62)";
                ctx.fillRect(0, 0, w, h);
            }
        };

        const activeFamilies = viewState.family === "all"
            ? BUSH_FIRE_FAMILIES
            : BUSH_FIRE_FAMILIES.filter((f) => f.id === viewState.family);
        const versions = viewState.ver === "all" ? BUSH_FIRE_VERSIONS : [Number(viewState.ver)];

        // ─── Section 1: 7 Fire Stages over Real RA02 Trees ─────────────────────
        if (viewState.panel === "all" || viewState.panel === "overlay") {
            const singleFam = activeFamilies.length === 1;
            for (const fam of activeFamilies) {
                const modeLabel = viewState.panel === "overlay"
                    ? "overlay-only (zero baked bark/foliage)"
                    : `composited live on ${fam.ra02SpriteId}/${fam.ra02Anim} · anchor [0.38, 0.58]`;
                addHead(`GV19 · ${fam.label} — 7 Bush Fire Stages`, modeLabel);

                const cols = singleFam && versions.length === 3 ? 7 : 7;
                const rows = singleFam ? versions : [versions[0]];
                for (const v of rows) {
                    const grid = document.createElement("div");
                    grid.style.cssText = `display:grid;grid-template-columns:repeat(${cols}, minmax(0, 1fr));gap:5px;`;
                    const raFrame = fam.ra02Frames[(v - 1) % fam.ra02Frames.length];
                    const bg = groundHexFor(fam);
                    for (const stage of BUSH_FIRE_STAGES) {
                        const animName = bushFireAnimName(stage.id, v);
                        grid.appendChild(makeCard(stage.shortLabel, `v${v}`, 136, 136, (ctx, w, h, tick) => {
                            paintBg(ctx, w, h, bg);
                            const scale = 0.85;
                            const tx = -4;
                            const ty = 4;
                            const fIdx = (tick + 2) % stage.frames; // Start on peak mid-action frame
                            if (isNight && viewState.panel !== "overlay") {
                                const glowAnim = stage.id === "fire-wall"
                                    ? "wall-glow"
                                    : stage.id === "brush-burn" || stage.id === "glowing-ash"
                                        ? "brush-glow"
                                        : "crown-glow";
                                drawAlignedOverlay(ctx, manifest, pages, fam.ra02SpriteId, "n-bush-fire-glow", glowAnim, tick, tx, ty, scale, { composite: "screen", alpha: 1.0 });
                            }
                            if (viewState.panel !== "overlay") {
                                drawSpriteFrame(ctx, manifest, pages, fam.ra02SpriteId, fam.ra02Anim, raFrame, tx, ty, scale);
                            }
                            if (isNight && viewState.panel !== "overlay") {
                                const glowAnim = stage.id === "fire-wall"
                                    ? "wall-glow"
                                    : stage.id === "brush-burn" || stage.id === "glowing-ash"
                                        ? "brush-glow"
                                        : "crown-glow";
                                // Second soft pass warms lower canopy & shadow area like real firelight from below
                                drawAlignedOverlay(ctx, manifest, pages, fam.ra02SpriteId, "n-bush-fire-glow", glowAnim, tick, tx, ty, scale, { composite: "screen", alpha: 0.55 });
                            }
                            drawAlignedOverlay(ctx, manifest, pages, fam.ra02SpriteId, fam.spriteId, animName, fIdx, tx, ty, scale);
                        }));
                    }
                    container.appendChild(grid);
                }
            }
        }

        // ─── Section 2: Wall of Fire Across Multiple Adjacent RA02 Trees ───────
        if (viewState.panel === "all" || viewState.panel === "smoke") {
            const leadFam = activeFamilies[0];
            addHead("Wall of Fire (Multi-Tree) · Tall Leaning Smoke Column · Flying Burning Leaves", "M33 far-visible wood smoke (<= 0.60 alpha), ember-glow night light, wind-borne brands");
            const heroRow = document.createElement("div");
            heroRow.style.cssText = "display:grid;grid-template-columns:1.5fr 1fr 1fr;gap:6px;";

            // Multi-tree wall of fire strip (4 real RA02 trees spanning horizontally!)
            heroRow.appendChild(makeCard(`Wall of Fire — ${leadFam.label}`, "4 RA02 trees", 340, 176, (ctx, w, h, tick) => {
                paintBg(ctx, w, h, groundHexFor(leadFam));
                const xs = [6, 74, 142, 210];
                const ys = [26, 18, 28, 22];
                const scale = 0.85;
                if (isNight) {
                    for (let i = 0; i < xs.length; i++) {
                        drawAlignedOverlay(ctx, manifest, pages, leadFam.ra02SpriteId, "n-bush-fire-glow", "wall-glow", tick + i, xs[i], ys[i], scale, { composite: "screen", alpha: 1.0 });
                    }
                }
                for (let i = 0; i < xs.length; i++) {
                    const raF = leadFam.ra02Frames[i % leadFam.ra02Frames.length];
                    drawSpriteFrame(ctx, manifest, pages, leadFam.ra02SpriteId, leadFam.ra02Anim, raF, xs[i], ys[i], scale);
                }
                if (isNight) {
                    for (let i = 0; i < xs.length; i++) {
                        drawAlignedOverlay(ctx, manifest, pages, leadFam.ra02SpriteId, "n-bush-fire-glow", "wall-glow", tick + i, xs[i], ys[i], scale, { composite: "screen", alpha: 0.58 });
                    }
                }
                for (let i = 0; i < xs.length; i++) {
                    drawAlignedOverlay(ctx, manifest, pages, leadFam.ra02SpriteId, leadFam.spriteId, bushFireAnimName("fire-wall", (i % 3) + 1), tick + i, xs[i], ys[i], scale);
                }
                // Flying burning leaves drifting ahead to the right
                drawSpriteFrame(ctx, manifest, pages, "n-bush-fire-leaves", `${leadFam.id}-v1`, tick, 232, 34, 1.0);
                drawSpriteFrame(ctx, manifest, pages, "n-bush-fire-leaves", `${leadFam.id}-v2`, tick + 2, 248, 70, 0.9);
            }));

            // Tall leaning brown-black smoke column over trees
            heroRow.appendChild(makeCard("Brown-Black Smoke Column", "v1–v3 · <=0.60α", 224, 176, (ctx, w, h, tick) => {
                paintBg(ctx, w, h, groundHexFor(leadFam));
                const spots = [12, 80, 148];
                for (let i = 0; i < 3; i++) {
                    const fam = BUSH_FIRE_FAMILIES[i];
                    const tx = spots[i] - 18;
                    const ty = 86;
                    if (isNight) {
                        drawAlignedOverlay(ctx, manifest, pages, fam.ra02SpriteId, "n-bush-fire-glow", "crown-glow", tick + i, tx, ty, 0.56, { composite: "screen", alpha: 0.85 });
                    }
                    drawSpriteFrame(ctx, manifest, pages, fam.ra02SpriteId, fam.ra02Anim, fam.ra02Frames[0], tx, ty, 0.56);
                    drawAlignedOverlay(ctx, manifest, pages, fam.ra02SpriteId, fam.spriteId, bushFireAnimName("crown-flash", i + 1), (tick + i + 2) % 6, tx, ty, 0.56);
                    drawSpriteFrame(ctx, manifest, pages, "n-bush-fire-smoke", `column-v${i + 1}`, tick + i * 2, spots[i] - 6, 4, 0.72);
                }
            }));

            // Flying burning leaves / needles / desert embers closeup
            heroRow.appendChild(makeCard("Flying Burning Leaves", "broad / pine / desert", 224, 176, (ctx, w, h, tick) => {
                paintBg(ctx, w, h, "#1e2421", false);
                const rows = [
                    ["Broadleaf", "broadleaf-v1", 10],
                    ["Pine", "pine-v1", 66],
                    ["Desert", "desert-v1", 118]
                ];
                ctx.font = "10px 'IBM Plex Mono', monospace";
                ctx.fillStyle = "#b7b8aa";
                for (const [label, anim, y] of rows) {
                    ctx.fillText(label, 8, y + 26);
                    drawSpriteFrame(ctx, manifest, pages, "n-bush-fire-leaves", anim, tick, 68, y - 6, 0.86);
                    drawSpriteFrame(ctx, manifest, pages, "n-bush-fire-leaves", anim.replace("v1", "v2"), tick + 2, 136, y - 6, 0.86);
                }
            }));

            container.appendChild(heroRow);
        }

        // ─── Section 3: Suppression (Foam, Rain Dousing & Steam) ───────────────
        if (viewState.panel === "all" || viewState.panel === "suppress") {
            addHead("Suppression — Foam Blanket, Rain Dousing & Rising Steam", "Foam and rain put bush fires out with steam (n-bush-fire-suppress)");
            const supGrid = document.createElement("div");
            supGrid.style.cssText = "display:grid;grid-template-columns:repeat(6, minmax(0, 1fr));gap:5px;";
            const items = [
                ["Foam v1", BUSH_FIRE_FAMILIES[0], "foam-v1", "glowing-ash-v1", false],
                ["Foam v2", BUSH_FIRE_FAMILIES[1], "foam-v2", "brush-burn-v2", false],
                ["Foam v3", BUSH_FIRE_FAMILIES[2], "foam-v3", "brush-burn-v3", false],
                ["Rain + Steam (Broad)", BUSH_FIRE_FAMILIES[0], "rain-douse-v1", "glowing-ash-v1", true],
                ["Rain + Steam (Pine)", BUSH_FIRE_FAMILIES[1], "rain-douse-v2", "trunk-climb-v2", true],
                ["Rain + Steam (Desert)", BUSH_FIRE_FAMILIES[2], "rain-douse-v3", "brush-burn-v3", true]
            ];
            for (const [label, fam, supAnim, fireAnim, addSteam] of items) {
                const bg = groundHexFor(fam);
                supGrid.appendChild(makeCard(label, fam.label, 148, 144, (ctx, w, h, tick) => {
                    paintBg(ctx, w, h, bg);
                    const scale = 0.86;
                    const tx = 0;
                    const ty = 8;
                    if (isNight) {
                        drawAlignedOverlay(ctx, manifest, pages, fam.ra02SpriteId, "n-bush-fire-glow", "brush-glow", tick, tx, ty, scale, { composite: "screen", alpha: 0.72 });
                    }
                    drawSpriteFrame(ctx, manifest, pages, fam.ra02SpriteId, fam.ra02Anim, fam.ra02Frames[0], tx, ty, scale);
                    drawAlignedOverlay(ctx, manifest, pages, fam.ra02SpriteId, fam.spriteId, fireAnim, tick + 1, tx, ty, scale, { alpha: 0.55 });
                    drawAlignedOverlay(ctx, manifest, pages, fam.ra02SpriteId, "n-bush-fire-suppress", supAnim, (tick + 2) % 5, tx, ty, scale);
                    if (addSteam) {
                        drawAlignedOverlay(ctx, manifest, pages, fam.ra02SpriteId, "n-bush-fire-suppress", supAnim.replace("rain-douse", "steam"), tick + 1, tx, ty, scale);
                    }
                }));
            }
            container.appendChild(supGrid);
        }

        // ─── Section 4: Extra Detail Row for Smoke & Night Glow panels ─────────
        if (viewState.panel === "smoke") {
            addHead("Night Orange Under-Glow Variants (n-bush-fire-glow)", "Flickering radial firelight pools below burning trees");
            const glowGrid = document.createElement("div");
            glowGrid.style.cssText = "display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));gap:6px;";
            for (let i = 0; i < BUSH_FIRE_GLOW_ANIMS.length; i++) {
                const g = BUSH_FIRE_GLOW_ANIMS[i];
                const fam = BUSH_FIRE_FAMILIES[i % BUSH_FIRE_FAMILIES.length];
                glowGrid.appendChild(makeCard(g.name, fam.label, 220, 160, (ctx, w, h, tick) => {
                    paintBg(ctx, w, h, groundHexFor(fam), true);
                    drawAlignedOverlay(ctx, manifest, pages, fam.ra02SpriteId, "n-bush-fire-glow", g.name, tick, 30, 14, 0.92, { composite: "screen", alpha: 1.0 });
                    drawSpriteFrame(ctx, manifest, pages, fam.ra02SpriteId, fam.ra02Anim, fam.ra02Frames[0], 30, 14, 0.92);
                    // Firelight bounce illuminating the lower canopy & ground shadow at night
                    drawAlignedOverlay(ctx, manifest, pages, fam.ra02SpriteId, "n-bush-fire-glow", g.name, tick, 30, 14, 0.92, { composite: "screen", alpha: 0.72 });
                    const stageAnim = g.stage === "brush-burn" ? "brush-burn-v1" : g.stage === "fire-wall" ? "fire-wall-v1" : "crown-flash-v1";
                    drawAlignedOverlay(ctx, manifest, pages, fam.ra02SpriteId, fam.spriteId, stageAnim, tick + 2, 30, 14, 0.92);
                }));
            }
            container.appendChild(glowGrid);

            addHead("All 3 Smoke Column Versions (n-bush-fire-smoke)", "Leaning brown-black wood smoke plumes");
            const smGrid = document.createElement("div");
            smGrid.style.cssText = "display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));gap:6px;";
            for (const sa of BUSH_FIRE_SMOKE_ANIMS) {
                smGrid.appendChild(makeCard(sa.name, "112×192", 180, 210, (ctx, w, h, tick) => {
                    paintBg(ctx, w, h, "#2d3538", false);
                    drawSpriteFrame(ctx, manifest, pages, "n-bush-fire-smoke", sa.name, tick, 26, 8, 1.0);
                }));
            }
            container.appendChild(smGrid);

            void BUSH_FIRE_LEAF_ANIMS;
            void BUSH_FIRE_SUPPRESS_ANIMS;
        }

        // Start animation loop (starts cleanly at tick 0 where peak mid-action frames are already offset!)
        let lastStep = performance.now();
        let tick = 0;
        const paintAll = () => {
            for (const p of painters) p(tick);
        };
        paintAll();

        const loop = (now) => {
            if (now - lastStep >= 150) {
                tick = (tick + 1) % 60;
                lastStep = now;
                paintAll();
            }
            setRaf(requestAnimationFrame(loop));
        };
        setRaf(requestAnimationFrame(loop));
    };

    drawSub();
}
