/**
 * Tests for E12 MatchCrashDialog: one-sentence summary, recovery/report/menu
 * actions, Escape lock, corrupt-save failure reporting, and zero network calls.
 */

import { closeTopDialog } from "../kit/dialog.js";
import { MatchCrashDialog } from "../MatchCrashDialog.js";
import { downloadCrashReport } from "../problemReport.js";

const flush = () => new Promise((resolve) => setTimeout(resolve, 10));

describe("MatchCrashDialog (E12)", () => {
    afterEach(() => {
        jest.restoreAllMocks();
        while (closeTopDialog()) { /* drain */ }
        document.body.replaceChildren();
    });

    test("renders one sentence, three buttons, ignores Escape, and reports corrupt saves", async () => {
        const onRecover = jest.fn(async () => ({
            ok: false,
            failedSaves: [{ id: "s1", label: "Broken Autosave (01:00)", reason: "bad json" }]
        }));
        const onSaveReport = jest.fn(async () => ({ fileName: "game-report-test.html" }));
        const onMainMenu = jest.fn(async () => {});

        const dlg = new MatchCrashDialog({
            crashState: {
                sentence: "An error stopped a match step (boom), so the clock was stopped.",
                eligibleCandidates: [{ id: "s1", name: "Broken Autosave", kind: "autosave", playTimeMs: 60000 }],
                skippedRepeatSaveLabel: null
            },
            onRecover,
            onSaveReport,
            onMainMenu
        });
        dlg.open();

        expect(document.getElementById("crash-dialog-sentence").textContent).toContain("boom");
        expect(document.getElementById("crash-go-on-btn")).not.toBeNull();
        expect(document.getElementById("crash-save-report-btn")).not.toBeNull();
        expect(document.getElementById("crash-main-menu-btn")).not.toBeNull();

        // Escape must NOT dismiss the crash dialog
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
        expect(dlg.isOpen()).toBe(true);

        document.getElementById("crash-go-on-btn").click();
        await flush();
        expect(onRecover).toHaveBeenCalledTimes(1);
        expect(document.getElementById("crash-dialog-status").textContent).toContain("Broken Autosave (01:00)");
        expect(document.getElementById("crash-go-on-btn").disabled).toBe(true);

        document.getElementById("crash-save-report-btn").click();
        await flush();
        expect(onSaveReport).toHaveBeenCalledTimes(1);
        expect(document.getElementById("crash-dialog-status").textContent).toContain("game-report-test.html");

        document.getElementById("crash-main-menu-btn").click();
        await flush();
        expect(onMainMenu).toHaveBeenCalledTimes(1);
    });

    test("disables Go on when no save exists and downloadCrashReport makes zero network calls", async () => {
        const fetchSpy = jest.spyOn(globalThis, "fetch").mockImplementation(() => {
            throw new Error("network forbidden");
        });
        const dlg = new MatchCrashDialog({
            crashState: {
                sentence: "An error stopped a match step (boom).",
                eligibleCandidates: [],
                skippedRepeatSaveLabel: null
            }
        });
        dlg.open();
        expect(document.getElementById("crash-go-on-btn").getAttribute("aria-disabled")).toBe("true");
        expect(document.getElementById("crash-dialog-status").textContent).toMatch(/No saved copy/);

        const report = await downloadCrashReport({
            error: new Error("synthetic step crash"),
            info: { phase: "step" },
            sentence: "An error stopped a match step (synthetic step crash).",
            sceneName: "game"
        });
        expect(report.fileName).toMatch(/^game-report-.*\.html$/);
        expect(report.html).toContain("synthetic step crash");
        expect(fetchSpy).not.toHaveBeenCalled();
    });
});
