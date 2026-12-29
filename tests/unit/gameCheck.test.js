/** @jest-environment node */
import { spawnSync } from "child_process";
import { mkdtempSync, rmSync } from "fs";
import { tmpdir } from "os";
import path from "path";

const CLI = path.resolve(__dirname, "../../.agents/skills/game-check/scripts/game-check.mjs");
const run = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" });

// The parts that need no browser: CI has none installed.
describe("game-check command", () => {
    test("--help explains the pages and exit codes", () => {
        const { status, stdout } = run("--help");
        expect(status).toBe(0);
        expect(stdout).toContain("Exit codes");
        expect(stdout).toContain("roster");
    });

    test.each([
        [["nowhere"], "Unknown page \"nowhere\""],
        [["--size", "big", "menu"], "--size must look like"],
        [["--timeout", "0"], "--timeout must be a number above 0"],
        [["--seed", "abc"], "--seed must be a whole number"],
        [["--water", "pond", "game"], "--water"],
        [["--shoot"], "--shoot"],
        [["--name", "a"], "--name needs --out"],
        [["--cheat", "credits 5", "menu"], "--cheat needs the game page"],
        [["--out", "x", "--name", "a", "--name", "a", "menu", "game"], "Two pages would save to the same PNG"]
    ])("%j stops with exit 2 and a reason", (args, reason) => {
        const { status, stdout } = run(...args);
        expect(status).toBe(2);
        expect(JSON.parse(stdout)).toMatchObject({ result: "error", reason: expect.stringContaining(reason) });
    });

    test("a folder without packages says to run npm ci", () => {
        const root = mkdtempSync(path.join(tmpdir(), "game-check-"));
        try {
            const { status, stdout } = run("--root", root);
            expect(status).toBe(2);
            expect(JSON.parse(stdout).reason).toContain("npm ci");
        } finally {
            rmSync(root, { recursive: true });
        }
    });
});
