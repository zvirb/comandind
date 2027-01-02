/**
 * GV31 First War campaign character portraits, radio badges, and bespoke 3D
 * on-map sprites verification suite.
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "canvas";
import { buildAtlases } from "../../scripts/atlas/buildAtlases.js";

const ROOT = path.resolve(__dirname, "../..");
const ART_STORY_DIR = path.join(ROOT, "art/story/characters");
const PUB_STORY_DIR = path.join(ROOT, "public/assets/story/characters");
const SHARED_DIR = path.join(ROOT, "art/shared");

const EXPECTED_IDS = Array.from({ length: 34 }, (_, i) => `C50-${String(i + 1).padStart(2, "0")}`);
const REQUIRED_RADIO_STATES = ["calm", "urgent", "shaken", "static-cut"];

const EXPECTED_SPRITES = [
    // UNCC (10)
    "n-char-hollis", "n-char-lindqvist", "n-char-vance-kerr", "n-char-moreau",
    "n-char-kowalski", "n-char-shaw", "n-char-bergstrom", "n-char-boateng",
    "n-char-mansoor", "n-char-conti",
    // NALF (10 chars -> 13 sprites with 4 Child age stages)
    "n-char-khalid", "n-char-boutros", "n-char-senussi", "n-char-mehta",
    "n-char-fisherman", "n-char-child-age9", "n-char-child-age12", "n-char-child-age16",
    "n-char-child-age18", "n-char-layla", "n-char-tariq", "n-char-amira", "n-char-youssef",
    // GEC (7 chars -> 9 sprites with 3 Senn titles)
    "n-char-senn-chemist", "n-char-senn-commissioner", "n-char-senn-chairman",
    "n-char-young-chemist", "n-char-rochat", "n-char-meyer", "n-char-vetter",
    "n-char-steiger", "n-char-favre",
    // Civic / local leaders on map (4)
    "n-char-mahmoud", "n-char-umm-salma", "n-char-zahnd", "n-char-dvorak"
];

const FORBIDDEN_PATTERNS = [
    /\bGDI\b/i,
    /\bNod\b/i,
    /\bForgotten\b/i,
    /\bTiberium\b/i,
    /\bVisceroid\b/i,
    /\bmutants?\b/i
];

function listFilesRecursive(dir, base = dir) {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...listFilesRecursive(full, base));
        else out.push(path.relative(base, full).replace(/\\/g, "/"));
    }
    return out.sort();
}

describe("GV31 1950s First War characters (34 dossiers, 4 radio states, 36 bespoke 3D sprites)", () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(ART_STORY_DIR, "manifest.json"), "utf8"));

    test("contains all 34 canonical characters (10 UNCC, 10 NALF, 7 GEC, 7 CIVIC) and mirrors art/ to public/", () => {
        expect(manifest.characterCount).toBe(34);
        expect(manifest.countsByFaction).toEqual({ UNCC: 10, NALF: 10, GEC: 7, CIVIC: 7 });
        expect(manifest.characters.map((c) => c.id)).toEqual(EXPECTED_IDS);
        expect(manifest.reducedMotionSafe).toBe(true);

        const artFiles = listFilesRecursive(ART_STORY_DIR);
        const paintedFiles = artFiles.filter((rel) => rel.startsWith("painted/"));
        expect(paintedFiles).toHaveLength(39);
        expect(paintedFiles.every((rel) => rel.endsWith(".jpg"))).toBe(true);
        expect(fs.existsSync(path.join(PUB_STORY_DIR, "painted"))).toBe(false);

        const runtimeArtFiles = artFiles.filter((rel) => !rel.startsWith("painted/"));
        const pubFiles = listFilesRecursive(PUB_STORY_DIR);
        expect(pubFiles).toEqual(runtimeArtFiles);

        for (const rel of runtimeArtFiles) {
            const pubBuf = fs.readFileSync(path.join(PUB_STORY_DIR, rel));
            const artBuf = fs.readFileSync(path.join(ART_STORY_DIR, rel));
            expect(pubBuf.equals(artBuf)).toBe(true);
        }
    });

    test("every character has a non-empty dossier portrait and all 4 DS22 radio badge states", () => {
        expect(manifest.radioStates.map((s) => s.id)).toEqual(REQUIRED_RADIO_STATES);

        for (const char of manifest.characters) {
            const portraitPath = path.join(ART_STORY_DIR, char.portrait);
            expect(fs.existsSync(portraitPath)).toBe(true);
            expect(fs.statSync(portraitPath).size).toBeGreaterThan(8000);

            for (const stId of REQUIRED_RADIO_STATES) {
                const badgePath = path.join(ART_STORY_DIR, char.badges[stId]);
                expect(fs.existsSync(badgePath)).toBe(true);
                expect(fs.statSync(badgePath).size).toBeGreaterThan(4000);
            }
        }

        // Unnamed canon trio stay unnamed
        expect(manifest.characters.find((c) => c.id === "C50-15").unnamed).toBe(true);
        expect(manifest.characters.find((c) => c.id === "C50-16").unnamed).toBe(true);
        expect(manifest.characters.find((c) => c.id === "C50-22").unnamed).toBe(true);

        // Child from the Roof has 4 age stages (9, 12, 16, 18) and Senn has 3 titles
        const child = manifest.characters.find((c) => c.id === "C50-16");
        expect(child.variants.map((v) => v.id)).toEqual(["age9", "age12", "age16", "age18"]);
        expect(child.sprites).toEqual(["n-char-child-age9", "n-char-child-age12", "n-char-child-age16", "n-char-child-age18"]);

        const senn = manifest.characters.find((c) => c.id === "C50-21");
        expect(senn.variants.map((v) => v.id)).toEqual(["chemist", "commissioner", "chairman"]);
        expect(senn.sprites).toEqual(["n-char-senn-chemist", "n-char-senn-commissioner", "n-char-senn-chairman"]);
    });

    test("contains zero forbidden faction/crystal/mutant strings and pale-blue-only medical tags", () => {
        const text = fs.readFileSync(path.join(ART_STORY_DIR, "manifest.json"), "utf8");
        for (const pat of FORBIDDEN_PATTERNS) {
            expect(text).not.toMatch(pat);
        }
        const dataSrc = fs.readFileSync(path.join(ROOT, "scripts/art/characters-1950-data.mjs"), "utf8");
        for (const pat of FORBIDDEN_PATTERNS) {
            expect(dataSrc).not.toMatch(pat);
        }

        const lindqvist = manifest.characters.find((c) => c.id === "C50-02");
        const moreau = manifest.characters.find((c) => c.id === "C50-04");
        expect(lindqvist.medicalPaleBlue).toBe(true);
        expect(moreau.medicalPaleBlue).toBe(true);
        expect(manifest.medicalRule.toLowerCase()).toContain("pale-blue");
    });

    test("all 36 bespoke 3D character sprites exist with valid sprite.json, non-empty frames, and zero 2 px outer-ring clipping", async () => {
        expect(EXPECTED_SPRITES).toHaveLength(36);

        for (const id of EXPECTED_SPRITES) {
            const dir = path.join(SHARED_DIR, id);
            const jsonPath = path.join(dir, "sprite.json");
            const sheetPath = path.join(dir, "sheet.png");
            expect(fs.existsSync(jsonPath)).toBe(true);
            expect(fs.existsSync(sheetPath)).toBe(true);

            const meta = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
            expect(meta.size).toEqual([72, 72]);
            expect(meta.facings).toBe(8);
            expect(meta.team).toBe(false);
            expect(Object.keys(meta.animations)).toEqual(["idle", "walk", "action"]);

            const img = await loadImage(sheetPath);
            const [fw, fh] = meta.size;
            const cols = Object.values(meta.animations).reduce((s, a) => s + a.frames, 0);
            expect(img.width).toBe(cols * fw);
            expect(img.height).toBe(meta.facings * fh);

            const c = createCanvas(img.width, img.height);
            const ctx = c.getContext("2d");
            ctx.drawImage(img, 0, 0);

            let outerRingHits = 0;
            for (let r = 0; r < meta.facings; r++) {
                for (let col = 0; col < cols; col++) {
                    const data = ctx.getImageData(col * fw, r * fh, fw, fh).data;
                    let nonZero = 0;
                    for (let y = 0; y < fh; y++) {
                        for (let x = 0; x < fw; x++) {
                            const a = data[(y * fw + x) * 4 + 3];
                            if (a > 0) {
                                nonZero++;
                                if (x < 2 || x >= fw - 2 || y < 2 || y >= fh - 2) {
                                    outerRingHits++;
                                }
                            }
                        }
                    }
                    expect(nonZero).toBeGreaterThan(80);
                }
            }
            expect(outerRingHits).toBe(0);
        }
    }, 30000);

    test("buildAtlases excludes art/story/characters when excludeGroups includes characters", async () => {
        const tmpOut = path.join(ROOT, ".tmp-atlas-chars-test");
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
