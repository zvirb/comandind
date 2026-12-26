import { EXPLOSIONS, WEAPON_EFFECTS } from "../../theme/index.js";
import { el } from "../../ui/kit/controls.js";
import { drawBuildingDamageState, drawDamageSmoke, drawExplosion, drawFireLoop, drawShot } from "./effectsArt.js";
import { drawGround } from "./terrainArt.js";
import { animate, art, figure, row } from "./helpers.js";

const GROUNDS = [];

/** Ground to draw effects on, prepared once per size and biome. */
function ground(ctx, w, h, biome = "temperate") {
    let entry = GROUNDS.find((g) => g.width === w && g.height === h && g.biome === biome);
    if (!entry) {
        entry = document.createElement("canvas");
        entry.width = w;
        entry.height = h;
        drawGround(entry.getContext("2d"), w, h, biome, (x) => x > 4);
        GROUNDS.push(entry);
    }
    ctx.drawImage(entry, 0, 0, w, h);
}

function effects(body, { reducedMotion }) {
    const live = [];
    const shots = Object.keys(WEAPON_EFFECTS).map((weapon) => {
        const paint = (ctx, t) => { ground(ctx, 300, 68); drawShot(ctx, weapon, 30, 250, 42, t); };
        // The still shows the moment that says most: beams mid-fire, the rest just before impact.
        const canvas = art(300, 68, (ctx) => paint(ctx, WEAPON_EFFECTS[weapon].family === "arc" ? 0.3 : 0.34));
        live.push([canvas.getContext("2d"), paint, 1800]);
        return figure(canvas, `${weapon}: ${WEAPON_EFFECTS[weapon].family}`);
    });
    const strips = Object.entries(EXPLOSIONS).map(([size, e]) => {
        const cell = Math.max(70, e.radius * 2.7);
        const times = [e.flash * 0.6, e.fire * 0.3, e.fire * 0.75, e.fire + (e.clear - e.fire) * 0.25, e.fire + (e.clear - e.fire) * 0.65];
        return figure(art(cell * times.length, cell, (ctx, w, h) => {
            ground(ctx, w, h);
            times.forEach((ms, i) => drawExplosion(ctx, cell * (i + 0.5), h * 0.58, size, ms));
        }), `${size}: ${e.radius} px radius, fire out at ${e.fire} ms, view clear at ${e.clear} ms`);
    });

    // GV04: smoke, fire and building damage loops checked across grass, sand, and snow (DS14 §5, DS16 §4-7)
    const smokeCards = ["temperate", "desert", "winter"].map((biome) => {
        const paint = (ctx, t) => {
            ground(ctx, 132, 92, biome);
            drawDamageSmoke(ctx, 24, 78, t, false);
            drawDamageSmoke(ctx, 76, 80, t, true);
        };
        const canvas = art(132, 92, (ctx) => paint(ctx, 0.25));
        live.push([canvas.getContext("2d"), paint, 1000]);
        return figure(canvas, `Smoke (${biome}): thin / heavy`);
    });
    const fireCards = ["temperate", "desert", "winter"].map((biome) => {
        const paint = (ctx, t) => {
            ground(ctx, 132, 92, biome);
            drawFireLoop(ctx, 36, 78, t, 0.68);
            drawFireLoop(ctx, 90, 80, t, 1.0);
        };
        const canvas = art(132, 92, (ctx) => paint(ctx, 0.16));
        live.push([canvas.getContext("2d"), paint, 500]);
        return figure(canvas, `Fire 12 fps (${biome}): small / large`);
    });
    const damageCards = [
        ["intact", "Intact (>60%)"],
        ["damaged", "Damaged (60–26%)"],
        ["critical", "Critical (<=25%)"],
        ["destroyed", "Destroyed (rubble)"]
    ].map(([state, label]) => {
        const paint = (ctx, t) => {
            ground(ctx, 128, 104, "temperate");
            drawBuildingDamageState(ctx, 64, 68, state, t);
        };
        const canvas = art(128, 104, (ctx) => paint(ctx, 0.35));
        live.push([canvas.getContext("2d"), paint, 1000]);
        return figure(canvas, label);
    });

    const gv04Heading = el("h3", { id: "gv04-damage-effects", class: "font-heading" }, "Smoke, fire and building damage (GV04)");
    body.append(
        el("h3", { class: "font-heading" }, "Weapons"),
        row(...shots),
        el("h3", { class: "font-heading" }, "Explosions, five moments each"),
        ...strips,
        gv04Heading,
        row(...smokeCards),
        row(...fireCards),
        row(...damageCards)
    );
    if (reducedMotion) return undefined;
    return animate((now) => live.forEach(([ctx, paint, loop], i) => paint(ctx, ((now + i * 130) % loop) / loop)));
}

export const sections = { effects: { title: "Effects", row: "DS16", render: effects } };
