/**
 * GV28 part 3 — Water, Coast & Atmosphere sprites (PL06, PL07, PL09, PL10).
 * Great Smog peak alpha strictly capped <= 0.60 (DS16 §5).
 * Dead fish depicted with restraint: pale silver bellies, ZERO blood.
 */

import {
    clearBorder2px,
    drawCivilian1950,
    drawHazeAura,
    drawLitRect,
    drawShadow,
    hash,
    phaseOf,
    tOf
} from "./drawHelpers.js";

/** PL06 — Coloured river segment: chemical dye & murky scum vs clear blue-teal current. */
export function drawColouredRiver(ctx, { animation = "polluted", frame = 0, frames = 4, width = 64, height = 48 } = {}) {
    const t = tOf(frame, frames);
    const p = phaseOf(frame, frames);
    const polluted = animation !== "clean";

    // Soft river embankment bands top & bottom
    drawLitRect(ctx, 2, 2, 60, 7, polluted ? "#625A48" : "#6D7A52", polluted ? "#746B57" : "#839264", "#3E392E", null);
    drawLitRect(ctx, 2, 39, 60, 7, polluted ? "#585142" : "#63704A", polluted ? "#6B6350" : "#78865C", "#383329", null);

    // Water channel gradient
    const wg = ctx.createLinearGradient(0, 9, 0, 39);
    if (polluted) {
        wg.addColorStop(0, "#75612D");
        wg.addColorStop(0.5, "#8E6F2E");
        wg.addColorStop(1, "#5C4D27");
    } else {
        wg.addColorStop(0, "#2B6E8C");
        wg.addColorStop(0.5, "#3E93B3");
        wg.addColorStop(1, "#265E78");
    }
    ctx.fillStyle = wg;
    ctx.fillRect(2, 9, 60, 30);

    // Current streaks / ripples
    for (let i = 0; i < 6; i++) {
        const y = 13 + i * 4.4;
        const x = 6 + ((hash(i, 11) * 44 + t * 44) % 44);
        ctx.strokeStyle = polluted
            ? (i % 2 === 0 ? "rgba(182, 166, 98, 0.56)" : "rgba(104, 112, 68, 0.52)")
            : "rgba(196, 236, 250, 0.58)";
        ctx.lineWidth = polluted ? 2.0 : 1.3;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(Math.min(59, x + (polluted ? 11 : 9)), y + Math.sin(p + i) * 0.8);
        ctx.stroke();
    }

    if (polluted) {
        // Thick floating scum patches hugging banks
        ctx.fillStyle = "rgba(176, 168, 128, 0.52)";
        ctx.beginPath();
        ctx.ellipse(20 + Math.sin(p) * 2, 12, 11, 2.6, 0, 0, Math.PI * 2);
        ctx.ellipse(44 - Math.sin(p) * 2, 36, 12, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    clearBorder2px(ctx, width, height);
}

/** PL07 — Oil slick patch vs clear rippled water. */
export function drawPollOilSlick(ctx, { animation = "polluted", frame = 0, frames = 4, width = 64, height = 48 } = {}) {
    const p = phaseOf(frame, frames);
    const t = tOf(frame, frames);
    const polluted = animation !== "clean";

    // Water tile swatch
    ctx.fillStyle = polluted ? "#283D4A" : "#357B96";
    ctx.fillRect(3, 3, 58, 42);

    // Gentle concentric ripples
    for (let r = 0; r < 2; r++) {
        const rp = (t + r * 0.5) % 1;
        ctx.strokeStyle = polluted
            ? `rgba(148, 166, 178, ${(1 - rp) * 0.34})`
            : `rgba(206, 240, 252, ${(1 - rp) * 0.54})`;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.ellipse(32, 24, 10 + rp * 16, 6 + rp * 9, 0, 0, Math.PI * 2);
        ctx.stroke();
    }

    if (polluted) {
        const sheen = [
            { c: "rgba(56, 189, 248, 0.48)", rx: 22, ry: 12, ox: 0, oy: 0 },
            { c: "rgba(192, 132, 252, 0.44)", rx: 18.5, ry: 10, ox: 1.6, oy: -1.0 },
            { c: "rgba(52, 211, 153, 0.40)", rx: 15.5, ry: 8.2, ox: -1.4, oy: 1.0 },
            { c: "rgba(251, 191, 36, 0.34)", rx: 12.5, ry: 6.8, ox: 0.6, oy: 0.4 }
        ];
        sheen.forEach((s, i) => {
            ctx.fillStyle = s.c;
            ctx.beginPath();
            ctx.ellipse(32 + s.ox + Math.sin(p + i) * 1.2, 24 + s.oy, s.rx, s.ry, (i - 1.5) * 0.14, 0, Math.PI * 2);
            ctx.fill();
        });
        ctx.fillStyle = "rgba(12, 14, 20, 0.90)";
        ctx.beginPath();
        ctx.ellipse(32, 24, 13.5, 7.2, -0.06, 0, Math.PI * 2);
        ctx.fill();
    } else {
        // Sun glints on crisp clear water
        for (let i = 0; i < 6; i++) {
            const gx = 10 + hash(i, 23) * 44;
            const gy = 8 + hash(i, 37) * 32;
            const gl = 0.45 + 0.45 * Math.sin(p + i * 1.5);
            ctx.fillStyle = `rgba(235, 250, 255, ${gl * 0.72})`;
            ctx.fillRect(gx, gy, 4.5, 1.3);
        }
    }

    clearBorder2px(ctx, width, height);
}

/** PL06 — Washed-up pale silver-bellied dead fish (NO blood!) vs healthy swimming fish in clear water. */
export function drawDeadFish(ctx, { animation = "polluted", frame = 0, frames = 4, width = 64, height = 48 } = {}) {
    const p = phaseOf(frame, frames);
    const polluted = animation !== "clean";

    // Water surface swatch
    ctx.fillStyle = polluted ? "#4C5846" : "#347E9C";
    ctx.fillRect(3, 3, 58, 42);

    const drawFish = (cx, cy, rot, scale, dead) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.scale(scale, scale);

        // Tail fin
        ctx.fillStyle = dead ? "#8E938D" : "#5F8FA8";
        ctx.beginPath();
        ctx.moveTo(-8, 0);
        ctx.lineTo(-13, -4);
        ctx.lineTo(-13, 4);
        ctx.closePath();
        ctx.fill();

        // Body
        const bg = ctx.createLinearGradient(0, -4, 0, 4);
        if (dead) {
            // Pale silver upturned belly — restrained, STRICTLY ZERO blood
            bg.addColorStop(0, "#E4E6E0");
            bg.addColorStop(0.55, "#BFC3BC");
            bg.addColorStop(1, "#7F857D");
        } else {
            bg.addColorStop(0, "#4B758A");
            bg.addColorStop(0.5, "#9FD0E2");
            bg.addColorStop(1, "#E2F2F8");
        }
        ctx.fillStyle = bg;
        ctx.strokeStyle = "rgba(24, 30, 34, 0.72)";
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.ellipse(0, 0, 9.2, 4.0, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Eye (subtle)
        ctx.fillStyle = dead ? "#45494A" : "#182026";
        ctx.beginPath();
        ctx.arc(5.4, dead ? 1.0 : -0.8, 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    };

    if (polluted) {
        // Stained sandy shore edge at top-left
        ctx.fillStyle = "#6E6552";
        ctx.beginPath();
        ctx.moveTo(3, 3);
        ctx.lineTo(36, 3);
        ctx.quadraticCurveTo(20, 14, 3, 24);
        ctx.closePath();
        ctx.fill();
        // 3 pale silver-bellied fish gently lapping near bank
        drawFish(22, 21 + Math.sin(p) * 0.7, 0.35, 1.05, true);
        drawFish(40, 30 + Math.cos(p) * 0.7, -0.25, 0.98, true);
        drawFish(28, 37 + Math.sin(p + 1) * 0.6, 0.12, 0.90, true);
        drawHazeAura(ctx, 32, 26, 26, 16, "114, 118, 76", 0.18);
    } else {
        // Clear blue ripples + 3 healthy swimming fish
        const dx = Math.sin(p) * 2.5;
        drawFish(20 + dx, 18, 0.04, 0.96, false);
        drawFish(39 - dx * 0.8, 26, -0.06, 1.08, false);
        drawFish(25 + dx * 0.6, 35, 0.05, 0.92, false);
        ctx.strokeStyle = "rgba(216, 246, 255, 0.56)";
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.ellipse(26 + dx, 18, 12, 6, 0, 0.2, 1.6);
        ctx.stroke();
    }

    clearBorder2px(ctx, width, height);
}

/** PL09 — Moored floating containment barrier boom holding scum vs clear open water. */
export function drawFloatingBarrier(ctx, { animation = "polluted", frame = 0, frames = 4, width = 96, height = 48 } = {}) {
    const p = phaseOf(frame, frames);
    const polluted = animation !== "clean";

    // Water strip backdrop
    ctx.fillStyle = polluted ? "#2E4652" : "#327A96";
    ctx.fillRect(3, 3, 90, 42);

    if (polluted) {
        // Trapped murky oil/scum collected upstream (above) the bowed boom
        const scum = ctx.createLinearGradient(0, 6, 0, 29);
        scum.addColorStop(0, "rgba(74, 62, 34, 0.72)");
        scum.addColorStop(0.65, "rgba(138, 114, 52, 0.64)");
        scum.addColorStop(1, "rgba(26, 32, 36, 0.86)");
        ctx.fillStyle = scum;
        ctx.beginPath();
        ctx.moveTo(8, 7);
        ctx.lineTo(88, 7);
        ctx.lineTo(88, 22);
        ctx.quadraticCurveTo(48, 34 + Math.sin(p) * 1.4, 8, 22);
        ctx.closePath();
        ctx.fill();
        // Iridescent ribbons inside trapped zone
        ctx.strokeStyle = "rgba(192, 132, 252, 0.45)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(22, 15);
        ctx.quadraticCurveTo(48, 23, 74, 14);
        ctx.stroke();
    } else {
        // Crisp bright blue sun glints on both sides of the boom
        for (let i = 0; i < 6; i++) {
            const gx = 10 + hash(i, 61) * 76;
            const gy = i < 3 ? 11 + i * 3 : 33 + (i - 3) * 3;
            ctx.fillStyle = "rgba(220, 246, 255, 0.52)";
            ctx.fillRect(gx, gy, 7, 1.3);
        }
    }

    // Linked cylindrical 1950s orange-ochre containment floats
    const numSegs = 8;
    for (let i = 0; i < numSegs; i++) {
        const u = i / (numSegs - 1);
        const fx = 10 + u * 76;
        const bow = Math.sin(u * Math.PI) * (polluted ? 8.5 : 3.0);
        const fy = 21 + bow + Math.sin(p + i * 0.65) * 1.1;
        drawShadow(ctx, fx, fy + 3.2, 5.2, 2.0, 0.34);
        drawLitRect(
            ctx, fx - 4.4, fy - 2.6, 8.8, 5.2,
            polluted ? "#C26D2E" : "#E07D2E",
            polluted ? "#DA8C4B" : "#F5A052",
            "#7D4018",
            "rgba(20, 18, 16, 0.78)"
        );
        // Canvas collar strap
        ctx.fillStyle = "#2E2C28";
        ctx.fillRect(fx - 0.8, fy - 2.8, 1.6, 5.6);
    }

    // Mooring anchor buoys at each end
    for (const bx of [7, 89]) {
        ctx.fillStyle = "#484E54";
        ctx.beginPath();
        ctx.arc(bx, 21, 3.0, 0, Math.PI * 2);
        ctx.fill();
    }

    clearBorder2px(ctx, width, height);
}

/** PL09 — Coastal shoreline beach cleanup: bagging tarred debris vs clean sunlit sand & tidy drums. */
export function drawBeachCleanup(ctx, { animation = "polluted", frame = 0, frames = 4, width = 96, height = 64 } = {}) {
    const p = phaseOf(frame, frames);
    const polluted = animation !== "clean";

    // Water band top, sand band below
    ctx.fillStyle = polluted ? "#36505A" : "#3589AA";
    ctx.fillRect(3, 3, 90, 22);
    // Shoreline foam edge
    ctx.fillStyle = polluted ? "rgba(176, 170, 148, 0.56)" : "rgba(232, 248, 255, 0.78)";
    ctx.beginPath();
    ctx.moveTo(3, 21);
    for (let x = 3; x <= 93; x += 15) {
        ctx.lineTo(x, 22 + Math.sin(p + x * 0.1) * 1.6);
    }
    ctx.lineTo(93, 26);
    ctx.lineTo(3, 26);
    ctx.closePath();
    ctx.fill();

    // Sand beach
    const sg = ctx.createLinearGradient(0, 23, 0, 61);
    if (polluted) {
        sg.addColorStop(0, "#756850");
        sg.addColorStop(1, "#9E8B6B");
    } else {
        sg.addColorStop(0, "#C9B38A");
        sg.addColorStop(1, "#DFCEAA");
    }
    ctx.fillStyle = sg;
    ctx.fillRect(3, 24, 90, 37);

    // Recovery steel drums on right side
    for (const dx of [73, 82]) {
        drawShadow(ctx, dx + 3.5, 51, 5.2, 2.0, 0.34);
        drawLitRect(
            ctx, dx, 38, 7, 13,
            polluted ? "#6B5E4E" : "#3A8E62",
            polluted ? "#827462" : "#5AB483",
            polluted ? "#423A30" : "#245E40"
        );
        ctx.fillStyle = "#2E3236";
        ctx.fillRect(dx, 42, 7, 1.2);
        ctx.fillRect(dx, 47, 7, 1.2);
    }

    if (polluted) {
        // Tar patches & scattered debris
        ctx.fillStyle = "rgba(28, 26, 22, 0.72)";
        ctx.beginPath();
        ctx.ellipse(24, 48, 9, 3.8, 0.1, 0, Math.PI * 2);
        ctx.ellipse(52, 41, 10, 3.4, -0.08, 0, Math.PI * 2);
        ctx.fill();
        // Filled burlap sack
        drawLitRect(ctx, 35, 44, 7, 6.5, "#6E604A", "#8A7A60", "#4A4030");
        // Two adult volunteers actively raking/bagging
        drawCivilian1950(ctx, 21, 52, {
            scale: 0.92,
            coat: "#5C6872",
            coatHi: "#7C8A96",
            coatLo: "#3E474E",
            hatStyle: "flatcap",
            mask: true,
            stoop: 0.25 + Math.sin(p) * 0.08,
            rightArm: "rake"
        });
        ctx.strokeStyle = "#5D462F";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(25, 40);
        ctx.lineTo(31 + Math.sin(p) * 1.8, 50);
        ctx.stroke();

        drawCivilian1950(ctx, 51, 52, {
            scale: 0.92,
            coat: "#6B6452",
            coatHi: "#867E69",
            coatLo: "#4A4438",
            hatStyle: "cloche",
            skirt: true,
            mask: true,
            stoop: 0.30,
            leftArm: "bag"
        });
    } else {
        // Clean sand, two calm satisfied adult volunteers standing upright
        drawCivilian1950(ctx, 24, 52, {
            scale: 0.92,
            coat: "#5B7D8F",
            coatHi: "#7FA5B8",
            coatLo: "#3B5360",
            hatStyle: "flatcap",
            mask: false,
            stoop: 0
        });
        drawCivilian1950(ctx, 50, 52, {
            scale: 0.92,
            coat: "#C47D64",
            coatHi: "#DE9C84",
            coatLo: "#8C5440",
            hatStyle: "cloche",
            skirt: true,
            mask: false,
            stoop: 0
        });
    }

    clearBorder2px(ctx, width, height);
}

/** PL10 — Yellow-black 1950s London Great Smog overlay (strictly <= 0.60 alpha!) vs clear air glint. */
export function drawGreatSmog(ctx, { animation = "polluted", frame = 0, frames = 4, width = 96, height = 64 } = {}) {
    const p = phaseOf(frame, frames);
    const polluted = animation !== "clean";

    if (polluted) {
        // Layered billowing pea-souper yellow-black smoke — mathematically capped <= 0.58 alpha (DS16 §5)
        const img = ctx.createImageData(width, height);
        const d = img.data;
        const maxAlpha = 0.58;
        for (let y = 2; y < height - 2; y++) {
            const v = y / height;
            const fy = Math.min(1, Math.min((y - 2) / 10, (height - 3 - y) / 10));
            for (let x = 2; x < width - 2; x++) {
                const u = x / width;
                const fx = Math.min(1, Math.min((x - 2) / 10, (width - 3 - x) / 10));
                const edge = Math.sqrt(fx * fy);

                const wave1 = Math.sin(u * Math.PI * 2 * 2 + p) * 0.5 + 0.5;
                const wave2 = Math.cos(v * Math.PI * 2 * 1.5 - p * 0.5 + Math.sin(u * Math.PI * 2)) * 0.5 + 0.5;
                const billow = wave1 * 0.55 + wave2 * 0.45;
                // Denser yellow-black near bottom ground line, lighter mustard-ochre higher up
                const groundBias = 0.58 + v * 0.42;
                const alpha = Math.min(maxAlpha, maxAlpha * edge * (0.58 + 0.42 * billow) * groundBias);

                // Yellow-black 1952 pea-souper colour ramp
                const r = Math.round(142 * (1 - v * 0.62) + 28 * v * 0.62 + billow * 18);
                const g = Math.round(120 * (1 - v * 0.64) + 24 * v * 0.64 + billow * 12);
                const b = Math.round(52 * (1 - v * 0.68) + 14 * v * 0.68);
                const idx = (y * width + x) * 4;
                d[idx] = r;
                d[idx + 1] = g;
                d[idx + 2] = b;
                d[idx + 3] = Math.round(alpha * 255);
            }
        }
        ctx.putImageData(img, 0, 0);
    } else {
        // Clear sunlit air: crisp delicate blue-gold veil strictly <= 0.14 alpha
        const img = ctx.createImageData(width, height);
        const d = img.data;
        for (let y = 2; y < height - 2; y++) {
            const v = y / height;
            const fy = Math.min(1, Math.min((y - 2) / 10, (height - 3 - y) / 10));
            for (let x = 2; x < width - 2; x++) {
                const u = x / width;
                const fx = Math.min(1, Math.min((x - 2) / 10, (width - 3 - x) / 10));
                const edge = Math.sqrt(fx * fy);
                const ray = Math.max(0, Math.sin((u + v * 0.55) * Math.PI * 2 + p * 0.5));
                const a = Math.min(0.14, edge * (0.04 + 0.09 * ray * (1 - v * 0.55)));
                const idx = (y * width + x) * 4;
                d[idx] = 204;
                d[idx + 1] = 236;
                d[idx + 2] = 252;
                d[idx + 3] = Math.round(a * 255);
            }
        }
        ctx.putImageData(img, 0, 0);
    }

    clearBorder2px(ctx, width, height);
}
