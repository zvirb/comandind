import fs from "fs";
import path from "path";

const REPO_ROOT = path.resolve(__dirname, "../../..");
const CAST_PATH = path.join(REPO_ROOT, "scripts/audio/voice-cast.json");
const LOCALES_DIR = path.join(REPO_ROOT, "public/locales/en");
const SCRIPT_PATH = path.join(LOCALES_DIR, "voices-cast-audition.json");
const VOICES_DIR = path.join(REPO_ROOT, "public/assets/audio/voices");
const MANIFEST_PATH = path.join(VOICES_DIR, "manifest.json");

const BANNED_TERMS = [/\bGDI\b/i, /\bNod\b/i, /\bBrotherhood\b/i, /\bTiberium\b/i, /\bmutant/i, /\bForgotten\b/i, /\bwalker(s)?\b/i, /\bstrider(s)?\b/i];
const GEC_BANNED_TERMS = [/\btesla\b/i, /\bcoil(s)?\b/i, /\barc(s)?\b/i, /\blightning\b/i];
const API_KEY_PATTERN = /AIza[0-9A-Za-z_-]{20,}/;

const readJson = (filePath) => JSON.parse(fs.readFileSync(filePath, "utf8"));
const loadAllVoiceLines = () => {
    const files = fs.readdirSync(LOCALES_DIR)
        .filter((name) => /^voices-.+\.json$/.test(name))
        .sort((a, b) => a.localeCompare(b, "en"));
    return files.flatMap((name) => readJson(path.join(LOCALES_DIR, name)).lines ?? []);
};

describe("VO05 voice cast sheet", () => {
    const cast = readJson(CAST_PATH);
    const validGroups = new Set(["uncc", "nalf", "gec", "radio", "announcer", "town"]);
    const validEngines = new Set(["gemini", "kokoro"]);

    test("has at least 24 distinct, well-formed roles with adults for military lines", () => {
        expect(cast.roles.length).toBeGreaterThanOrEqual(24);
        const ids = new Set();
        for (const role of cast.roles) {
            expect(role.id).toBeTruthy();
            expect(ids.has(role.id)).toBe(false);
            ids.add(role.id);
            expect(role.name.trim().length).toBeGreaterThan(0);
            expect(validGroups.has(role.group)).toBe(true);
            expect(role.accent.trim().length).toBeGreaterThan(0);
            expect(typeof role.age).toBe("number");
            expect(role.age).toBeGreaterThanOrEqual(18);
            expect(role.style.trim().length).toBeGreaterThan(0);
            expect(Object.keys(cast.filters)).toContain(role.filter);
            expect(validEngines.has(role.engine)).toBe(true);
            expect(role.geminiVoice).toBeTruthy();
            expect(role.kokoroVoice).toBeTruthy();
        }
        const youth = cast.roles.find((r) => r.id === "town-youth");
        expect(youth).toBeDefined();
        expect(youth.age).toBeGreaterThanOrEqual(18);
        expect(`${youth.style} ${youth.notes || ""}`).toMatch(/light adult voice/i);
    });
});

