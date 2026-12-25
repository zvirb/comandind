import { TILE, buildingFrame } from "../../theme/index.js";
import { el } from "../../ui/kit/controls.js";
import { drawBuilding } from "./blockouts.js";
import { cameoArt } from "./cameoArt.js";
import { art, figure, row } from "./helpers.js";

const GROUND = "#5A6648";
const FACTIONS = [["factionA", "Ironwork"], ["factionB", "Slipstream"], ["factionC", "Voltaic"]];

function stage(role, w, h, faction, options = {}, ground = GROUND) {
    const width = w * TILE + 56;
    const height = h * TILE + 92;
    return art(width, height, (ctx) => {
        ctx.fillStyle = ground;
        ctx.fillRect(0, 0, width, height);
        drawBuilding(ctx, 24, height - h * TILE - 24, role, w, h, faction, options);
    });
}

function frameDiagram() {
    const [w, h] = [2, 2];
    const { size, anchor } = buildingFrame(w, h);
    const zoom = 1.5;
    return art(330, size[1] * zoom + 30, (ctx) => {
        ctx.fillStyle = GROUND;
        ctx.fillRect(0, 0, 330, size[1] * zoom + 30);
        ctx.translate(20, 15);
        ctx.scale(zoom, zoom);
        const top = size[1] - 8 - h * TILE;
        drawBuilding(ctx, 8, top, "power", w, h, "factionA");
        ctx.strokeStyle = "#F8FAFC";
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(0, 0, size[0], size[1]);
        ctx.setLineDash([]);
        ctx.strokeStyle = "#34D399";
        ctx.strokeRect(8, top, w * TILE, h * TILE);
        ctx.fillStyle = "#F87171";
        ctx.beginPath();
        ctx.arc(size[0] * anchor[0], size[1] * anchor[1], 3.5, 0, 7);
        ctx.fill();
        ctx.fillStyle = "#F8FAFC";
        ctx.font = "600 8px 'IBM Plex Mono'";
        ctx.fillText(`frame ${size.join("x")}`, size[0] + 6, 10);
        ctx.fillText("head room", size[0] + 6, top / 2 + 4);
        ctx.fillStyle = "#A7F3D0";
        ctx.fillText(`ground ${w * TILE}x${h * TILE}`, size[0] + 6, top + 20);
        ctx.fillStyle = "#FECACA";
        ctx.fillText("anchor", size[0] + 6, size[1] * anchor[1] + 3);
    });
}

function buildings(body, { faction }) {
    const heading = (text) => el("h3", { class: "font-heading" }, text);
    body.append(
        el("p", {}, "Block-outs that show the rules. The final models are made in the graphics rows."),
        heading("Same role, three factions"),
        ...FACTIONS.map(([id, name]) => row(figure(stage("hq", 3, 3, id), `${name} headquarters`), figure(stage("power", 2, 2, id), `${name} power plant`), figure(stage("turret", 1, 1, id), `${name} turret`))),
        heading("Silhouette test"),
        ...FACTIONS.map(([id, name]) => row(...["hq", "power", "turret"].map((role) => figure(stage(role, { hq: 3, power: 2, turret: 1 }[role], { hq: 3, power: 2, turret: 1 }[role], id, { black: true }, "#A3A89C"), `${name} ${role}`)))),
        heading("Build-up"),
        row(...[0.12, 0.4, 0.7, 1].map((raise, i) => figure(stage("power", 2, 2, faction, { raise }), ["Plate and frame", "Rising", "Nearly up", "Finished"][i]))),
        heading("Damage"),
        row(...[["intact", "Intact, above 60%"], ["damaged", "Damaged, 60% to 26%"], ["critical", "Critical, 25% and below"], ["destroyed", "Destroyed"]].map(([damage, label]) => figure(stage("power", 2, 2, faction, { damage }), label))),
        heading("Frame, footprint and cameo"),
        row(figure(frameDiagram(), "The green ground plate fills the footprint exactly. Height goes into the head room above it."),
            figure(art(288, 216, (ctx) => { ctx.scale(2, 2); cameoArt("power", faction)(ctx, 144, 108); }), "Cameo picture, 144 x 108, shown here at twice its size")));
}

export const sections = { buildings: { title: "Buildings", row: "DS14", render: buildings } };
