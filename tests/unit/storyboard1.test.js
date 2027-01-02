/**
 * GV10 + GV127 Storyboard I verification suite.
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

function listFilesRecursive(dir, prefix = "") {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) out.push(...listFilesRecursive(path.join(dir, entry.name), rel));
        else out.push(rel);
    }
    return out.sort();
}

function readWebpSize(buf) {
    if (buf.length < 30) return null;
    if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WEBP") return null;
    const chunk = buf.toString("ascii", 12, 16);
    if (chunk === "VP8X") {
        const width = 1 + buf.readUIntLE(24, 3);
        const height = 1 + buf.readUIntLE(27, 3);
        return { width, height, chunk };
    }
    if (chunk === "VP8 ") {
        const width = buf.readUInt16LE(26) & 0x3fff;
        const height = buf.readUInt16LE(28) & 0x3fff;
        return { width, height, chunk };
    }
    if (chunk === "VP8L") {
        const bits = buf.readUInt32LE(21);
        const width = 1 + (bits & 0x3fff);
        const height = 1 + ((bits >> 14) & 0x3fff);
        return { width, height, chunk };
    }
    return null;
}

describe("GV10 / GV127 Storyboard I (The First Cherenkovite War, 1947-1956)", () => {
    test("contains all 28 canonical panels in exact order and mirrors art/ to public/", () => {
        const manifest = readManifest(ART_DIR);
        expect(manifest.panelCount).toBe(28);
        expect(manifest.panels.map((p) => p.id)).toEqual(CANONICAL_IDS);

        const artFiles = listFilesRecursive(ART_DIR);
        const pubFiles = listFilesRecursive(PUBLIC_DIR);
        expect(pubFiles).toEqual(artFiles);

        for (const file of artFiles) {
            expect(fs.readFileSync(path.join(PUBLIC_DIR, file)).equals(fs.readFileSync(path.join(ART_DIR, file)))).toBe(true);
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

    test("every GV127 painted plate is a valid, high-resolution 16:9 WebP mirrored in art/ and public/", () => {
        const manifest = readManifest(ART_DIR);
        let totalPlateBytes = 0;

        for (const panel of manifest.panels) {
            expect(panel.plate).toBe(`plates/${panel.slug}.webp`);
            expect(panel.file).toBe(`${panel.slug}.svg`);
            expect(panel.overlay).toBeTruthy();

            const artPath = path.join(ART_DIR, panel.plate);
            const pubPath = path.join(PUBLIC_DIR, panel.plate);
            expect(fs.existsSync(artPath)).toBe(true);
            expect(fs.existsSync(pubPath)).toBe(true);

            const artBuf = fs.readFileSync(artPath);
            const pubBuf = fs.readFileSync(pubPath);
            expect(pubBuf.equals(artBuf)).toBe(true);
            expect(artBuf.length).toBeGreaterThan(50 * 1024);

            const dims = readWebpSize(artBuf);
            expect(dims).not.toBeNull();
            expect(dims.width).toBeGreaterThanOrEqual(1280);
            expect(dims.height).toBeGreaterThanOrEqual(720);
            expect(dims.width / dims.height).toBeCloseTo(16 / 9, 2);

            totalPlateBytes += artBuf.length;
        }

        // All 28 painted WebP plates should be substantial, non-trivial high-resolution artwork.
        expect(totalPlateBytes).toBeGreaterThan(2 * 1024 * 1024);
    });

    test("contains zero forbidden faction/crystal names and zero green-crystal hexes", () => {
        const files = listFilesRecursive(ART_DIR).filter((file) => !file.endsWith(".webp"));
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

    test("keeps animated overlay SVGs present and SVG-only footprint lean (< 2 MB)", () => {
        const manifest = readManifest(ART_DIR);
        expect(manifest.overlays.length).toBeGreaterThanOrEqual(5);
        for (const overlayFile of manifest.overlays) {
            const svg = fs.readFileSync(path.join(ART_DIR, overlayFile), "utf8");
            expect(svg).toContain('viewBox="0 0 1280 720"');
            expect(svg).toContain("prefers-reduced-motion");
        }

        const totalBytes = listFilesRecursive(ART_DIR)
            .filter((name) => !name.endsWith(".webp"))
            .reduce((sum, name) => sum + fs.statSync(path.join(ART_DIR, name)).size, 0);
        expect(totalBytes).toBeLessThan(2 * 1024 * 1024);
    });

    test("buildAtlases skips art/story when excludeGroups includes story", async () => {
        const tmpOut = path.join(ROOT, ".tmp-atlas-story-test");
        try {
            const built = await buildAtlases({
                artDir: path.join(ROOT, "art/story"),
                outDir: tmpOut,
                excludeGroups: ["storyboard-1", "characters"],
                importModule: async () => ({})
            });
            expect(built.report.sprites).toEqual([]);
        } finally {
            fs.rmSync(tmpOut, { recursive: true, force: true });
        }
    });
});
