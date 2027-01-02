/**
 * Isolated `?debug=roster&view=characters` QA viewer module for GV31.
 * Shows all 36 bespoke Three.js 3D HD PBR First War character sprites
 * (built on GV30, exact 50° oblique ortho, (-8,12,-8) sun, 4x SS,
 * zero red-cross emblems, 0 clip 2 px outer ring).
 *
 * Keeps `src/dev/rosterViewer.js` diff down to a minimal 1-tab hook.
 */
import { BIOME_COLORS } from "../theme/colors.js";

const CHAR_FACTION_GROUPS = Object.freeze([
    {
        id: "UNCC",
        label: "UN Containment Command (10)",
        ids: [
            "n-char-hollis", "n-char-lindqvist", "n-char-vance-kerr", "n-char-moreau",
            "n-char-kowalski", "n-char-shaw", "n-char-bergstrom", "n-char-boateng",
            "n-char-mansoor", "n-char-conti"
        ]
    },
    {
        id: "NALF",
        label: "Non-Aligned Liberation Front (10 chars · 13 sprites incl. 4 Child ages)",
        ids: [
            "n-char-khalid", "n-char-boutros", "n-char-senussi", "n-char-mehta",
            "n-char-fisherman", "n-char-child-age9", "n-char-child-age12", "n-char-child-age16",
            "n-char-child-age18", "n-char-layla", "n-char-tariq", "n-char-amira", "n-char-youssef"
        ]
    },
    {
        id: "GEC",
        label: "Geneva Energetics Commission (7 chars · 9 sprites incl. 3 Senn titles)",
        ids: [
            "n-char-senn-chemist", "n-char-senn-commissioner", "n-char-senn-chairman",
            "n-char-young-chemist", "n-char-rochat", "n-char-meyer", "n-char-vetter",
            "n-char-steiger", "n-char-favre"
        ]
    },
    {
        id: "CIVIC",
        label: "Civic & Local Leaders on Map (4)",
        ids: [
            "n-char-mahmoud", "n-char-umm-salma", "n-char-zahnd", "n-char-dvorak"
        ]
    }
]);

const CHAR_LABELS = Object.freeze({
    "n-char-hollis": "Hollis · Tea glass",
    "n-char-lindqvist": "Lindqvist · Pale-blue band",
    "n-char-vance-kerr": "Vance-Kerr · Ledger",
    "n-char-moreau": "Moreau · Pale-blue lamp",
    "n-char-kowalski": "Kowalski · Tanker beret",
    "n-char-shaw": "Shaw · Aviator goggles",
    "n-char-bergstrom": "Bergström · Homburg",
    "n-char-boateng": "Boateng · Trowel",
    "n-char-mansoor": "Mansoor · Handset",
    "n-char-conti": "Conti · Satchel",
    "n-char-khalid": "Khalid · Kufiya & SMG",
    "n-char-boutros": "Boutros · Cassock & book",
    "n-char-senussi": "Senussi · Brass kettle",
    "n-char-mehta": "Mehta · Rolled charter",
    "n-char-fisherman": "Fisherman · Compass",
    "n-char-child-age9": "Child (Age 9 · 1947)",
    "n-char-child-age12": "Child (Age 12 · 1950)",
    "n-char-child-age16": "Child (Age 16 · 1954)",
    "n-char-child-age18": "Child (Age 18 · 1956)",
    "n-char-layla": "Layla · Editor visor",
    "n-char-tariq": "Tariq · Telephoto 35mm",
    "n-char-amira": "Amira · Scarf & spanner",
    "n-char-youssef": "Youssef · Headphones",
    "n-char-senn-chemist": "Senn (Chief Chemist)",
    "n-char-senn-commissioner": "Senn (Commissioner)",
    "n-char-senn-chairman": "Senn (Chairman)",
    "n-char-young-chemist": "Young Chemist · Singed sleeve",
    "n-char-rochat": "Rochat · Brochure",
    "n-char-meyer": "Meyer · Marta's card",
    "n-char-vetter": "Vetter · Calipers",
    "n-char-steiger": "Steiger · Swiss M18/40",
    "n-char-favre": "Favre · ASH ledger",
    "n-char-mahmoud": "Mahmoud · Rope coil",
    "n-char-umm-salma": "Umm Salma · Blue sleeve",
    "n-char-zahnd": "Frau Zahnd · Hall keys",
    "n-char-dvorak": "Dvořák · Candle stub"
});

