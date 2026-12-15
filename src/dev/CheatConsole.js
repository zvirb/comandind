import { runCheat } from "./cheatCommands.js";

const MAX_LINES = 200;
const STYLE = {
    panel: "position:fixed;left:0;right:0;bottom:0;z-index:1500;display:none;padding:8px;"
        + "background:rgba(0,0,0,0.85);border-top:1px solid #0f0;color:#0f0;font:14px monospace;",
    output: "max-height:220px;overflow-y:auto;white-space:pre-wrap;margin-bottom:6px;",
    input: "width:100%;background:#000;color:#0f0;border:1px solid #0f0;padding:4px;font:inherit;"
};

/**
 * Developer cheat console: backtick opens and closes it, Enter runs a line,
 * Up/Down walk the history. Only loaded with `?debug=1` (see src/index.js).
 * The commands themselves are in cheatCommands.js.
 */
export class CheatConsole {
    /**
     * @param {object} options
     * @param {() => object|null} options.getScene - the running match scene, or null
     * @param {() => void} [options.stopCamera] - called when the console takes over the keyboard or pointer
     */
    constructor({ getScene, stopCamera = () => {} }) {
        this.getScene = getScene;
        this.stopCamera = stopCamera;
        this.history = [];
        this.historyIndex = 0;

        this.panel = document.createElement("div");
        this.panel.id = "cheat-console";
        this.panel.style.cssText = STYLE.panel;
        this.output = document.createElement("div");
        this.output.style.cssText = STYLE.output;
        this.input = document.createElement("input");
        this.input.setAttribute("aria-label", "Cheat command");
        this.input.autocomplete = "off";
        this.input.spellcheck = false;
        this.input.style.cssText = STYLE.input;
        this.panel.append(this.output, this.input);
        document.body.appendChild(this.panel);

        this.onKeyDown = this.onKeyDown.bind(this);
        // Capture phase: typed letters must not reach the game's own shortcuts
        window.addEventListener("keydown", this.onKeyDown, true);
        // Moving onto the panel leaves the canvas mid edge-scroll
        this.panel.addEventListener("mouseenter", () => this.stopCamera());

        this.print("Cheat console. Type help for commands.");
    }

    get isOpen() {
        return this.panel.style.display !== "none";
    }

    toggle() {
        if (this.isOpen) {
            this.input.blur();
            this.panel.style.display = "none";
            return;
        }
        this.panel.style.display = "block";
        this.stopCamera();
        this.input.focus();
        this.output.scrollTop = this.output.scrollHeight;
    }

    onKeyDown(event) {
        const typingElsewhere = event.target !== this.input && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName || "");
        if (event.code === "Backquote" && !event.ctrlKey && !event.altKey && !event.metaKey && !typingElsewhere) {
            event.preventDefault();
            event.stopPropagation();
            if (!event.repeat) this.toggle();
            return;
        }
        if (event.target !== this.input) return;

        event.stopPropagation();
        if (event.key === "Enter") {
            this.submit();
        } else if (event.key === "Escape") {
            this.toggle();
        } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            this.recall(event.key === "ArrowUp" ? -1 : 1);
        }
    }

    recall(step) {
        this.historyIndex = Math.max(0, Math.min(this.history.length, this.historyIndex + step));
        this.input.value = this.history[this.historyIndex] || "";
    }

    submit() {
        const line = this.input.value.trim();
        this.input.value = "";
        if (!line) return;
        this.history.push(line);
        this.historyIndex = this.history.length;
        this.print(`> ${line}`);
        const { ok, text } = runCheat(line, this.getScene());
        this.print(text, ok ? "" : "#f66");
    }

    print(text, color = "") {
        const line = document.createElement("div");
        line.textContent = text;
        line.style.color = color;
        this.output.appendChild(line);
        while (this.output.childElementCount > MAX_LINES) this.output.firstChild.remove();
        this.output.scrollTop = this.output.scrollHeight;
    }

    destroy() {
        window.removeEventListener("keydown", this.onKeyDown, true);
        this.panel.remove();
    }
}
