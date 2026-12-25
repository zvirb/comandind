/** Cameo pictures for the gallery, framed as DS14 describes. */
import { drawBuilding, drawUnit } from "./blockouts.js";

const BUILDINGS = { hq: ["hq", 3, 3, 0.52], power: ["power", 2, 2, 0.74], turret: ["turret", 1, 1, 1.35] };
const BACKDROP = { factionA: ["#5b6152", "#2c332d"], factionB: ["#4d5968", "#232a33"], factionC: ["#546270", "#27313b"] };

/** Returns `(ctx, width, height)` for `cameo({ drawArt })`. */
export function cameoArt(role, faction, team = 0) {
    return (ctx, width, height) => {
        const sky = ctx.createLinearGradient(0, 0, 0, height);
        sky.addColorStop(0, BACKDROP[faction][0]);
        sky.addColorStop(1, BACKDROP[faction][1]);
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
        ctx.fillRect(0, height * 0.72, width, height * 0.28);
        if (BUILDINGS[role]) {
            const [model, w, h, s] = BUILDINGS[role];
            ctx.save();
            ctx.translate(width / 2, height * 0.56);
            ctx.scale(s, s);
            drawBuilding(ctx, -w * 24, -h * 24 + 6, model, w, h, faction, { team });
            ctx.restore();
        } else {
            const infantry = ["rifle", "rocket", "engineer"].includes(role);
            const large = ["heavy-tank", "special-1", "builder", "bomber"].includes(role);
            drawUnit(ctx, width / 2 - (infantry ? 0 : 6), height * (infantry ? 0.86 : 0.64), role, faction, { team, scale: infantry ? 3.6 : large ? 1.5 : 2 });
        }
    };
}
