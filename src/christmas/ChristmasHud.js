import { KeyMap } from "../core/keyMap.js";

const BULBS = ["#ff4d4d", "#ffd23f", "#3ddc84", "#4db8ff", "#ff8ad4"];
const BULB_COUNT = 28;
const LINE_MS = 5000;

const CSS = `
#xmas-hud{position:absolute;inset:0;z-index:900;pointer-events:none;overflow:hidden;color:#fff8e7;
font:700 16px "Trebuchet MS",Verdana,sans-serif}
#xmas-hud .lights{position:absolute;top:0;left:0;right:0;height:12px;display:flex;justify-content:space-around;
border-top:3px solid #1c4a2a}
#xmas-hud .lights i{width:10px;height:14px;border-radius:40% 40% 50% 50%;animation:xmas-twinkle 1.6s infinite}
@keyframes xmas-twinkle{50%{opacity:.35}}
@media (prefers-reduced-motion:reduce){#xmas-hud .lights i{animation:none}}
#xmas-hud .bar{position:absolute;top:28px;left:50%;transform:translateX(-50%);display:flex;gap:26px;
align-items:baseline;white-space:nowrap;background:#14361fee;border:2px solid #ffd23f;border-radius:10px;padding:8px 20px}
#xmas-hud .bar b{font-size:24px;color:#ffd23f;font-variant-numeric:tabular-nums;margin-left:6px}
#xmas-hud .effect:empty{display:none}
#xmas-hud .say{position:absolute;bottom:52px;left:50%;transform:translateX(-50%);width:max-content;max-width:86vw;text-align:center;
font-size:20px;background:#9c1f24ee;border:2px solid #fff8e7;border-radius:10px;padding:10px 22px;transition:opacity .3s}
#xmas-hud .hint{position:absolute;bottom:14px;left:0;right:0;text-align:center;font-size:14px;text-shadow:0 1px 3px #000}`;

function element(parent, tag, className, text = "") {
    const el = document.createElement(tag);
    if (className) el.className = className;
    el.textContent = text;
    parent.appendChild(el);
    return el;
}

/** Score, clock and announcer line, as page elements so the camera cannot move them. */
export class ChristmasHud {
    constructor(parent = document.getElementById("game-container") || document.body) {
        this.root = element(parent, "div");
        this.root.id = "xmas-hud";
        element(this.root, "style", "", CSS);

        const lights = element(this.root, "div", "lights");
        for (let i = 0; i < BULB_COUNT; i++) {
            const bulb = element(lights, "i");
            bulb.style.background = BULBS[i % BULBS.length];
            bulb.style.animationDelay = `${(i % 4) * 0.4}s`;
        }

        const bar = element(this.root, "div", "bar");
        this.cheer = element(element(bar, "span", "", "Cheer"), "b", "", "0");
        this.time = element(element(bar, "span", "", "Santa leaves in"), "b", "", "3:00");
        this.effect = element(bar, "span", "effect");

        this.line = element(this.root, "div", "say");
        this.line.setAttribute("role", "status");
        this.line.style.opacity = "0";
        this.lineTimer = null;
        this.hint = element(this.root, "div", "hint", "");
        this.showKeys(new KeyMap());
    }

    showKeys(keyMap) {
        const mute = keyMap.label("mute");
        this.hint.textContent = "Drag a box to pick utes, right-click to drive. Run over presents to open them. "
            + `${mute ? `${mute} mutes, ` : ""}Esc opens the menu.`;
    }

    update({ cheer, timeLeft, boostLeft, slowLeft }) {
        const seconds = Math.ceil(timeLeft);
        const effects = [];
        if (boostLeft > 0) effects.push(`Icy pole speed ${Math.ceil(boostLeft)}s`);
        if (slowLeft > 0) effects.push(`Prawn pong ${Math.ceil(slowLeft)}s`);
        setText(this.cheer, String(cheer));
        setText(this.time, `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`);
        setText(this.effect, effects.join(", "));
    }

    say(line) {
        this.line.textContent = line;
        this.line.style.opacity = "1";
        clearTimeout(this.lineTimer);
        this.lineTimer = setTimeout(() => { this.line.style.opacity = "0"; }, LINE_MS);
    }

    destroy() {
        clearTimeout(this.lineTimer);
        this.root.remove();
    }
}

function setText(el, text) {
    if (el.textContent !== text) el.textContent = text;
}
