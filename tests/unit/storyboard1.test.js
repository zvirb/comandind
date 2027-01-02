/**
 * GV10 Storyboard I verification suite.
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { buildAtlases } from "../../scripts/atlas/buildAtlases.js";

const ROOT = path.resolve(__dirname, "../..");
const ART_DIR = path.join(ROOT, "art/story/storyboard-1");
const PUBLIC_DIR = path.join(ROOT, "public/assets/story/storyboard-1");

const CANONICAL_IDS = [
    "1.1", "1.2", "1.3", "1.4", "1.5",
    "2.1", "2.2", "2.3", "2.4",
    "3.1", "3.2", "3.3", "3.4",
    "4.1", "4.2", "4.3", "4.4", "4.5", "4.5b", "4.5c", "4.6", "4.7", "4.8",
    "5.1", "5.2", "5.3", "5.4", "5.5"
];

// Forbidden legacy faction/crystal names (whole-word, case-insensitive).
const FORBIDDEN_PATTERNS = [
    /\bGDI\b/i,
    /\bNod\b/i,
    /\bForgotten\b/i,
    /\bTiberium\b/i,
    /\bVisceroid\b/i,
    /\bmutants?\b/i
];

// Bright green crystal hexes that must NEVER appear in Storyboard I.
const GREEN_CRYSTAL_HEXES = [
    "#00ff00", "#0f0", "#22c55e", "#16a34a", "#15803d",
    "#4ade80", "#34d399", "#10b981", "#059669", "#84cc16", "#a3e635"
];

const readManifest = (dir) => JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"));

describe("GV10 Storyboard I (The First Cherenkovite War, 1947-1956)", () => {
    test("contains all 28 canonical panels in exact order and mirrors art/ to public/", () => {
        const manifest = readManifest(ART_DIR);
        expect(manifest.panelCount).toBe(28);
        expect(manifest.panels.map((p) => p.id)).toEqual(CANONICAL_IDS);

        const artFiles = fs.readdirSync(ART_DIR).sort();
        const pubFiles = fs.readdirSync(PUBLIC_DIR).sort();
        expect(pubFiles).toEqual(artFiles);

        for (const file of artFiles) {
            expect(fs.readFileSync(path.join(PUBLIC_DIR, file))).toEqual(fs.readFileSync(path.join(ART_DIR, file)));
        }
    });

    test("every panel is a valid, non-empty 16:9 SVG with crisp vector artwork", () => {
        const manifest = readManifest(ART_DIR);
        for (const panel of manifest.panels) {
            const svg = fs.readFileSync(path.join(ART_DIR, panel.file), "utf8");
            expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 1280 720" width="1280" height="720"/);
            expect(svg).toContain(`data-panel="${panel.id}"`);
            expect(svg.trim().endsWith("</svg>")).toBe(true);
            expect(svg.length).toBeGreaterThan(2500);
        }
    });

    test("preserves exact recurring visual motifs across canonical panels", () => {
        const manifest = readManifest(ART_DIR);
        const idsWithDomMotif = (motif) => manifest.panels
            .filter((p) => fs.readFileSync(path.join(ART_DIR, p.file), "utf8").includes(`data-motif="${motif}"`))
            .map((p) => p.id);

        expect(idsWithDomMotif("empty-chair")).toEqual(["1.3", "1.4", "2.4", "3.4", "4.6", "4.8"]);
        expect(idsWithDomMotif("three-chairs-occupied")).toEqual(["4.2"]);
        expect(idsWithDomMotif("empty-chair")).not.toContain("4.2");
        expect(idsWithDomMotif("white-coat")).toEqual(["1.2", "5.4", "5.5"]);
        expect(idsWithDomMotif("tea-glass")).toEqual(["2.1", "2.4", "4.5c", "4.8"]);
    });

    test("contains zero forbidden faction/crystal names and zero green-crystal hexes", () => {
        const files = fs.readdirSync(ART_DIR);
        for (const file of files) {
            const text = fs.readFileSync(path.join(ART_DIR, file), "utf8");
            for (const pattern of FORBIDDEN_PATTERNS) {
                expect(text).not.toMatch(pattern);
            }
            const lower = text.toLowerCase();
            for (const hex of GREEN_CRYSTAL_HEXES) {
                expect(lower).not.toContain(hex);
            }
        }
    });

    test("keeps animated overlay SVGs present and total art/story footprint lean (< 2 MB)", () => {
        const manifest = readManifest(ART_DIR);
        expect(manifest.overlays.length).toBeGreaterThanOrEqual(5);
        for (const overlayFile of manifest.overlays) {
            const svg = fs.readFileSync(path.join(ART_DIR, overlayFile), "utf8");
            expect(svg).toContain('viewBox="0 0 1280 720"');
            expect(svg).toContain("prefers-reduced-motion");
        }

        const totalBytes = fs.readdirSync(ART_DIR)
            .reduce((sum, name) => sum + fs.statSync(path.join(ART_DIR, name)).size, 0);
        expect(totalBytes).toBeLessThan(2 * 1024 * 1024);
    });

    test("buildAtlases skips art/story when excludeGroups includes story", async () => {
        const tmpOut = path.join(ROOT, ".tmp-atlas-story-test");
        try {
            const built = await buildAtlases({
                artDir: path.join(ROOT, "art/story"),
                outDir: tmpOut,
                excludeGroups: ["storyboard-1"],
                importModule: async () => ({})
            });
            expect(built.report.sprites).toEqual([]);
        } finally {
            fs.rmSync(tmpOut, { recursive: true, force: true });
        }
    });
});
