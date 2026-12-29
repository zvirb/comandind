/**
 * Tests for UI20 SaveLoadDialog: named saves, overwrite, delete, autosave badges,
 * load selection, Escape close, and plain quota-exceeded errors.
 */

import { closeTopDialog } from "../kit/dialog.js";
import { SaveLoadDialog } from "../SaveLoadDialog.js";

const flush = () => new Promise((resolve) => setTimeout(resolve, 10));

describe("SaveLoadDialog (UI20)", () => {
    afterEach(() => {
        while (closeTopDialog()) { /* drain */ }
        document.body.replaceChildren();
    });

    test("save mode saves named slot, overwrites existing slot, deletes, and shows quota errors plainly", async () => {
        const slots = [
            { id: "slot-1", name: "Opening Base", kind: "manual", mapName: "Four Corners", playTimeMs: 90000, savedAt: new Date(2026, 11, 29, 10, 0).getTime() },
            { id: "autosave-1", name: "Autosave", kind: "autosave", mapName: "Four Corners", playTimeMs: 300000, savedAt: new Date(2026, 11, 29, 10, 5).getTime() }
        ];
        const onSaveNew = jest.fn(async () => {});
        const onOverwriteSlot = jest.fn(async () => {});
        const onDeleteSlot = jest.fn(async (id) => {
            const idx = slots.findIndex((s) => s.id === id);
            if (idx >= 0) slots.splice(idx, 1);
        });

        const dlg = new SaveLoadDialog({
            mode: "save",
            defaultName: "Four Corners — 05:30",
            listSlots: async () => [...slots],
            onSaveNew,
            onOverwriteSlot,
            onDeleteSlot
        });
        dlg.open();
        await flush();

        expect(document.getElementById("save-slot-name-input").value).toBe("Four Corners — 05:30");
        expect(document.querySelectorAll(".save-slot-row")).toHaveLength(2);
        expect(document.querySelector(".save-slot-badge").textContent).toBe("Autosave");

        // Quota error keeps dialog open and reports plain message
        onSaveNew.mockRejectedValueOnce(new Error("Could not save match: browser storage has no room left (Quota exceeded)."));
        document.getElementById("save-slot-name-input").value = "Northern Front";
        document.getElementById("save-slot-confirm-btn").click();
        await flush();

        expect(dlg.isOpen()).toBe(true);
        expect(document.getElementById("save-dialog-status").textContent).toMatch(/no room left/i);

        // Delete autosave succeeds and refreshes list
        document.querySelector("[data-slot-id='autosave-1'] [data-action='delete']").click();
        await flush();
        expect(onDeleteSlot).toHaveBeenCalledWith("autosave-1");
        expect(document.querySelectorAll(".save-slot-row")).toHaveLength(1);

        // Overwrite existing manual slot with new name closes dialog
        document.getElementById("save-slot-name-input").value = "Updated Base";
        document.querySelector("[data-slot-id='slot-1'] [data-action='overwrite']").click();
        await flush();
        expect(onOverwriteSlot).toHaveBeenCalledWith("slot-1", "Updated Base");
        expect(dlg.isOpen()).toBe(false);
    });

    test("load mode displays metadata, loads chosen slot, and handles empty state after delete", async () => {
        const slots = [
            { id: "slot-a", name: "River Push", kind: "manual", mapName: "Twin Valleys", playTimeMs: 750000, savedAt: new Date(2026, 11, 29, 11, 20).getTime() }
        ];
        const onLoadSlot = jest.fn(async () => {});
        const onDeleteSlot = jest.fn(async (id) => {
            const idx = slots.findIndex((s) => s.id === id);
            if (idx >= 0) slots.splice(idx, 1);
        });

        const dlg = new SaveLoadDialog({
            mode: "load",
            listSlots: async () => [...slots],
            onLoadSlot,
            onDeleteSlot
        });
        dlg.open();
        await flush();

        const row = document.querySelector(".save-slot-row");
        expect(row.textContent).toContain("River Push");
        expect(row.textContent).toContain("Twin Valleys");
        expect(row.textContent).toContain("12:30");

        row.querySelector("[data-action='load']").click();
        await flush();
        expect(onLoadSlot).toHaveBeenCalledWith("slot-a");

        row.querySelector("[data-action='delete']").click();
        await flush();
        expect(document.querySelector(".save-slot-empty").textContent).toMatch(/No saved games/);

        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
        expect(dlg.isOpen()).toBe(false);
    });
});
