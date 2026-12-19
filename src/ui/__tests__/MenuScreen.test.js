import * as PIXI from "pixi.js";
import { MenuScreen } from "../MenuScreen.js";

// The mocked canvas in tests/setupTests.js cannot draw; only the layout is tested
jest.mock("pixi.js", () => {
    const actual = jest.requireActual("pixi.js");
    class Graphics extends actual.Container {
        constructor() {
            super();
            for (const name of ["clear", "beginFill", "lineStyle", "drawRect", "drawRoundedRect", "endFill"]) this[name] = jest.fn();
        }
    }
    class Text extends actual.Container {
        constructor(text) {
            super();
            this.text = text;
            this.anchor = { set: jest.fn() };
        }
    }
    return { ...actual, Graphics, Text };
});

function fakeApp(width, height, resolution) {
    return { renderer: { width: width * resolution, height: height * resolution, screen: new PIXI.Rectangle(0, 0, width, height) } };
}

const parts = (menu) => {
    const [background, title, subtitle, button] = menu.container.children;
    return { background, title, subtitle, button };
};

test.each([1, 1.5, 2])("is centred at pixel density %s", (resolution) => {
    const menu = new MenuScreen(fakeApp(1280, 720, resolution), new PIXI.Container(), { title: "T", items: [{ label: "Go" }] });
    const { background, title, subtitle, button } = parts(menu);
    expect(title.x).toBe(640);
    expect(subtitle.x).toBe(640);
    expect(button.x).toBe(490);
    expect(background.drawRect).toHaveBeenCalledWith(0, 0, 1280, 720);
});

test("resize re-centres and keeps the text, buttons and visibility", () => {
    const app = fakeApp(1280, 720, 2);
    const onSelect = jest.fn();
    const menu = new MenuScreen(app, new PIXI.Container(), { title: "T", items: [{ label: "Go", onSelect }] });
    menu.setSubtitle("changed");
    menu.show();
    app.renderer.screen.width = 900;
    menu.resize();
    const { title, subtitle, button } = parts(menu);
    expect(menu.container.children).toHaveLength(4);
    expect(title.x).toBe(450);
    expect(subtitle.text).toBe("changed");
    expect(menu.container.visible).toBe(true);
    button.emit("pointerdown");
    expect(onSelect).toHaveBeenCalledTimes(1);
});