export function hasCharacterSprites(manifest) {
    return Object.keys(manifest?.sprites || {}).some((id) => id.startsWith("n-char-"));
}

function countOuterRingClipped(manifest, pages, sprite) {
    const [sw, sh] = sprite.size;
    const tmp = document.createElement("canvas");
    tmp.width = sw;
    tmp.height = sh;
    const tctx = tmp.getContext("2d");
    let hits = 0;

    for (const anim of Object.values(sprite.animations || {})) {
        for (const facingFrames of anim.frames || []) {
            for (const fIdx of facingFrames || []) {
                const [bp, bx, by, bw, bh, box, boy] = manifest.frames[fIdx];
                tctx.clearRect(0, 0, sw, sh);
                tctx.drawImage(pages[bp], bx, by, bw, bh, box, boy, bw, bh);
                const d = tctx.getImageData(0, 0, sw, sh).data;
                let clipped = false;
                for (let x = 0; x < sw && !clipped; x++) {
                    if (d[x * 4 + 3] > 0 || d[(sw + x) * 4 + 3] > 0) clipped = true;
                    if (d[((sh - 1) * sw + x) * 4 + 3] > 0 || d[((sh - 2) * sw + x) * 4 + 3] > 0) clipped = true;
                }
                for (let y = 0; y < sh && !clipped; y++) {
                    if (d[(y * sw) * 4 + 3] > 0 || d[(y * sw + 1) * 4 + 3] > 0) clipped = true;
                    if (d[(y * sw + sw - 1) * 4 + 3] > 0 || d[(y * sw + sw - 2) * 4 + 3] > 0) clipped = true;
                }
                if (clipped) hits++;
            }
        }
    }
    return hits;
}

