/** Drawing helpers shared by the gallery's canvas sections. */
import { el } from "../../ui/kit/controls.js";

const DPR = 2;

/** A canvas drawn at 2x, sized in CSS px. `paint(ctx, width, height)` uses CSS px. */
export function art(width, height, paint, className = "art") {
    const canvas = el("canvas", { class: className, width: width * DPR, height: height * DPR, style: `width:${width}px;height:${height}px` });
    const ctx = canvas.getContext("2d");
    ctx.scale(DPR, DPR);
    paint(ctx, width, height);
    return canvas;
}

export const figure = (content, caption) => el("figure", {}, content, el("figcaption", {}, caption));
export const row = (...children) => el("div", { class: "gallery__row" }, ...children);

/** Fill (and outline) a polygon given as [[x, y], ...]. */
export function poly(ctx, points, fill, stroke, lineWidth = 1) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
    }
    if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
    }
}

/** Small repeatable random generator, so previews look the same every time. */
export function seeded(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Lighten (amount > 0) or darken (amount < 0) a "#rrggbb" colour. */
export function shade(hex, amount) {
    const n = parseInt(hex.slice(1), 16);
    const mix = (v) => Math.round(amount > 0 ? v + (255 - v) * amount : v * (1 + amount));
    return `rgb(${mix(n >> 16)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}

/** Run `frame(ms)` every animation frame until the returned function is called. */
export function animate(frame) {
    let id = requestAnimationFrame(function tick(now) {
        frame(now);
        id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
}
