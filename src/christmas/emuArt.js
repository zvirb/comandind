import * as PIXI from "pixi.js";

/**
 * Original emu art, drawn in code. An emu is a still body with legs and neck
 * redrawn each frame so it can run, peck and flap. It faces right; the origin
 * is on the ground between its feet.
 */

const COLOURS = {
    outline: 0x2b1d14,
    feather: 0x6b4a32,
    featherDark: 0x4a3222,
    featherLight: 0x93704c,
    featherLoose: 0xd9b88f,
    skin: 0x5f9fb8,
    leg: 0x8a7a63,
    beak: 0x2f2a26,
    eye: 0xffa62b,
    ribbon: 0xffd24a,
    tinsel: 0xffd24a,
    baubles: [0xd8322f, 0x2e9e5b, 0x3f7fd1]
};

const LOOT_SCALE = 0.62;
const HIP = { x: -2, y: -26 };
const NECK_BASE = { x: 13, y: -36 };

export class EmuView {
    constructor(kind) {
        this.kind = kind;
        this.container = new PIXI.Container();
        this.shadow = drawShadow();
        this.figure = new PIXI.Container();
        this.legs = new PIXI.Graphics();
        this.body = drawBody();
        this.neck = new PIXI.Graphics();
        this.head = drawHead(kind);
        this.loot = new PIXI.Container();
        this.loot.addChild(new PIXI.Graphics().lineStyle(2, COLOURS.ribbon).moveTo(0, 0).lineTo(0, 9));
        this.present = new PIXI.Sprite();
        this.present.anchor.set(0.5, 0);
        this.present.position.y = 5;
        this.present.scale.set(LOOT_SCALE);
        this.loot.addChild(this.present);
        this.figure.addChild(this.legs, this.neck, this.body, this.head, this.loot);
        this.container.addChild(this.shadow, this.figure);
        this.scale = kind === "kev" ? 1.6 : 1;
    }

    /** `time` is seconds since the round began; `lootTexture` is the present in its beak. */
    draw(emu, time, lootTexture = null) {
        const running = emu.speed > 0;
        const panicking = emu.state === "panic";
        const bob = running ? Math.abs(Math.sin(emu.stride)) * 3 : 0;
        const hop = emu.shrug > 0 ? Math.abs(Math.sin(emu.shrug * 9)) * 8 : 0;

        this.container.position.set(emu.x, emu.y);
        this.figure.scale.set(emu.facing * this.scale, this.scale);
        this.figure.y = -(bob + hop) * this.scale;
        this.shadow.scale.set(this.scale);

        this.drawLegs(emu.stride, running);
        this.body.rotation = panicking ? 0.12 : Math.sin(emu.stride * 2) * 0.03;

        const head = this.headPosition(emu, time);
        this.drawNeck(head);
        this.head.position.set(head.x, head.y);
        this.head.rotation = emu.state === "peck" ? 1.0 : panicking ? -0.35 : 0;

        this.loot.visible = emu.crateId !== null;
        if (lootTexture) this.present.texture = lootTexture;
        this.loot.position.set(head.x + 13, head.y + 3);
        this.loot.rotation = Math.sin(emu.stride) * 0.25;
    }

    headPosition(emu, time) {
        if (emu.state === "peck") return { x: 32, y: -14 + Math.sin(time * 26) * 7 };
        if (emu.state === "panic") return { x: 15 + Math.sin(time * 30) * 4, y: -72 };
        if (emu.state === "loiter") return { x: 20 + Math.sin(time * 2 + emu.id) * 4, y: -66 };
        // Emus lead with the head: it slides forward and back with the stride
        return { x: 25 + Math.sin(emu.stride * 2) * 3, y: -62 };
    }

    drawLegs(stride, running) {
        this.legs.clear();
        for (const [phase, colour] of [[Math.PI, COLOURS.featherDark], [0, COLOURS.leg]]) {
            const swing = running ? Math.sin(stride + phase) : phase ? -0.25 : 0.25;
            const lift = running ? Math.max(0, Math.cos(stride + phase)) * 9 : 0;
            const foot = { x: HIP.x + swing * 15, y: -lift };
            const knee = { x: (HIP.x + foot.x) / 2 - 5, y: (HIP.y + foot.y) / 2 };
            this.legs.lineStyle({ width: 4, color: colour, cap: PIXI.LINE_CAP.ROUND, join: PIXI.LINE_JOIN.ROUND });
            this.legs.moveTo(HIP.x, HIP.y).lineTo(knee.x, knee.y).lineTo(foot.x, foot.y);
            this.legs.lineStyle({ width: 3, color: colour, cap: PIXI.LINE_CAP.ROUND });
            this.legs.moveTo(foot.x - 2, foot.y).lineTo(foot.x + 8, foot.y);
        }
    }

