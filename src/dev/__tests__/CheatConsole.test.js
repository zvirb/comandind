import { CheatConsole } from "../CheatConsole.js";

let cheats;
let stopCamera;

function press(target, init) {
    const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
}
const backtick = { key: "`", code: "Backquote" };

beforeEach(() => {
    stopCamera = jest.fn();
    cheats = new CheatConsole({ getScene: () => null, stopCamera });
});
afterEach(() => cheats.destroy());

test("backtick opens and closes it and stops the camera", () => {
    expect(cheats.isOpen).toBe(false);
    expect(press(document.body, backtick).defaultPrevented).toBe(true);
    expect(cheats.isOpen).toBe(true);
    expect(document.activeElement).toBe(cheats.input);
    expect(stopCamera).toHaveBeenCalled();
    press(cheats.input, backtick);
    expect(cheats.isOpen).toBe(false);
});

test("typing in the console does not reach game shortcuts", () => {
    const game = jest.fn();
    document.addEventListener("keydown", game);
    cheats.toggle();
    press(cheats.input, { key: "p" });
    expect(game).not.toHaveBeenCalled();
    press(document.body, { key: "p" });
    expect(game).toHaveBeenCalledTimes(1);
    document.removeEventListener("keydown", game);
});

test("Enter runs the line, prints the answer as text, and Up recalls it", () => {
    cheats.toggle();
    cheats.input.value = "<b>x</b>";
    press(cheats.input, { key: "Enter" });
    expect(cheats.input.value).toBe("");
    expect(cheats.output.textContent).toContain("Unknown command \"<b>x</b>\"");
    expect(cheats.output.querySelector("b")).toBeNull();
    press(cheats.input, { key: "ArrowUp" });
    expect(cheats.input.value).toBe("<b>x</b>");
    press(cheats.input, { key: "ArrowDown" });
    expect(cheats.input.value).toBe("");
});

test("destroy removes the panel and the key listener", () => {
    cheats.destroy();
    expect(document.getElementById("cheat-console")).toBeNull();
    press(document.body, backtick);
    expect(cheats.isOpen).toBe(false);
});