export function renderCharactersView({ root, state, manifest, pages, mkGroup, drawCompositeFrame, tintHex, rerender }) {
    const animName = ["idle", "walk", "action"].includes(state.charAnim) ? state.charAnim : "idle";
    const groundKey = state.charGround || "temperate";
    const factionFilter = state.charFaction || "ALL";
    const groundHex = groundKey === "dark" ? "#1e2421" : BIOME_COLORS[groundKey].ground;

    const ctrlBar = document.createElement("div");
    ctrlBar.className = "rv-bar";
    ctrlBar.style.marginTop = "-6px";
    ctrlBar.appendChild(mkGroup(
        "Faction",
        [["ALL", "All (36)"], ["UNCC", "UNCC (10)"], ["NALF", "NALF (13)"], ["GEC", "GEC (9)"], ["CIVIC", "Civic (4)"]],
        factionFilter,
        (k) => { state.charFaction = k; rerender(); }
    ));
    ctrlBar.appendChild(mkGroup(
        "Anim",
        [["idle", "Idle"], ["walk", "Walk"], ["action", "Action"]],
        animName,
        (k) => { state.charAnim = k; rerender(); }
    ));
    ctrlBar.appendChild(mkGroup(
        "Ground",
        [["temperate", "Grass"], ["desert", "Sand"], ["winter", "Snow"], ["dark", "Dark"]],
        groundKey,
        (k) => { state.charGround = k; rerender(); }
    ));
    root.appendChild(ctrlBar);

    // Reference banner comparing against GV30 / infantry scale
    const refBar = document.createElement("div");
    refBar.style.cssText = `display:flex;align-items:center;gap:14px;background:#1e2421;border:1px solid #c59b38;border-radius:2px;padding:6px 10px;margin-bottom:10px;`;
    const refIds = ["a-1950-rifle", "n-civ-doctor-nurse-temperate"].filter((id) => manifest.sprites[id]);
    for (const rid of refIds) {
        const sp = manifest.sprites[rid];
        const c = document.createElement("canvas");
        c.width = sp.size[0];
        c.height = sp.size[1];
        c.style.cssText = `background:${groundHex};border:1px solid #525c50;border-radius:2px;`;
        drawCompositeFrame(c.getContext("2d"), manifest, pages, sp, sp.animations.idle ? "idle" : Object.keys(sp.animations)[0], 3, 0, tintHex, { scale: 1 });
        refBar.appendChild(c);
    }
    const note = document.createElement("span");
    note.style.cssText = "font-family:'IBM Plex Mono',monospace;font-size:12px;color:#f5b447;";
    note.textContent = "GV31 bespoke 3D HD PBR sprites on GV30 (50° ortho, sun (-8,12,-8), 4× SS, ppm=8.8, 0 red cross, strict 2 px outer-ring 0-clip)";
    refBar.appendChild(note);
    root.appendChild(refBar);

    // Evolution spotlight strip: Child (4 ages) + Senn (3 titles)
    const evoRow = document.createElement("div");
    evoRow.style.cssText = "display:grid;grid-template-columns:1.35fr 1fr;gap:8px;margin-bottom:10px;";
    for (const [title, ids] of [
        ["The Child from the Roof — 4 Age Stages (9 / 12 / 16 / 18)", ["n-char-child-age9", "n-char-child-age12", "n-char-child-age16", "n-char-child-age18"]],
        ["Dr. Viktor Senn — 3 Titles (1947 / 1949–52 / 1953–56)", ["n-char-senn-chemist", "n-char-senn-commissioner", "n-char-senn-chairman"]]
    ]) {
        const card = document.createElement("div");
        card.className = "rv-card";
        const head = document.createElement("div");
        head.className = "rv-card-head";
        head.innerHTML = `<span style="color:#f5b447;font-weight:700;">${title}</span><span>facing 3 · 100%</span>`;
        card.appendChild(head);
        const strip = document.createElement("div");
        strip.style.cssText = `display:flex;align-items:center;justify-content:space-around;gap:6px;background:${groundHex};border:1px solid #3b443c;border-radius:2px;padding:4px;`;
        for (const id of ids) {
            const sp = manifest.sprites[id];
            if (!sp) continue;
            const wrap = document.createElement("div");
            wrap.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:2px;font-family:'IBM Plex Mono',monospace;font-size:10px;color:#f2efe6;";
            const c = document.createElement("canvas");
            c.width = sp.size[0];
            c.height = sp.size[1];
            drawCompositeFrame(c.getContext("2d"), manifest, pages, sp, animName, 3, 0, tintHex, { scale: 1 });
            wrap.appendChild(c);
            const cap = document.createElement("span");
            cap.textContent = CHAR_LABELS[id] || id;
            wrap.appendChild(cap);
            strip.appendChild(wrap);
        }
        card.appendChild(strip);
        evoRow.appendChild(card);
    }
    root.appendChild(evoRow);

    // Main faction grids
    for (const grp of CHAR_FACTION_GROUPS) {
        if (factionFilter !== "ALL" && factionFilter !== grp.id) continue;
        const header = document.createElement("div");
        header.style.cssText = "font-family:'Barlow Condensed',sans-serif;font-size:16px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#f5b447;border-bottom:1px solid #394238;padding-bottom:2px;margin:8px 0 6px;";
        header.textContent = grp.label;
        root.appendChild(header);

        const grid = document.createElement("div");
        grid.className = "rv-grid";
        grid.style.gridTemplateColumns = "repeat(auto-fill, minmax(230px, 1fr))";

        for (const id of grp.ids) {
            const sp = manifest.sprites[id];
            if (!sp) continue;
            const clipHits = countOuterRingClipped(manifest, pages, sp);
            const card = document.createElement("div");
            card.className = "rv-card";
            card.dataset.charSprite = id;
            const head = document.createElement("div");
            head.className = "rv-card-head";
            head.innerHTML = `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${CHAR_LABELS[id] || id}</span><span style="color:${clipHits === 0 ? "#58B87E" : "#E8685B"};flex-shrink:0;">${clipHits} clip</span>`;
            card.appendChild(head);

            const row = document.createElement("div");
            row.style.cssText = `display:flex;align-items:center;justify-content:space-around;gap:2px;background:${groundHex};border:1px solid #3b443c;border-radius:2px;padding:3px;`;
            for (const f of [0, 2, 4, 6]) {
                const c = document.createElement("canvas");
                c.width = 54;
                c.height = 54;
                drawCompositeFrame(c.getContext("2d"), manifest, pages, sp, animName, f, 0, tintHex, { scale: 54 / sp.size[0] });
                row.appendChild(c);
            }
            card.appendChild(row);
            grid.appendChild(card);
        }
        root.appendChild(grid);
    }
}
