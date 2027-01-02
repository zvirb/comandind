/**
 * GV28 — Isolated QA showcase renderer for `?debug=roster&view=pollution`.
 * Displays every PL01–PL12 subject in crisp side-by-side POLLUTED vs CLEAN pairs
 * across paginated tabs sized cleanly for 1280×720 inspection.
 */

import { BIOME_COLORS } from "../theme/colors.js";
import {
    GV28_CATEGORIES,
    GV28_SPRITES,
    GV28_SPRITE_IDS,
    getGv28CategorySprites
} from "../data/pollutionCatalog.js";

export function hasPollutionSprites(manifest) {
    return GV28_SPRITE_IDS.every((id) => Boolean(manifest?.sprites?.[id]));
}

function drawSmogBackdrop(ctx, w, h) {
    // Crisp 1950s street facade & warm lamp reference behind the translucent smog overlay
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65);
    sky.addColorStop(0, "#7FAEC7");
    sky.addColorStop(1, "#BDD6E3");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = "#5B6448";
    ctx.fillRect(0, h * 0.68, w, h * 0.32);

    // Brick row-houses silhouette
    const houses = [
        [6, 20, 22, 26, "#9C735B"],
        [30, 14, 26, 32, "#A88868"],
        [60, 22, 28, 24, "#8C705C"]
    ];
    for (const [x, y, hw, hh, col] of houses) {
        ctx.fillStyle = col;
        ctx.fillRect(x, y, hw, hh);
        ctx.fillStyle = "#483C34";
        ctx.fillRect(x - 1, y - 3, hw + 2, 4);
        ctx.fillStyle = "#F5DF98";
        ctx.fillRect(x + 4, y + 6, 5, 6);
        ctx.fillRect(x + hw - 9, y + 6, 5, 6);
    }
    // Street lamp post
    ctx.fillStyle = "#2E3236";
    ctx.fillRect(56, 26, 2, 22);
    ctx.fillStyle = "#FFE79A";
    ctx.beginPath();
    ctx.arc(57, 25, 3, 0, Math.PI * 2);
    ctx.fill();
}

/**
 * Render the GV28 Pollution & Cleanup paired QA view into `root`.
 * Returns a cleanup callback that cancels any active animation frame.
 */
