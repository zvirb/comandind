#!/usr/bin/env node
/**
 * Open-source animal audio source finder (AU24 / AU16 / AU23).
 *
 * Searches Freesound (CC0 first, then CC-BY) and Wikimedia Commons API
 * (US Govt Public Domain, CC0, CC-BY) for genuine wildlife/farm field recordings.
 * Hard-rejects NC, ND, SA, missing licences, pronunciations, human imitations,
 * synths, cartoons, and commercial sound library reuploads.
 *
 * Usage:
 *   node scripts/audio/find-animal-sources.mjs --query "cow moo" [--limit 6] [--source all|freesound|commons]
 *   node scripts/audio/find-animal-sources.mjs --species cow,sheep,wolf [--out /tmp/animal-candidates.json]
 *   node scripts/audio/find-animal-sources.mjs --catalog [--out /tmp/animal-candidates.json]
 */

import fs from "node:fs";
import path from "node:path";

const USER_AGENT = "CommandAndIndependentThoughtAudioBot/1.0 (https://github.com/zvirb/comandind; open-source game audio curation)";
const RATE_LIMIT_MS = 450;
let lastRequestAt = 0;

const REJECT_TITLE_PATTERNS = [
    /\bimitat/i, /\bhuman\b/i, /\bperson\b/i, /\bman\s+(?:imit|bark|meow|moo|roar)/i,
    /\bvoice\s+over/i, /\bspeech\b/i, /\bspoken\b/i, /\bpronounc/i, /\bspeak(?:ing)?\b/i,
    /\bsynth(?:esiz|etic)?\b/i, /\bcartoon/i, /\bcomic\b/i, /\btoy\b/i, /\bsqueak(?:y|ing)?\s+toy/i,
    /\bplush\b/i, /\brobot\b/i, /\bmonster\b/i, /\bdragon\b/i, /\bdemon\b/i, /\bzombie\b/i,
    /\bmusic\b/i, /\bbeat\b/i, /\bremix\b/i, /\bpodcast\b/i, /\bringtone\b/i, /\bmegaphone\b/i,
    /\bsound\s+ideas\b/i, /\bhollywood\s+edge\b/i, /\bbbc\s+sound/i, /\bparody\b/i, /\bfunny\b/i,
    /\bll-q\d+/i, /\ben-us-/i, /\ben-uk-/i, /\ben-au-/i, /\bde-/i, /\bfr-/i, /\beo-/i, /\bnl-/i,
    /\bru-/i, /\bes-/i, /\bit-/i, /\bpl-/i, /\bsv-/i, /\bja-/i, /\bzh-/i, /\bko-/i,
    /\bmovie\b/i, /\bgame\s+sfx\b/i, /\b8-?bit\b/i, /\bchiptune\b/i, /\bfx\s+synth/i,
    /\blecture\b/i, /\binterview\b/i, /\bstory\b/i, /\baudiobook\b/i, /\bepisode\b/i,
    /\bsymphony\b/i, /\bconcerto\b/i, /\bpiano\b/i, /\bguitar\b/i, /\bviolin\b/i, /\bflute\b/i,
    /\baccordion\b/i, /\bhorn\s+section\b/i, /\bfarm\s+song\b/i, /\bnursery\b/i, /\bmacdonald/i,
    /\balarm\s+clock\b/i, /\bdoorbell\b/i, /\bsiren\b/i
];

const REJECT_TAG_WORDS = new Set([
    "synth", "synthesizer", "synthesized", "cartoon", "imitation", "human", "voice", "vocal-imitation",
    "mouth", "toy", "squeaky", "music", "musical", "melody", "beat", "hiphop", "dubstep", "techno",
    "edm", "podcast", "speech", "spoken", "dialogue", "video-game", "8bit", "chiptune", "sci-fi",
    "scifi", "monster", "dragon", "horror-synth"
]);

const ALLOWED_LICENSES = new Set([
    "CC0-1.0",
    "PD-USGov-NPS",
    "PD-USGov-NOAA",
    "PD-USGov-FWS",
    "PD-Mark-1.0",
    "CC-BY-3.0",
    "CC-BY-4.0"
]);

