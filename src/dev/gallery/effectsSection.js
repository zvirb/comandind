import { EXPLOSIONS, WEAPON_EFFECTS } from "../../theme/index.js";
import { el } from "../../ui/kit/controls.js";
import { drawExplosion, drawShot } from "./effectsArt.js";
import { drawGround } from "./terrainArt.js";
import { animate, art, figure, row } from "./helpers.js";

const GROUNDS = [];

/** Ground to draw effects on, half grass and half earth, prepared once per size. */
function ground(ctx, w, h) {
    let entry = GROUNDS.find((g) => g.width === w && g.height === h);
    if (!entry) {
        entry = document.createElement("canvas");
        entry.width = w;
        entry.height = h;
        drawGround(entry.getContext("2d"), w, h, "temperate", (x) => x > 4);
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
    body.append(el("h3", { class: "font-heading" }, "Weapons"), row(...shots), el("h3", { class: "font-heading" }, "Explosions, five moments each"), ...strips);
    if (reducedMotion) return undefined;
    return animate((now) => live.forEach(([ctx, paint, loop], i) => paint(ctx, ((now + i * 130) % loop) / loop)));
}

export const sections = { effects: { title: "Effects", row: "DS16", render: effects } };