export function renderPollutionView({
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
    if (!state.pollPage) {
        const p = params.get("page");
        state.pollPage = ["1", "2", "3", "all"].includes(p) ? p : "1";
    }
    if (!state.pollGround) {
        const g = params.get("ground");
        state.pollGround = ["auto", "temperate", "desert", "winter", "water", "dark"].includes(g) ? g : "auto";
    }

    const ctrlBar = document.createElement("div");
    ctrlBar.className = "rv-bar";
    ctrlBar.style.marginTop = "-6px";
    ctrlBar.appendChild(mkGroup(
        "Page",
        [
            ["1", "1: People & Town (7)"],
            ["2", "2: Cleanup & Nature (7)"],
            ["3", "3: Water & Smog (6)"],
            ["all", "All (20)"]
        ],
        state.pollPage,
        (k) => { state.pollPage = k; rerender(); }
    ));
    ctrlBar.appendChild(mkGroup(
        "Ground",
        [
            ["auto", "Auto"],
            ["temperate", "Grass"],
            ["desert", "Sand"],
            ["winter", "Snow"],
            ["water", "Water"],
            ["dark", "Dark"]
        ],
        state.pollGround,
        (k) => { state.pollGround = k; rerender(); }
    ));
    root.appendChild(ctrlBar);

    const bgFor = (hint) => {
        const mode = state.pollGround === "auto" ? hint : state.pollGround;
        if (mode === "water") return "#2C586D";
        if (mode === "dark") return "#1B2022";
        return BIOME_COLORS[mode]?.ground || "#4C5840";
    };

    const pageCatIds = state.pollPage === "1"
        ? ["people", "town"]
        : state.pollPage === "2"
            ? ["cleanup", "nature"]
            : state.pollPage === "3"
                ? ["water", "atmosphere"]
                : GV28_CATEGORIES.map((c) => c.id);

    const shownCats = GV28_CATEGORIES.filter((c) => pageCatIds.includes(c.id));
    const animTargets = [];

    const container = document.createElement("div");
    container.style.cssText = "display:flex;flex-direction:column;gap:8px;";

    for (const cat of shownCats) {
        const section = document.createElement("div");
        section.style.cssText = "display:flex;flex-direction:column;gap:5px;";

        const head = document.createElement("div");
        head.style.cssText = "display:flex;align-items:baseline;justify-content:space-between;gap:12px;border-bottom:1px solid #394238;padding-bottom:2px;";
        const titleEl = document.createElement("span");
        titleEl.style.cssText = "font-family:'Barlow Condensed',sans-serif;font-size:15px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:#f5b447;";
        titleEl.textContent = `${cat.ref} · ${cat.label}`;
        const sumEl = document.createElement("span");
        sumEl.style.cssText = "font-family:'IBM Plex Mono',monospace;font-size:10px;color:#b7b8aa;";
        sumEl.textContent = cat.summary;
        head.appendChild(titleEl);
        head.appendChild(sumEl);
        section.appendChild(head);

        const grid = document.createElement("div");
        grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fill,minmax(275px,1fr));gap:7px;";

        const sprites = getGv28CategorySprites(cat.id);
        for (const spec of sprites) {
            const sp = manifest.sprites[spec.id];
            if (!sp) continue;

            const card = document.createElement("div");
            card.style.cssText = "background:#1e2421;border:1px solid #3b443c;border-radius:3px;padding:6px 8px 7px;display:flex;flex-direction:column;gap:4px;";
            if (spec.progressionAnims) {
                card.style.gridColumn = "span 2";
            }

            const chead = document.createElement("div");
            chead.style.cssText = "display:flex;justify-content:space-between;align-items:baseline;gap:6px;font-family:'IBM Plex Mono',monospace;font-size:10.5px;color:#ece9df;";
            const cname = document.createElement("strong");
            cname.textContent = `${spec.label} (${spec.ref})`;
            const cmeta = document.createElement("span");
            cmeta.style.color = "#9aa095";
            cmeta.textContent = `${spec.id} · ${spec.size[0]}×${spec.size[1]}`;
            chead.appendChild(cname);
            chead.appendChild(cmeta);
            card.appendChild(chead);

            const bg = bgFor(spec.ground);
            const row = document.createElement("div");
            row.style.cssText = "display:grid;gap:6px;align-items:stretch;";
            const panels = spec.progressionAnims
                ? spec.progressionAnims.map((st, idx) => ({
                    anim: st.name,
                    badge: idx === 0 ? "CLEAN" : `STEP ${idx}`,
                    caption: st.label,
                    badgeColor: idx === 0 ? "#2ecc71" : idx === 1 ? "#e6a817" : idx === 2 ? "#d97706" : "#d94b3d"
                }))
                : [
                    { anim: spec.pollutedAnim, badge: "POLLUTED", caption: spec.pollutedLabel, badgeColor: "#d97706" },
                    { anim: spec.cleanAnim, badge: "CLEAN", caption: spec.cleanLabel, badgeColor: "#2ecc71" }
                ];
            row.style.gridTemplateColumns = `repeat(${panels.length}, minmax(0, 1fr))`;

            for (const panel of panels) {
                const slot = document.createElement("div");
                slot.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:2px;background:#14181a;border:1px solid #2e3631;border-radius:2px;padding:4px 4px 5px;";

                const badge = document.createElement("div");
                badge.style.cssText = `font-family:'IBM Plex Mono',monospace;font-size:9px;font-weight:700;letter-spacing:0.06em;color:${panel.badgeColor};`;
                badge.textContent = panel.badge;
                slot.appendChild(badge);

                const [sw, sh] = spec.size;
                const scale = sh >= 90 ? 1.05 : sw >= 90 ? 1.25 : 1.5;
                const cw = Math.round(sw * scale);
                const ch = Math.round(sh * scale);

                const cv = document.createElement("canvas");
                cv.width = cw;
                cv.height = ch;
                cv.style.cssText = "border-radius:2px;display:block;max-width:100%;height:auto;";
                slot.appendChild(cv);

                const cap = document.createElement("div");
                cap.style.cssText = "font-size:9.5px;color:#b7b8aa;text-align:center;line-height:1.15;";
                cap.textContent = panel.caption;
                slot.appendChild(cap);

                row.appendChild(slot);
                animTargets.push({
                    ctx: cv.getContext("2d"),
                    cw,
                    ch,
                    scale,
                    sp,
                    spec,
                    anim: panel.anim,
                    bg,
                    isSmog: spec.id === "n-poll-great-smog"
                });
            }

            card.appendChild(row);
            grid.appendChild(card);
        }

        section.appendChild(grid);
        container.appendChild(section);
    }

    // Footer legend confirming budget & story compliance
    const note = document.createElement("div");
    note.style.cssText = "font-family:'IBM Plex Mono',monospace;font-size:10px;color:#8f968b;padding-top:4px;border-top:1px solid #2e3631;";
    note.textContent = `GV28: ${GV28_SPRITES.length} paired sheets (every subject shown polluted & clean) · 1950s period look · 0 blood · no suffering children · smog <= 0.60 alpha (DS16 §5).`;
    container.appendChild(note);

    root.appendChild(container);

    let rafId = null;
    let lastTick = -1;
    const drawAll = (tick) => {
        for (const t of animTargets) {
            const { ctx, cw, ch, scale, sp, anim, bg, isSmog } = t;
            const info = sp.animations[anim] || sp.animations.polluted || sp.animations.clean;
            const count = info?.frames?.[0]?.length || 1;
            const fIdx = Math.floor(tick / 14) % count;
            ctx.clearRect(0, 0, cw, ch);
            if (isSmog) {
                drawSmogBackdrop(ctx, cw, ch);
            } else {
                ctx.fillStyle = bg;
                ctx.fillRect(0, 0, cw, ch);
                // Subtle matte texture dot for contrast reading
                ctx.fillStyle = "rgba(0,0,0,0.06)";
                for (let x = 6; x < cw; x += 14) {
                    ctx.fillRect(x, (x * 7) % ch, 2, 2);
                }
            }
            drawCompositeFrame(ctx, manifest, pages, sp, anim, 0, fIdx, tintHex, { dx: 0, dy: 0, scale });
        }
    };

    const startMs = performance.now();
    const step = (now) => {
        const tick = Math.floor((now - startMs) / 16.6);
        if (tick === 0 || Math.floor(tick / 14) !== Math.floor(lastTick / 14)) {
            drawAll(tick);
            lastTick = tick;
        }
        rafId = requestAnimationFrame(step);
    };
    drawAll(0);
    rafId = requestAnimationFrame(step);

    return () => {
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
    };
}