async function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchText(url, retries = 3) {
    for (let attempt = 0; attempt <= retries; attempt++) {
        const wait = RATE_LIMIT_MS - (Date.now() - lastRequestAt);
        if (wait > 0) await sleep(wait);
        lastRequestAt = Date.now();
        try {
            const res = await fetch(url, {
                headers: { "User-Agent": USER_AGENT },
                signal: AbortSignal.timeout(15000)
            });
            if (res.status === 429 || res.status >= 500) {
                const retryAfter = Number(res.headers.get("retry-after") || 0);
                const backoff = Math.max(retryAfter * 1000, 1200 * (attempt + 1));
                await sleep(backoff);
                continue;
            }
            if (!res.ok) return null;
            return await res.text();
        } catch {
            if (attempt === retries) return null;
            await sleep(1000 * (attempt + 1));
        }
    }
    return null;
}

async function headOk(url) {
    try {
        const wait = 200 - (Date.now() - lastRequestAt);
        if (wait > 0) await sleep(wait);
        lastRequestAt = Date.now();
        const res = await fetch(url, {
            method: "HEAD",
            headers: { "User-Agent": USER_AGENT },
            signal: AbortSignal.timeout(10000)
        });
        return res.ok;
    } catch {
        return false;
    }
}

function decodeHtml(str) {
    return String(str || "")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&#x27;/g, "'")
        .replace(/&nbsp;/g, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function normalizeFreesoundLicense(html) {
    if (/creativecommons\.org\/publicdomain\/zero\/1\.0/i.test(html)) {
        return { license: "CC0-1.0", licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/" };
    }
    if (/creativecommons\.org\/licenses\/by\/4\.0/i.test(html) && !/by-(?:nc|nd|sa)/i.test(html.match(/creativecommons\.org\/licenses\/by[^"'<\s]*/i)?.[0] || "")) {
        return { license: "CC-BY-4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/" };
    }
    if (/creativecommons\.org\/licenses\/by\/3\.0/i.test(html) && !/by-(?:nc|nd|sa)/i.test(html.match(/creativecommons\.org\/licenses\/by[^"'<\s]*/i)?.[0] || "")) {
        return { license: "CC-BY-3.0", licenseUrl: "https://creativecommons.org/licenses/by/3.0/" };
    }
    return null;
}

function normalizeCommonsLicense(shortName, usageTerms, categories = []) {
    const raw = `${shortName} ${usageTerms}`.toLowerCase();
    const cats = categories.map((c) => c.toLowerCase());
    if (/\b(?:nc|nd|sa|non-?commercial|no-?deriv|share-?alike|gfdl)\b/.test(raw)) return null;
    if (cats.some((c) => c.includes("pd us nps") || c.includes("national park service"))) {
        return { license: "PD-USGov-NPS", licenseUrl: "https://commons.wikimedia.org/wiki/Commons:Copyright_tags/Country-specific_tags#United_States_federal_government" };
    }
    if (cats.some((c) => c.includes("pd us noaa"))) {
        return { license: "PD-USGov-NOAA", licenseUrl: "https://commons.wikimedia.org/wiki/Commons:Copyright_tags/Country-specific_tags#United_States_federal_government" };
    }
    if (cats.some((c) => c.includes("pd us fws"))) {
        return { license: "PD-USGov-FWS", licenseUrl: "https://commons.wikimedia.org/wiki/Commons:Copyright_tags/Country-specific_tags#United_States_federal_government" };
    }
    if (/cc0|cc-zero/.test(raw) || cats.some((c) => c.includes("cc-zero"))) {
        return { license: "CC0-1.0", licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/" };
    }
    if (/public domain/.test(raw) || /\bpd\b/.test(raw)) {
        return { license: "PD-Mark-1.0", licenseUrl: "https://creativecommons.org/publicdomain/mark/1.0/" };
    }
    if (/cc by 4\.0|cc-by-4\.0/.test(raw)) {
        return { license: "CC-BY-4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/" };
    }
    if (/cc by 3\.0|cc-by-3\.0/.test(raw)) {
        return { license: "CC-BY-3.0", licenseUrl: "https://creativecommons.org/licenses/by/3.0/" };
    }
    return null;
}

function isRejectedText(title, author, tags = [], allowSong = false) {
    const combined = `${title} ${author}`;
    for (const pat of REJECT_TITLE_PATTERNS) {
        if (pat.test(combined)) return true;
    }
    if (!allowSong && /\bsong\b/i.test(title) && !/\b(?:bird|lark|sparrow|canary|thrush|robin|warbler|finch|nightingale|magpie|dove|wren|crow|owl)\b/i.test(title)) {
        return true;
    }
    for (const t of tags) {
        if (REJECT_TAG_WORDS.has(String(t).toLowerCase())) return true;
    }
    return false;
}

async function searchFreesound(query, { licenseFilter = "Creative Commons 0", limit = 6, allowSong = false } = {}) {
    const searchUrl = `https://freesound.org/search/?q=${encodeURIComponent(query)}&f=license%3A%22${encodeURIComponent(licenseFilter)}%22&s=Downloads+%28highest+first%29`;
    const html = await fetchText(searchUrl);
    if (!html) return [];

    const seen = new Set();
    const pages = [];
    for (const m of html.matchAll(/href="(\/people\/([^/"']+)\/sounds\/(\d+)\/)"/g)) {
        const [, rel, user, id] = m;
        if (seen.has(id)) continue;
        seen.add(id);
        pages.push({ rel, user, id });
        if (pages.length >= limit * 2) break;
    }

    const results = [];
    for (const { rel, user, id } of pages) {
        const pageUrl = `https://freesound.org${rel}`;
        const pageHtml = await fetchText(pageUrl);
        if (!pageHtml) continue;

        const licBlock = pageHtml.match(/<a[^>]+href="(https?:\/\/creativecommons\.org\/[^"]+)"/i)?.[1] || "";
        const lic = normalizeFreesoundLicense(licBlock);
        if (!lic || !ALLOWED_LICENSES.has(lic.license)) continue;

        const ogTitle = pageHtml.match(/property="og:title"\s+content="([^"]+)"/i)?.[1]
            || pageHtml.match(/<title>([^<]+)<\/title>/i)?.[1]
            || "";
        const title = decodeHtml(ogTitle.replace(/\s+by\s+.+?\s*-\s*Freesound.*$/i, "").replace(/^Freesound\s*-\s*/i, ""));

        const tagMatches = [...pageHtml.matchAll(/\/search\/\?f=tag%3A[^"]+">([^<]+)</g)].map((m) => decodeHtml(m[1]).toLowerCase());
        const descMatch = pageHtml.match(/id="sound_description"[^>]*>([\s\S]*?)<\/div>/i)?.[1] || "";
        const description = decodeHtml(descMatch).slice(0, 220);

        if (isRejectedText(title, user, tagMatches, allowSong)) continue;
        if (/sound ideas|hollywood edge|imitat(?:e|ed|ing|ion)/i.test(description)) continue;

        const lqMp3 = pageHtml.match(/https:\/\/cdn\.freesound\.org\/previews\/\d+\/\d+_\d+-lq\.mp3/)?.[0];
        const hqMp3 = pageHtml.match(/https:\/\/cdn\.freesound\.org\/previews\/\d+\/\d+_\d+-hq\.mp3/)?.[0];
        const lqOgg = pageHtml.match(/https:\/\/cdn\.freesound\.org\/previews\/\d+\/\d+_\d+-lq\.ogg/)?.[0];
        const basePreview = (hqMp3 || lqMp3 || lqOgg || "").replace(/-(?:hq|lq)\.(?:mp3|ogg)$/, "");
        if (!basePreview) continue;

        const hqOggUrl = `${basePreview}-hq.ogg`;
        const hqMp3Url = `${basePreview}-hq.mp3`;
        const downloadUrl = (await headOk(hqOggUrl)) ? hqOggUrl : ((await headOk(hqMp3Url)) ? hqMp3Url : lqMp3);
        if (!downloadUrl) continue;

        results.push({
            source: "freesound",
            sourceId: id,
            sourceUrl: pageUrl,
            downloadUrl,
            title,
            author: decodeHtml(user),
            license: lic.license,
            licenseUrl: lic.licenseUrl,
            tags: tagMatches.slice(0, 10),
            description
        });
        if (results.length >= limit) break;
    }
    return results;
}

async function searchCommons(query, { limit = 6, allowSong = false } = {}) {
    const params = new URLSearchParams({
        action: "query",
        generator: "search",
        gsrnamespace: "6",
        gsrsearch: `${query} filetype:audio`,
        gsrlimit: String(Math.min(25, limit * 3)),
        prop: "imageinfo|categories",
        iiprop: "url|size|mime|extmetadata",
        cllimit: "40",
        format: "json"
    });
    const text = await fetchText(`https://commons.wikimedia.org/w/api.php?${params}`);
    if (!text) return [];
    let data;
    try {
        data = JSON.parse(text);
    } catch {
        return [];
    }

    const pages = Object.values(data?.query?.pages || {});
    const results = [];
    for (const p of pages) {
        const title = p.title || "";
        const ii = p.imageinfo?.[0];
        if (!ii?.url) continue;
        const mime = ii.mime || "";
        if (!/(audio|ogg|flac|wav|mpeg)/i.test(mime)) continue;
        if ((ii.size || 0) > 25_000_000 || (ii.size || 0) < 3000) continue;

        const em = ii.extmetadata || {};
        const shortName = decodeHtml(em.LicenseShortName?.value || "");
        const usageTerms = decodeHtml(em.UsageTerms?.value || "");
        const artist = decodeHtml(em.Artist?.value || "") || "Wikimedia Commons contributor";
        const categories = (p.categories || []).map((c) => c.title || "");
        const lic = normalizeCommonsLicense(shortName, usageTerms, categories);
        if (!lic || !ALLOWED_LICENSES.has(lic.license)) continue;

        const cleanTitle = title.replace(/^File:/, "");
        if (isRejectedText(cleanTitle, artist, [], allowSong)) continue;
        if (/sound ideas|pronunciation|spoken article|wikimedia\.org\/.*ll-q/i.test(cleanTitle)) continue;

        const descUrl = ii.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;
        const cleanUrl = ii.url.split("?")[0];

        results.push({
            source: "commons",
            sourceId: String(p.pageid || cleanTitle),
            sourceUrl: descUrl,
            downloadUrl: cleanUrl,
            title: cleanTitle,
            author: artist.slice(0, 120),
            license: lic.license,
            licenseUrl: lic.licenseUrl,
            mime,
            sizeBytes: ii.size || 0
        });
        if (results.length >= limit) break;
    }
    return results;
}

const DEFAULT_SPECIES_QUERIES = {
    // 12 Farm & Wild Herds
    cow: { q: ["cow moo", "cattle lowing", "Bos taurus"], allowSong: false },
    sheep: { q: ["sheep bleat", "lamb baa", "Ovis aries"], allowSong: false },
    pig: { q: ["pig oink grunt", "farm pig squeal", "Sus scrofa domesticus"], allowSong: false },
    hen: { q: ["chicken cluck hen", "hen cackle", "Gallus gallus"], allowSong: false },
    goat: { q: ["goat bleat", "Capra hircus"], allowSong: false },
    horse: { q: ["horse neigh whinny", "horse snort hooves"], allowSong: false },
    camel: { q: ["camel grunt groan", "dromedary camel sound", "Camelus"], allowSong: false },
    dog: { q: ["dog bark", "dog whine growl"], allowSong: false },
    deer: { q: ["deer grunt", "stag bellow bugle", "Cervus elaphus"], allowSong: false },
    gazelle: { q: ["gazelle snort bark", "antelope call", "impala grunt"], allowSong: false },
    reindeer: { q: ["reindeer grunt", "caribou grunt", "Rangifer tarandus"], allowSong: false },
    kangaroo: { q: ["kangaroo thump grunt", "kangaroo cough", "Macropus"], allowSong: false },
    // Shared herd foley
    "herd-graze": { q: ["cow eating grass chewing", "horse grazing grass"], allowSong: false },
    "herd-walk": { q: ["hooves walking grass dirt", "cattle walking herd"], allowSong: false },
    // 7 Village Pets & Town Poultry
    cat: { q: ["cat meow", "cat hiss"], allowSong: false },
    cockerel: { q: ["rooster crow", "cockerel crowing"], allowSong: false },
    duck: { q: ["duck quack", "mallard duck"], allowSong: false },
    donkey: { q: ["donkey bray", "Equus asinus"], allowSong: false },
    pigeon: { q: ["pigeon coo", "pigeon wings flapping", "Columba livia"], allowSong: true },
    sparrow: { q: ["house sparrow chirp", "Passer domesticus"], allowSong: true },
    "cage-bird": { q: ["canary singing chirp", "budgerigar chirp"], allowSong: true },
    // 11 Tree, Biome & Australian Birds
    crow: { q: ["crow caw", "raven croak", "Corvus corax"], allowSong: true },
    gull: { q: ["seagull cry", "herring gull call", "Larus"], allowSong: true },
    owl: { q: ["owl hoot", "great horned owl", "barred owl"], allowSong: true },
    "bird-flock": { q: ["birds taking off wings flush", "flock of birds flying away"], allowSong: true },
    dove: { q: ["mourning dove coo", "turtle dove coo", "Streptopelia"], allowSong: true },
    lark: { q: ["skylark singing", "meadowlark song", "Alauda arvensis"], allowSong: true },
    vulture: { q: ["vulture hiss cry", "condor bird screech", "buzzard cry"], allowSong: true },
    kookaburra: { q: ["kookaburra laugh", "Dacelo novaeguineae"], allowSong: true },
    magpie: { q: ["australian magpie warble", "Cracticus tibicen", "Gymnorhina tibicen"], allowSong: true },
    cockatoo: { q: ["cockatoo screech", "sulphur crested cockatoo", "Cacatua galerita"], allowSong: true },
    "drop-bear": { q: ["koala bellow growl", "Phascolarctos cinereus"], allowSong: false },
    // 26 Dangerous Animals
    wolf: { q: ["wolf howl", "wolf growl snarl", "Canis lupus"], allowSong: false },
    alligator: { q: ["alligator bellow", "alligator hiss", "Alligator mississippiensis"], allowSong: false },
    crocodile: { q: ["crocodile growl hiss", "crocodile jaw snap", "Crocodylus"], allowSong: false },
    "black-panther": { q: ["panther growl", "jaguar roar grunt", "Panthera onca"], allowSong: false },
    "brown-bear": { q: ["bear growl roar", "grizzly bear huff", "Ursus arctos"], allowSong: false },
    "polar-bear": { q: ["polar bear growl", "bear huff low", "Ursus maritimus"], allowSong: false },
    "wild-boar": { q: ["wild boar grunt", "boar snort", "Sus scrofa"], allowSong: false },
    lynx: { q: ["lynx growl yowl", "bobcat scream", "Lynx rufus"], allowSong: false },
    adder: { q: ["viper hiss snake", "snake hiss", "Vipera berus"], allowSong: false },
    hyena: { q: ["hyena laugh whoop", "Crocuta crocuta"], allowSong: false },
    leopard: { q: ["leopard growl grunt", "Panthera pardus"], allowSong: false },
    cobra: { q: ["cobra hiss", "snake strike hiss", "Naja"], allowSong: false },
    scorpion: { q: ["insect skitter dry leaves", "beetle stridulation hiss", "sand scurry"], allowSong: false },
    wolverine: { q: ["wolverine growl snarl", "badger growl", "Gulo gulo"], allowSong: false },
    walrus: { q: ["walrus bellow bark", "Odobenus rosmarus"], allowSong: false },
    hippo: { q: ["hippopotamus grunt honk", "Hippopotamus amphibius"], allowSong: false },
    tiger: { q: ["tiger roar growl", "Panthera tigris"], allowSong: false },
    elephant: { q: ["elephant trumpet", "elephant rumble", "Elephas maximus"], allowSong: false },
    "giant-snake": { q: ["python hiss", "large snake hiss", "boa constrictor hiss"], allowSong: false },
    "mosquito-swarm": { q: ["mosquito buzz", "mosquito swarm"], allowSong: false },
    cougar: { q: ["cougar scream growl", "mountain lion", "Puma concolor"], allowSong: false },
    "snow-leopard": { q: ["snow leopard chuff growl", "Panthera uncia"], allowSong: false },
    eagle: { q: ["eagle screech cry", "bald eagle", "golden eagle"], allowSong: true },
    dingo: { q: ["dingo howl", "Canis lupus dingo"], allowSong: false },
    "brown-snake": { q: ["snake hiss grass", "snake slither rustle"], allowSong: false },
    cassowary: { q: ["cassowary boom call", "Casuarius", "emu drum boom"], allowSong: false },
    // 4 Sea Animals
    shark: { q: ["water splash surface", "fast water splash slice", "ocean wave splash"], allowSong: false },
    dolphin: { q: ["dolphin whistle", "dolphin clicks", "Tursiops truncatus"], allowSong: false },
    "killer-whale": { q: ["killer whale", "orca whale", "Orcinus orca"], allowSong: false },
    seal: { q: ["seal bark", "sea lion bark", "Zalophus californianus"], allowSong: false }
};

function parseArgs(argv) {
    const opts = { query: null, species: null, catalog: false, limit: 5, source: "all", out: null, allowSong: false };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a === "--query") opts.query = argv[++i];
        else if (a === "--species") opts.species = argv[++i].split(",").map((s) => s.trim()).filter(Boolean);
        else if (a === "--catalog") opts.catalog = true;
        else if (a === "--limit") opts.limit = Number(argv[++i]) || 5;
        else if (a === "--source") opts.source = argv[++i];
        else if (a === "--out") opts.out = argv[++i];
        else if (a === "--allow-song") opts.allowSong = true;
    }
    return opts;
}

async function searchOne(queries, { limit, source, allowSong }) {
    const out = [];
    const seen = new Set();
    const pushUnique = (items) => {
        for (const item of items) {
            const key = `${item.source}:${item.sourceId}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push(item);
        }
    };

    for (const q of queries) {
        if (source === "all" || source === "commons") {
            pushUnique(await searchCommons(q, { limit, allowSong }));
        }
        if (source === "all" || source === "freesound") {
            pushUnique(await searchFreesound(q, { licenseFilter: "Creative Commons 0", limit, allowSong }));
            if (out.filter((x) => x.source === "freesound").length < limit) {
                pushUnique(await searchFreesound(q, { licenseFilter: "Attribution", limit: Math.ceil(limit / 2), allowSong }));
            }
        }
        if (out.length >= limit * 2) break;
    }
    return out;
}

async function main() {
    const opts = parseArgs(process.argv.slice(2));
    let output;

    if (opts.query) {
        const items = await searchOne([opts.query], { limit: opts.limit, source: opts.source, allowSong: opts.allowSong });
        output = { query: opts.query, count: items.length, results: items };
    } else if (opts.catalog || opts.species) {
        const targets = opts.catalog ? Object.keys(DEFAULT_SPECIES_QUERIES) : opts.species;
        output = {};
        for (const sp of targets) {
            const entry = DEFAULT_SPECIES_QUERIES[sp];
            if (!entry) {
                console.error(`Unknown species key: ${sp}`);
                continue;
            }
            const items = await searchOne(entry.q, { limit: opts.limit, source: opts.source, allowSong: entry.allowSong });
            output[sp] = items;
            const cc0 = items.filter((i) => i.license === "CC0-1.0" || i.license.startsWith("PD-")).length;
            console.error(`[${sp}] ${items.length} candidates (${cc0} CC0/PD)`);
        }
    } else {
        console.log("Usage: node scripts/audio/find-animal-sources.mjs (--query <q> | --species a,b | --catalog) [--limit N] [--source all|freesound|commons] [--out file.json]");
        process.exit(1);
    }

    const json = JSON.stringify(output, null, 2) + "\n";
    if (opts.out) {
        fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true });
        fs.writeFileSync(opts.out, json, "utf8");
        console.error(`Wrote ${opts.out}`);
    } else {
        process.stdout.write(json);
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
