/**
 * GV28 part 1 — People & Town Life / Evacuation sprites (PL02–PL04).
 * Strictly restrained 1950s look: adults only in waiting room/coughing/wall scenes,
 * calm dignified family with suitcases, zero blood, zero suffering children.
 */

import {
    clearBorder2px,
    drawCivilian1950,
    drawHazeAura,
    drawLitRect,
    drawShadow,
    drawSmokePuff,
    drawSuitcase,
    hash,
    phaseOf,
    tOf
} from "./drawHelpers.js";

/** PL02 — 1950s adult pedestrian walking in cloth mask (polluted) vs clean fresh stride. */
export function drawMaskedWalker(ctx, { animation = "polluted", frame = 0, frames = 4, width = 48, height = 48 } = {}) {
    const p = phaseOf(frame, frames);
    const polluted = animation !== "clean";
    const stride = Math.sin(p) * 0.9;
    const bob = Math.abs(Math.sin(p)) * 1.1;

    if (polluted) {
        drawHazeAura(ctx, 24, 24, 19, 17, "138, 122, 68", 0.24);
        drawSmokePuff(ctx, 30 + Math.sin(p) * 2.5, 16 - Math.cos(p) * 2, 7.5, "92, 82, 54", 0.22);
    } else {
        drawHazeAura(ctx, 24, 22, 16, 14, "164, 214, 240", 0.14);
    }

    drawCivilian1950(ctx, 24, 41 - bob, {
        scale: 1.24,
        coat: polluted ? "#58564B" : "#4E6A7C",
        coatHi: polluted ? "#747062" : "#6D8FA4",
        coatLo: polluted ? "#38362F" : "#334754",
        trousers: polluted ? "#3A3934" : "#323D46",
        hat: polluted ? "#45423A" : "#3C4B56",
        hatStyle: "fedora",
        mask: polluted,
        stoop: polluted ? 0.55 : -0.05,
        headTilt: polluted ? 0.08 : 0,
        stride
    });

    clearBorder2px(ctx, width, height);
}

/** PL03 — Adult coughing politely into clean white handkerchief (NO blood!) vs relaxed breathing easy. */
export function drawCoughingAdult(ctx, { animation = "polluted", frame = 0, frames = 4, width = 48, height = 48 } = {}) {
    const p = phaseOf(frame, frames);
    const t = tOf(frame, frames);
    const polluted = animation !== "clean";
    const pulse = 0.5 + 0.5 * Math.sin(p);

    if (polluted) {
        drawHazeAura(ctx, 24, 24, 19, 17, "134, 118, 66", 0.26);
        drawCivilian1950(ctx, 23, 41 + pulse * 0.8, {
            scale: 1.24,
            coat: "#635E4E",
            coatHi: "#807966",
            coatLo: "#403C31",
            trousers: "#3D3A32",
            hat: "#4A463B",
            hatStyle: "flatcap",
            handkerchief: true,
            stoop: 0.75 + pulse * 0.3,
            headTilt: 0.14 + pulse * 0.08,
            rightArm: "mouth",
            leftArm: "idle"
        });
        // Subtle light-grey breath/cough vapor puff near handkerchief (no blood!)
        for (let i = 0; i < 2; i++) {
            const sp = (t + i * 0.5) % 1;
            drawSmokePuff(ctx, 28 + sp * 9, 19 - sp * 4, 2.4 + sp * 3.8, "178, 174, 158", (1 - sp) * 0.44);
        }
    } else {
        drawHazeAura(ctx, 24, 22, 16, 14, "160, 218, 242", 0.14);
        drawCivilian1950(ctx, 24, 41 - pulse * 0.4, {
            scale: 1.24,
            coat: "#5E7B59",
            coatHi: "#7FA178",
            coatLo: "#3E543A",
            trousers: "#384139",
            hat: "#4B5D47",
            hatStyle: "flatcap",
            mask: false,
            handkerchief: false,
            stoop: -0.08,
            headTilt: -0.03 * Math.sin(p),
            leftArm: "idle",
            rightArm: "idle"
        });
    }

    clearBorder2px(ctx, width, height);
}

