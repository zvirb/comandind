/** @jest-environment jsdom */
import { el } from "../controls.js";
import { forgetPlaces, keepFocus, keepPlace, placeOf, restorePlace, savePlace } from "../keepPlace.js";

/** A list with its own scrolling, whose rows all have a button of the same name. */
function draw(root, ids) {
    root.replaceChildren(
        el("p", {}, "Title"),
        el("div", { class: "list" }, ...ids.map((id) => el("div", { "data-row": id }, el("span", {}, id), el("button", { "data-action": "delete" }, "Delete"))))
    );
}

const list = (root) => root.querySelector(".list");
const button = (root, id) => root.querySelector(`[data-row="${id}"] button`);

describe("keeping the player's place in a menu", () => {
    let root;
    beforeEach(() => {
        forgetPlaces();
        root = document.body.appendChild(el("div"));
        draw(root, ["a", "b", "c"]);
    });
    afterEach(() => root.remove());

    test("a redraw keeps the scroll position, and the focus in the same row although rows moved", () => {
        list(root).scrollTop = 120;
        button(root, "c").focus();
        keepPlace(root, () => draw(root, ["new", "a", "b", "c"]));
        expect(list(root).scrollTop).toBe(120);
        expect(document.activeElement).toBe(button(root, "c"));
    });

    test("a redraw takes no focus from elsewhere, and a control that is gone gives it to nobody", () => {
        keepFocus(root, () => draw(root, ["a"]));
        expect(document.activeElement).toBe(document.body);
        button(root, "a").focus();
        keepFocus(root, () => draw(root, ["b"]));
        expect(document.activeElement).toBe(document.body);
    });

    test("the cursor stays where it was in a text that is being typed", () => {
        const type = () => root.replaceChildren(el("input", { id: "name", value: "Commander" }));
        type();
        root.firstChild.focus();
        root.firstChild.setSelectionRange(3, 3);
        keepFocus(root, type);
        expect(document.activeElement).toBe(root.firstChild);
        expect(root.firstChild.selectionStart).toBe(3);
    });

    test("a screen that opens again is scrolled to where it was left, with what it remembered", () => {
        expect(restorePlace("saves", root)).toBeNull();
        list(root).scrollTop = 80;
        savePlace("saves", root, { tab: "load" });
        draw(root, ["a", "b", "c"]);
        expect(list(root).scrollTop).toBe(0);
        restorePlace("saves", root);
        expect(list(root).scrollTop).toBe(80);
        expect(placeOf("saves").tab).toBe("load");
    });
});
