/**
 * Tests for shared accessible modal dialog stack (`src/ui/kit/dialog.js`).
 */

import { closeTopDialog, confirmDialog, hasOpenDialog, openDialog, topDialogCount } from "../dialog.js";

const press = (target, key, shiftKey = false) =>
    target.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true }));

afterEach(() => {
    while (closeTopDialog()) { /* drain */ }
    document.body.replaceChildren();
});

describe("kit dialog", () => {
    test("traps Tab focus inside dialog and restores focus on close", () => {
        const trigger = document.createElement("button");
        trigger.textContent = "Open";
        document.body.appendChild(trigger);
        trigger.focus();

        const dlg = openDialog({
            id: "test-dialog",
            title: "Match Menu",
            actions: [
                { id: "btn-a", label: "First", kind: "primary" },
                { id: "btn-b", label: "Last" }
            ]
        });

        expect(hasOpenDialog()).toBe(true);
        expect(topDialogCount()).toBe(1);
        const first = document.getElementById("btn-a");
        const last = document.getElementById("btn-b");
        expect(document.activeElement).toBe(first);

        last.focus();
        press(last, "Tab", false);
        expect(document.activeElement).toBe(first);

        press(first, "Tab", true);
        expect(document.activeElement).toBe(last);

        dlg.close();
        expect(hasOpenDialog()).toBe(false);
        expect(document.activeElement).toBe(trigger);
    });

    test("Escape closes only the top dialog when stacked", () => {
        const onTopCancel = jest.fn();
        const base = openDialog({
            id: "base-dialog",
            title: "Paused",
            actions: [{ id: "base-btn", label: "Resume", kind: "primary" }]
        });
        const confirm = confirmDialog({
            id: "top-confirm",
            title: "Surrender this match?",
            confirmLabel: "Surrender",
            confirmId: "top-yes",
            cancelId: "top-no",
            onCancel: onTopCancel
        });

        expect(topDialogCount()).toBe(2);
        expect(document.activeElement).toBe(document.getElementById("top-no"));

        press(document.activeElement, "Escape");
        expect(confirm.isOpen()).toBe(false);
        expect(base.isOpen()).toBe(true);
        expect(onTopCancel).toHaveBeenCalledTimes(1);
        expect(topDialogCount()).toBe(1);

        press(document.activeElement, "Escape");
        expect(base.isOpen()).toBe(false);
        expect(topDialogCount()).toBe(0);
    });
});