/** PL02 — Adult bracing one hand calmly on soot-smudged brick wall vs easy pause by clean sunlit wall. */
export function drawHandOnWall(ctx, { animation = "polluted", frame = 0, frames = 4, width = 48, height = 48 } = {}) {
    const p = phaseOf(frame, frames);
    const polluted = animation !== "clean";
    const breath = Math.sin(p) * 0.45;

    // Wall pillar on right side
    const wx = 30;
    const wy = 9;
    const ww = 14;
    const wh = 33;
    drawShadow(ctx, 28, 41.5, 16, 3.2, 0.36);

    const wallBase = polluted ? "#6C5B4E" : "#B28666";
    const wallHi = polluted ? "#847060" : "#C99F7F";
    const wallLo = polluted ? "#453A32" : "#7F5D46";
    drawLitRect(ctx, wx, wy, ww, wh, wallBase, wallHi, wallLo, "rgba(22, 18, 16, 0.72)");

    // Stone coping cap
    drawLitRect(ctx, wx - 1, wy - 2, ww + 2, 4, polluted ? "#7A746A" : "#CBC4B6", polluted ? "#918B80" : "#E0D9CC", polluted ? "#514D45" : "#9C9488");

    // Brick mortar courses
    ctx.fillStyle = polluted ? "rgba(42, 36, 30, 0.42)" : "rgba(232, 226, 214, 0.48)";
    for (let r = 0; r < 6; r++) {
        const by = wy + 6 + r * 4.5;
        ctx.fillRect(wx + 1, by, ww - 2, 0.8);
        const off = (r % 2) * 4;
        ctx.fillRect(wx + 4 + off, by - 4, 0.8, 4.2);
    }

    if (polluted) {
        // Soot streaks running down the brick wall
        ctx.fillStyle = "rgba(38, 34, 24, 0.36)";
        ctx.fillRect(wx + 2, wy + 2, 3.5, 18);
        ctx.fillRect(wx + 8, wy + 2, 3.0, 24);
        drawHazeAura(ctx, 22, 24, 18, 17, "132, 114, 58", 0.24);
    } else {
        // Clean climbing green ivy sprig on upper brick corner
        ctx.fillStyle = "#4D8A46";
        ctx.beginPath();
        ctx.arc(wx + 11, wy + 7, 2.2, 0, Math.PI * 2);
        ctx.arc(wx + 8.5, wy + 10, 1.9, 0, Math.PI * 2);
        ctx.arc(wx + 12, wy + 12, 1.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#77BA68";
        ctx.beginPath();
        ctx.arc(wx + 10.2, wy + 6.3, 1.1, 0, Math.PI * 2);
        ctx.fill();
    }

    drawCivilian1950(ctx, 18, 41 + breath * 0.4, {
        scale: 1.16,
        coat: polluted ? "#5D5748" : "#56708B",
        coatHi: polluted ? "#77705E" : "#7695B3",
        coatLo: polluted ? "#3B372D" : "#37495D",
        hat: polluted ? "#454035" : "#405266",
        hatStyle: "cloche",
        skirt: true,
        mask: polluted,
        stoop: polluted ? 0.65 + breath * 0.15 : 0,
        headTilt: polluted ? 0.14 : -0.02,
        rightArm: "wall",
        leftArm: "idle"
    });

    clearBorder2px(ctx, width, height);
}

/** PL02 — Washing line: dingy soot-grey linen vs crisp white & pastel garments in fresh breeze. */
export function drawWashingLine(ctx, { animation = "polluted", frame = 0, frames = 4, width = 64, height = 48 } = {}) {
    const p = phaseOf(frame, frames);
    const polluted = animation !== "clean";
    const sway = Math.sin(p) * (polluted ? 1.0 : 2.3);

    drawShadow(ctx, 32, 42, 26, 3.2, 0.28);

    // Timber T-posts
    for (const px of [9, 55]) {
        drawLitRect(ctx, px - 2, 11, 4, 31, polluted ? "#534A40" : "#7A5D41", polluted ? "#6C6155" : "#9B7A58", polluted ? "#322C26" : "#4F3B28");
        drawLitRect(ctx, px - 4, 10, 8, 2.5, polluted ? "#5E564B" : "#8A6B4C", polluted ? "#746B5E" : "#AC8A67", "#2F2A24");
    }

    // Sagging clothesline rope
    ctx.strokeStyle = polluted ? "#3B372F" : "#C8BEAA";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(9, 13);
    ctx.quadraticCurveTo(32, 18.5, 55, 13);
    ctx.stroke();

    // Hanging garments: sheet, shirt, dress, towel
    const items = polluted
        ? [
            { x: 14, w: 11, h: 17, base: "#868277", hi: "#9B968A", lo: "#5E5B52" }, // dingy grey sheet
            { x: 27, w: 9, h: 12, base: "#7A7162", hi: "#8F8574", lo: "#544D42" },  // soot shirt
            { x: 38, w: 8, h: 15, base: "#6F6A62", hi: "#847F75", lo: "#4A4640" },  // soot dress
            { x: 47, w: 6, h: 11, base: "#7B7463", hi: "#8F8776", lo: "#534E42" }   // stained towel
        ]
        : [
            { x: 14, w: 11, h: 17, base: "#F4F2EC", hi: "#FFFFFF", lo: "#D5D9DF" }, // crisp white sheet
            { x: 27, w: 9, h: 12, base: "#7FB9DF", hi: "#A6D2EE", lo: "#528CB5" },  // sky-blue shirt
            { x: 38, w: 8, h: 15, base: "#E9A9A0", hi: "#F4C5BD", lo: "#C47D73" },  // warm pastel dress
            { x: 47, w: 6, h: 11, base: "#F2E2A4", hi: "#FAF0C8", lo: "#CCB66D" }   // sunlit towel
        ];

    items.forEach((it, idx) => {
        const yTop = 14.5 + (idx === 1 || idx === 2 ? 1.8 : 0.4);
        const shift = sway * (0.7 + idx * 0.14);
        const g = ctx.createLinearGradient(it.x, yTop, it.x + it.w, yTop + it.h);
        g.addColorStop(0, it.hi);
        g.addColorStop(0.55, it.base);
        g.addColorStop(1, it.lo);
        ctx.fillStyle = g;
        ctx.strokeStyle = polluted ? "rgba(38, 36, 32, 0.72)" : "rgba(46, 56, 68, 0.48)";
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(it.x, yTop);
        ctx.lineTo(it.x + it.w, yTop);
        ctx.quadraticCurveTo(it.x + it.w + shift * 0.7, yTop + it.h * 0.5, it.x + it.w + shift, yTop + it.h);
        ctx.quadraticCurveTo(it.x + it.w * 0.5 + shift * 0.8, yTop + it.h - (polluted ? 0.6 : 1.5), it.x + shift, yTop + it.h);
        ctx.quadraticCurveTo(it.x + shift * 0.6, yTop + it.h * 0.5, it.x, yTop);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Clothes pegs
        ctx.fillStyle = "#B58D56";
        ctx.fillRect(it.x + 1.5, yTop - 1.6, 1.3, 2.6);
        ctx.fillRect(it.x + it.w - 2.8, yTop - 1.6, 1.3, 2.6);

        if (polluted) {
            // Subtle soot smears & drifting flecks
            ctx.fillStyle = "rgba(42, 38, 28, 0.34)";
            ctx.fillRect(it.x + 2 + shift * 0.3, yTop + 5, it.w * 0.55, 2.6);
            ctx.fillRect(it.x + 1 + shift * 0.5, yTop + 10, it.w * 0.4, 2.0);
        }
    });

    if (polluted) {
        drawHazeAura(ctx, 32, 24, 26, 16, "118, 106, 64", 0.20);
        for (let i = 0; i < 6; i++) {
            const sx = 10 + hash(i, 13) * 44;
            const sy = 10 + ((hash(i, 29) * 28 + frame * 2.5) % 28);
            ctx.fillStyle = "rgba(40, 36, 30, 0.45)";
            ctx.fillRect(sx, sy, 1.3, 1.3);
        }
    }

    clearBorder2px(ctx, width, height);
}

/** PL02 — 1950s house window shutters: bolted closed & soot-streaked vs swung open with flowers. */
export function drawShutters(ctx, { animation = "polluted", frame = 0, frames = 2, width = 64, height = 64 } = {}) {
    const p = phaseOf(frame, frames);
    const polluted = animation !== "clean";

    drawShadow(ctx, 32, 55, 25, 4, 0.34);

    // Wall bay facade
    drawLitRect(
        ctx, 8, 8, 48, 47,
        polluted ? "#7C7568" : "#D4CBB8",
        polluted ? "#91897A" : "#E8E1D1",
        polluted ? "#575248" : "#AFA592",
        "rgba(24, 22, 20, 0.72)"
    );
    // Stone lintel & sill
    drawLitRect(ctx, 15, 13, 34, 4, polluted ? "#6C675D" : "#DDD6C7", polluted ? "#817B70" : "#EFEADF", "#49453E");
    drawLitRect(ctx, 14, 42, 36, 4.5, polluted ? "#635E54" : "#DFD8C8", polluted ? "#797367" : "#F2EDE2", "#433F39");

    if (polluted) {
        // Soot drip streaks beneath lintel & sill
        ctx.fillStyle = "rgba(40, 35, 26, 0.36)";
        for (let i = 0; i < 6; i++) {
            const sx = 12 + i * 7.4;
            ctx.fillRect(sx, 17, 2.2, 8 + (i % 3) * 5);
            ctx.fillRect(sx + 1, 46.5, 2.4, 5 + ((i + 1) % 3) * 2.5);
        }
        // Closed louvered shutters bolted across the window opening
        drawLitRect(ctx, 17, 17, 15, 25, "#4E4D45", "#656358", "#32312B", "#1E1D19");
        drawLitRect(ctx, 32, 17, 15, 25, "#4A4840", "#5F5D52", "#2F2E28", "#1E1D19");
        ctx.fillStyle = "rgba(24, 22, 20, 0.55)";
        for (let ly = 20; ly < 40; ly += 3.2) {
            ctx.fillRect(19, ly, 11, 1.1);
            ctx.fillRect(34, ly, 11, 1.1);
        }
        // Iron crossbar latch
        ctx.fillStyle = "#2E2A26";
        ctx.fillRect(18, 28.5, 28, 2.6);
        // Wilted window box
        drawLitRect(ctx, 19, 41, 26, 5, "#54473A", "#695A4B", "#3A3128");
        ctx.fillStyle = "#6F6444";
        ctx.fillRect(22, 39, 5, 2.2);
        ctx.fillRect(33, 39.5, 6, 1.8);
        drawHazeAura(ctx, 32, 32, 26, 22, "126, 110, 56", 0.16 + 0.04 * Math.sin(p));
    } else {
        // Warm sunlit glass pane & cream curtains
        const wg = ctx.createLinearGradient(17, 17, 47, 42);
        wg.addColorStop(0, "#BFE2F5");
        wg.addColorStop(0.5, "#6AA4C8");
        wg.addColorStop(1, "#3D6A8A");
        ctx.fillStyle = wg;
        ctx.fillRect(17, 17, 30, 25);
        // Soft sunlit curtains tied back
        ctx.fillStyle = "#FAF6EA";
        ctx.beginPath();
        ctx.moveTo(17, 17);
        ctx.lineTo(25, 17);
        ctx.quadraticCurveTo(22, 30, 21, 42);
        ctx.lineTo(17, 42);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(47, 17);
        ctx.lineTo(39, 17);
        ctx.quadraticCurveTo(42, 30, 43, 42);
        ctx.lineTo(47, 42);
        ctx.closePath();
        ctx.fill();
        // White window mullions
        ctx.fillStyle = "#F5F2EA";
        ctx.fillRect(31.2, 17, 1.8, 25);
        ctx.fillRect(17, 29, 30, 1.8);
        // Swung-open teal-green wooden shutters flanking the bay
        drawLitRect(ctx, 9, 17, 8, 25, "#3E7A6E", "#5A9B8E", "#285249", "#1B332E");
        drawLitRect(ctx, 47, 17, 8, 25, "#3E7A6E", "#5A9B8E", "#285249", "#1B332E");
        ctx.fillStyle = "rgba(255,255,255,0.22)";
        for (let ly = 20; ly < 40; ly += 3.5) {
            ctx.fillRect(10.5, ly, 5, 1.0);
            ctx.fillRect(48.5, ly, 5, 1.0);
        }
        // Flower box with healthy blooms
        drawLitRect(ctx, 19, 41, 26, 5.5, "#8E5D3C", "#B07852", "#613E27");
        const sway = Math.sin(p) * 0.5;
        ctx.fillStyle = "#4A8C43";
        for (let fx = 21; fx <= 42; fx += 4.2) {
            ctx.beginPath();
            ctx.arc(fx + sway, 39.5, 2.8, 0, Math.PI * 2);
            ctx.fill();
        }
        const blooms = ["#E85B52", "#F4D058", "#F7F3E8", "#E85B52", "#F4D058"];
        blooms.forEach((col, i) => {
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.arc(22 + i * 4.9 + sway, 38.2 + (i % 2) * 0.8, 1.5, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    clearBorder2px(ctx, width, height);
}

/** PL02 — Clinic waiting room (ADULTS ONLY, calm & restrained) full hazy vs calm bright clean. */
export function drawWaitingRoom(ctx, { animation = "polluted", frame = 0, frames = 4, width = 96, height = 64 } = {}) {
    const p = phaseOf(frame, frames);
    const polluted = animation !== "clean";

    // Interior floor & cream plaster back wall cutaway
    drawLitRect(
        ctx, 5, 8, 86, 49,
        polluted ? "#7B7462" : "#D9D6C9",
        polluted ? "#8F8773" : "#EAE8DE",
        polluted ? "#575245" : "#B8B5A7",
        "rgba(20, 22, 24, 0.82)"
    );
    // Wainscot & tiled floor strip
    ctx.fillStyle = polluted ? "#585346" : "#8FA59A";
    ctx.fillRect(6, 31, 84, 14);
    ctx.fillStyle = polluted ? "#454239" : "#ACA799";
    ctx.fillRect(6, 45, 84, 11);

    // Back window
    if (polluted) {
        ctx.fillStyle = "#8C7D4C";
        ctx.fillRect(11, 13, 24, 16);
        drawSmokePuff(ctx, 23, 21, 11, "62, 54, 30", 0.36);
    } else {
        const sg = ctx.createLinearGradient(11, 13, 35, 29);
        sg.addColorStop(0, "#D4F0FC");
        sg.addColorStop(1, "#7BC0E3");
        ctx.fillStyle = sg;
        ctx.fillRect(11, 13, 24, 16);
        // Sunbeam onto floor
        ctx.fillStyle = "rgba(255, 248, 210, 0.25)";
        ctx.beginPath();
        ctx.moveTo(11, 29);
        ctx.lineTo(35, 29);
        ctx.lineTo(44, 56);
        ctx.lineTo(14, 56);
        ctx.closePath();
        ctx.fill();
    }
    ctx.strokeStyle = polluted ? "#4C473C" : "#F5F2EA";
    ctx.lineWidth = 1.4;
    ctx.strokeRect(11, 13, 24, 16);
    ctx.fillStyle = polluted ? "#4C473C" : "#F5F2EA";
    ctx.fillRect(22.4, 13, 1.3, 16);
    ctx.fillRect(11, 20.4, 24, 1.3);

    // Health notice board on right wall
    drawLitRect(ctx, 56, 13, 26, 14, polluted ? "#968E7A" : "#EFECE4", "#F7F5EE", "#736D5F");
    ctx.fillStyle = polluted ? "#B85C32" : "#2D8A56";
    ctx.fillRect(59, 16, 20, 3);
    ctx.fillStyle = "rgba(50, 54, 58, 0.55)";
    ctx.fillRect(59, 21, 16, 1.5);
    ctx.fillRect(59, 24, 12, 1.5);

    // Long wooden clinic bench
    drawLitRect(ctx, 11, 37, 74, 5.5, polluted ? "#5B4A3A" : "#8A6646", polluted ? "#705C49" : "#AB825D", "#362B22");
    drawLitRect(ctx, 14, 42.5, 4, 8.5, "#42352A", "#574738", "#271F18");
    drawLitRect(ctx, 78, 42.5, 4, 8.5, "#42352A", "#574738", "#271F18");

    if (polluted) {
        // Overhead dim amber lamp
        ctx.fillStyle = "#E6B84D";
        ctx.beginPath();
        ctx.arc(48, 12, 2.5, 0, Math.PI * 2);
        ctx.fill();
        drawHazeAura(ctx, 48, 22, 24, 16, "218, 174, 68", 0.24);

        // Full waiting room: 5 calm seated/standing ADULTS (zero children, zero blood)
        const people = [
            { x: 19, coat: "#5C594F", hat: "fedora", mask: true, hkf: false },
            { x: 33, coat: "#6A5F52", hat: "cloche", mask: false, hkf: true },
            { x: 47, coat: "#4F5658", hat: "flatcap", mask: true, hkf: false },
            { x: 61, coat: "#665E4F", hat: "cloche", mask: true, hkf: false },
            { x: 75, coat: "#545249", hat: "fedora", mask: false, hkf: true }
        ];
        people.forEach((pe, i) => {
            const nod = Math.sin(p + i * 1.1) * 0.05;
            drawCivilian1950(ctx, pe.x, 51, {
                scale: 0.90,
                coat: pe.coat,
                coatHi: "#7C7667",
                coatLo: "#3B3830",
                hatStyle: pe.hat,
                hat: "#433F37",
                skirt: pe.hat === "cloche",
                mask: pe.mask,
                handkerchief: pe.hkf,
                rightArm: pe.hkf ? "mouth" : "idle",
                headTilt: nod,
                stoop: 0.35
            });
        });
        drawHazeAura(ctx, 48, 34, 42, 24, "124, 108, 56", 0.22);
    } else {
        // Potted fern plant in corner
        drawLitRect(ctx, 44, 44, 8, 7, "#9E5D3D", "#BC7855", "#6B3E28");
        ctx.fillStyle = "#3E8B4B";
        for (let i = -2; i <= 2; i++) {
            ctx.beginPath();
            ctx.ellipse(48 + i * 2.4, 40 - Math.abs(i) * -1.0, 2.2, 4.2, i * 0.35, 0, Math.PI * 2);
            ctx.fill();
        }
        // Only 2 calm relaxed adults in airy clean clinic
        drawCivilian1950(ctx, 25, 51, {
            scale: 0.90,
            coat: "#56768A",
            coatHi: "#789BB0",
            coatLo: "#3A5262",
            hatStyle: "cloche",
            hat: "#415A6A",
            skirt: true,
            mask: false,
            headTilt: Math.sin(p) * 0.03
        });
        drawCivilian1950(ctx, 70, 51, {
            scale: 0.90,
            coat: "#637B59",
            coatHi: "#849E78",
            coatLo: "#42543B",
            hatStyle: "fedora",
            hat: "#4C5E44",
            mask: false,
            headTilt: -Math.sin(p) * 0.03
        });
    }

    clearBorder2px(ctx, width, height);
}

/** PL04 — Calm, determined 1950s family walking with leather suitcases (NO distress/suffering). */
export function drawFamilySuitcases(ctx, { animation = "polluted", frame = 0, frames = 4, width = 64, height = 48 } = {}) {
    const p = phaseOf(frame, frames);
    const polluted = animation !== "clean";
    const stride = Math.sin(p) * 0.72;
    const bob = Math.abs(Math.sin(p)) * 0.85;

    if (polluted) {
        drawHazeAura(ctx, 32, 26, 28, 17, "132, 118, 70", 0.22);
    } else {
        drawHazeAura(ctx, 32, 24, 24, 15, "170, 220, 244", 0.14);
    }

    // Luggage carried beside them
    drawSuitcase(ctx, 7, 42 - bob * 0.5, 9.5, 7.2, polluted ? "#5E4836" : "#805434", polluted ? "#775E49" : "#A26D47", "#3D2D21");
    drawSuitcase(ctx, 47, 42 - bob * 0.4, 9.0, 6.8, polluted ? "#4E4D45" : "#4E6A7C", polluted ? "#656358" : "#6D8FA4", "#32312C");

    // Father (left), holding suitcase handle calmly
    drawCivilian1950(ctx, 21, 41 - bob, {
        scale: 0.96,
        coat: polluted ? "#5A584E" : "#4D697A",
        coatHi: polluted ? "#757264" : "#6D8DA2",
        coatLo: polluted ? "#3B3A33" : "#324552",
        hatStyle: "fedora",
        hat: polluted ? "#44423A" : "#3A4B56",
        mask: polluted,
        stoop: polluted ? 0.18 : -0.04,
        stride
    });

    // Mother (right), calm steady posture
    drawCivilian1950(ctx, 41, 41 - bob * 0.9, {
        scale: 0.92,
        coat: polluted ? "#665E52" : "#A86658",
        coatHi: polluted ? "#7E7465" : "#C98576",
        coatLo: polluted ? "#453F37" : "#784439",
        hatStyle: "cloche",
        hat: polluted ? "#4D473E" : "#804C41",
        skirt: true,
        mask: polluted,
        stoop: polluted ? 0.14 : -0.03,
        stride: -stride
    });

    // Child in center — walking calmly upright with satchel (STRICTLY NO suffering, NO tears, smiling calm dot)
    drawCivilian1950(ctx, 31, 41 - bob * 0.7, {
        scale: 0.68,
        coat: polluted ? "#6D6A5C" : "#6E9864",
        coatHi: polluted ? "#868273" : "#90BA85",
        coatLo: polluted ? "#4A483E" : "#496942",
        hatStyle: "flatcap",
        hat: polluted ? "#525045" : "#56754D",
        mask: polluted,
        stoop: 0,
        stride: stride * 0.85
    });
    // Small leather school satchel strap across child's coat
    ctx.fillStyle = "#8C633D";
    ctx.fillRect(32.5, 31 - bob * 0.7, 3.6, 3.4);

    clearBorder2px(ctx, width, height);
}
