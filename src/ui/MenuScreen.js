import * as PIXI from "pixi.js";

const BUTTON_WIDTH = 300;
const BUTTON_HEIGHT = 60;

/**
 * Placeholder full-screen menu: a title, an optional line of text and a
 * column of buttons. Used by the menu, setup, loading and results scenes
 * until the interface rows replace it (no final graphics before DS-OK).
 *
 * items: [{ label, onSelect }]; an item without onSelect is shown disabled.
 */
export class MenuScreen {
    constructor(app, uiLayer, { title = "", subtitle = "", items = [] } = {}) {
        this.app = app;
        this.title = title;
        this.subtitle = subtitle;
        this.items = items;
        this.container = new PIXI.Container();
        this.container.visible = false;
        uiLayer.addChild(this.container);
        this.subtitleText = null;
        this.create();
    }

    create() {
        // `screen` is in CSS pixels like the stage; renderer.width is in device pixels
        const { width, height } = this.app.renderer.screen;

        const background = new PIXI.Graphics();
        background.rect(0, 0, width, height).fill({ color: 0x000000, alpha: 0.8 });
        this.container.addChild(background);

        const title = new PIXI.Text({
            text: this.title,
            roundPixels: true,
            style: {
                fontFamily: "\"Arial Black\", Gadget, sans-serif",
                fontSize: 48,
                fill: 0xffd700,
                stroke: { color: 0x000000, width: 4 },
                align: "center"
            }
        });
        title.anchor.set(0.5);
        title.x = width / 2;
        title.y = 150;
        this.container.addChild(title);

        this.subtitleText = new PIXI.Text({
            text: this.subtitle,
            roundPixels: true,
            style: { fontFamily: "Arial", fontSize: 20, fill: 0xcccccc, align: "center" }
        });
        this.subtitleText.anchor.set(0.5);
        this.subtitleText.x = width / 2;
        this.subtitleText.y = 220;
        this.container.addChild(this.subtitleText);

        const veryCompact = this.items.length > 6;
        const compact = this.items.length > 5;
        const buttonHeight = veryCompact ? 54 : BUTTON_HEIGHT;
        const startY = veryCompact ? 256 : compact ? 270 : 300;
        const spacing = veryCompact ? 61 : compact ? 66 : 80;
        this.items.forEach((item, index) => {
            const button = new PIXI.Graphics();
            const draw = (hover) => {
                button.clear();
                button.roundRect(0, 0, BUTTON_WIDTH, buttonHeight, 10).fill(hover ? 0x555555 : 0x333333).stroke({ width: 2, color: hover ? 0xaaaaaa : 0x888888 });
            };
            draw(false);

            const label = new PIXI.Text({
                text: item.label,
                roundPixels: true,
                style: {
                    fontFamily: "Arial",
                    fontSize: veryCompact ? 24 : compact ? 26 : 32,
                    fill: 0xffffff,
                    align: "center"
                }
            });
            label.anchor.set(0.5);
            label.x = BUTTON_WIDTH / 2;
            label.y = buttonHeight / 2;

            const buttonContainer = new PIXI.Container();
            buttonContainer.label = `menu-button:${item.label}`;
            buttonContainer.addChild(button);
            buttonContainer.addChild(label);
            buttonContainer.x = (width - BUTTON_WIDTH) / 2;
            buttonContainer.y = startY + index * spacing;
            this.container.addChild(buttonContainer);

            if (typeof item.onSelect === "function") {
                buttonContainer.eventMode = "static";
                buttonContainer.cursor = "pointer";
                buttonContainer.on("pointerdown", () => item.onSelect());
                buttonContainer.on("pointerover", () => draw(true));
                buttonContainer.on("pointerout", () => draw(false));
            } else {
                buttonContainer.alpha = 0.5;
            }
        });
    }

    /** Lay the menu out again for the current window size. */
    resize() {
        for (const child of this.container.removeChildren()) {
            child.destroy({ children: true, texture: true, textureSource: true });
        }
        this.create();
    }

    setSubtitle(text) {
        this.subtitle = text;
        if (this.subtitleText) this.subtitleText.text = text;
    }

    show() {
        this.container.visible = true;
    }

    hide() {
        this.container.visible = false;
    }

    destroy() {
        if (!this.container) return;
        // Removes the pointer listeners with the display objects
        this.container.destroy({ children: true, texture: true, textureSource: true });
        this.container = null;
        this.subtitleText = null;
    }
}