describe("VO05 cast audition scripts", () => {
    const cast = readJson(CAST_PATH);
    const script = readJson(SCRIPT_PATH);

    test("provides at least 3 unique, lore-compliant lines per cast role", () => {
        const counts = new Map(cast.roles.map((r) => [r.id, 0]));
        const ids = new Set();

        for (const line of script.lines) {
            expect(line.id).toBeTruthy();
            expect(ids.has(line.id)).toBe(false);
            ids.add(line.id);
            expect(counts.has(line.role)).toBe(true);
            counts.set(line.role, counts.get(line.role) + 1);
            expect(line.text.trim().length).toBeGreaterThan(0);
        }

        for (const [roleId, count] of counts.entries()) {
            expect({ roleId, count }).toEqual({ roleId, count: expect.any(Number) });
            expect(count).toBeGreaterThanOrEqual(3);
        }
    });

    test("all voice locale packs have unique IDs, valid roles, and no banned terms", () => {
        const validRoles = new Set(cast.roles.map((r) => r.id));
        const ids = new Set();
        const lines = loadAllVoiceLines();
        expect(lines.length).toBeGreaterThanOrEqual(script.lines.length);

        for (const line of lines) {
            expect(line.id).toBeTruthy();
            expect(ids.has(line.id)).toBe(false);
            ids.add(line.id);
            expect(validRoles.has(line.role)).toBe(true);
            expect(line.text.trim().length).toBeGreaterThan(0);

            const combined = [line.text, ...(line.turns ?? []).map((t) => t.text)].join(" ");
            for (const banned of BANNED_TERMS) {
                expect(combined).not.toMatch(banned);
            }
            if (line.role.startsWith("gec-") || line.role === "radio-gec") {
                for (const banned of GEC_BANNED_TERMS) {
                    expect(combined).not.toMatch(banned);
                }
            }
        }
    });
});

describe("VO05 generated voice assets and manifest", () => {
    test("manifest matches lines 1-to-1, with no orphan files and valid DS18 loudness", () => {
        expect(fs.existsSync(MANIFEST_PATH)).toBe(true);
        const lines = loadAllVoiceLines();
        const manifest = readJson(MANIFEST_PATH);
        const declaredIds = new Set(lines.map((l) => l.id));
        const manifestIds = new Set(manifest.lines.map((l) => l.id));

        expect(manifestIds.size).toBe(declaredIds.size);
        for (const id of declaredIds) {
            expect(manifestIds.has(id)).toBe(true);
        }

        const expectedFiles = new Set(["manifest.json"]);
        for (const entry of manifest.lines) {
            expect(declaredIds.has(entry.id)).toBe(true);
            expect(entry.ogg).toBe(`/assets/audio/voices/${entry.id}.ogg`);
            expect(entry.m4a).toBe(`/assets/audio/voices/${entry.id}.m4a`);
            expectedFiles.add(`${entry.id}.ogg`);
            expectedFiles.add(`${entry.id}.m4a`);

            const oggPath = path.join(VOICES_DIR, `${entry.id}.ogg`);
            const m4aPath = path.join(VOICES_DIR, `${entry.id}.m4a`);
            expect(fs.existsSync(oggPath)).toBe(true);
            expect(fs.statSync(oggPath).size).toBeGreaterThan(0);
            expect(fs.existsSync(m4aPath)).toBe(true);
            expect(fs.statSync(m4aPath).size).toBeGreaterThan(0);

            expect(entry.duration).toBeGreaterThan(0.5);
            expect(entry.meanDb).toBeGreaterThanOrEqual(-24);
            expect(entry.meanDb).toBeLessThanOrEqual(-11);
            expect(entry.peakDb).toBeLessThanOrEqual(-0.9);
        }

        // Every audio file on disk must belong to a declared line
        for (const name of fs.readdirSync(VOICES_DIR)) {
            expect(expectedFiles.has(name)).toBe(true);
        }
    });
});

describe("VO05 secret hygiene", () => {
    const dirsToScan = [
        path.join(REPO_ROOT, "scripts/audio"),
        path.join(REPO_ROOT, "public/locales"),
        path.join(REPO_ROOT, "public/assets/audio"),
        path.join(REPO_ROOT, "src/audio")
    ];
    const textExts = new Set([".js", ".mjs", ".cjs", ".json", ".py", ".md", ".txt"]);

    const walk = (dir) => {
        if (!fs.existsSync(dir)) return [];
        const files = [];
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) files.push(...walk(full));
            else if (textExts.has(path.extname(entry.name).toLowerCase())) files.push(full);
        }
        return files;
    };

    test("contains no committed Gemini API key patterns", () => {
        for (const dir of dirsToScan) {
            for (const filePath of walk(dir)) {
                const text = fs.readFileSync(filePath, "utf8");
                expect(text).not.toMatch(API_KEY_PATTERN);
            }
        }
    });
});