    drawNeck(head) {
        const bend = { x: NECK_BASE.x + 9, y: (NECK_BASE.y + head.y) / 2 + 8 };
        this.neck.clear();
        for (const [width, color] of [[11, COLOURS.outline], [8, COLOURS.featherDark], [4, COLOURS.skin]]) {
            this.neck.lineStyle({ width, color, cap: PIXI.LINE_CAP.ROUND, join: PIXI.LINE_JOIN.ROUND });
            this.neck.moveTo(NECK_BASE.x, NECK_BASE.y).quadraticCurveTo(bend.x, bend.y, head.x, head.y);
        }
    }

    destroy() {
        if (!this.container.destroyed) this.container.destroy({ children: true });
    }
}

function drawShadow() {
    return new PIXI.Graphics().beginFill(0x000000, 0.22).drawEllipse(2, 0, 24, 6).endFill();
}

function drawBody() {
    const g = new PIXI.Graphics();
    g.lineStyle(2, COLOURS.outline).beginFill(COLOURS.feather);
    // A shaggy haystack: high back, drooping tail
    g.moveTo(17, -40)
        .bezierCurveTo(8, -52, -16, -52, -26, -36)
        .lineTo(-33, -24).lineTo(-25, -26).lineTo(-26, -17).lineTo(-17, -22)
        .lineTo(-14, -15).lineTo(-7, -21).lineTo(0, -15).lineTo(5, -21)
        .bezierCurveTo(16, -22, 22, -31, 17, -40)
        .endFill();
    const strands = [
        [-18, -40, COLOURS.featherLight], [-9, -44, COLOURS.featherLight], [1, -43, COLOURS.featherLight],
        [-22, -32, COLOURS.featherDark], [-13, -34, COLOURS.featherDark], [-3, -34, COLOURS.featherDark],
        [6, -35, COLOURS.featherLight], [-8, -27, COLOURS.featherDark], [3, -27, COLOURS.featherDark]
    ];
    for (const [x, y, color] of strands) {
        g.lineStyle({ width: 2.5, color, cap: PIXI.LINE_CAP.ROUND });
        g.moveTo(x, y).quadraticCurveTo(x - 4, y + 2, x - 8, y + 8);
    }
    return g;
}

function drawHead(kind) {
    const g = new PIXI.Graphics();
    g.lineStyle(2, COLOURS.outline);
    g.beginFill(COLOURS.beak).drawPolygon([5, -4, 17, 1, 5, 4]).endFill();
    g.beginFill(COLOURS.skin).drawEllipse(1, 0, 8, 7).endFill();
    g.lineStyle(1, COLOURS.outline).beginFill(COLOURS.eye).drawCircle(3, -2, 3.2).endFill();
    g.lineStyle(0).beginFill(0x000000).drawCircle(4, -2, 1.5).endFill();
    // Permanently outraged eyebrow
    g.lineStyle({ width: 2, color: COLOURS.outline, cap: PIXI.LINE_CAP.ROUND }).moveTo(-1, -7).lineTo(7, -4);
    if (kind === "kev") {
        drawTinselCrown(g);
    } else {
        g.lineStyle({ width: 2, color: COLOURS.outline, cap: PIXI.LINE_CAP.ROUND });
        for (const [x, y] of [[-7, -12], [-3, -14], [2, -13]]) g.moveTo(-1, -6).lineTo(x, y);
    }
    return g;
}

/** Big Kev wears what he has pinched: a loop of tinsel, baubles and a tree star. */
function drawTinselCrown(g) {
    g.lineStyle({ width: 5, color: COLOURS.tinsel, cap: PIXI.LINE_CAP.ROUND }).moveTo(-7, -6).lineTo(7, -8);
    g.lineStyle(0);
    COLOURS.baubles.forEach((colour, i) => g.beginFill(colour).drawCircle(-5 + i * 5, -6, 2).endFill());
    g.lineStyle(1.5, COLOURS.outline).beginFill(COLOURS.tinsel);
    const star = [];
    for (let i = 0; i < 10; i++) {
        const radius = i % 2 ? 3 : 7;
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        star.push(Math.cos(angle) * radius, -16 + Math.sin(angle) * radius);
    }
    g.drawPolygon(star).endFill();
}

export function drawFeather() {
    const g = new PIXI.Graphics();
    g.lineStyle(1, COLOURS.outline).beginFill(COLOURS.featherLoose).drawEllipse(0, 0, 9, 3.5).endFill();
    g.moveTo(-12, 0).lineTo(6, 0);
    return g;
}

export function drawExclamation() {
    const text = new PIXI.Text("!", {
        fontFamily: "Arial, sans-serif",
        fontSize: 34,
        fontWeight: "900",
        fill: COLOURS.tinsel,
        stroke: COLOURS.outline,
        strokeThickness: 6
    });
    text.anchor.set(0.5, 1);
    return text;
}
