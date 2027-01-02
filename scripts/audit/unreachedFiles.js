/** Finds code that the game never loads (F25). Run through unreached.mjs, which explains the list. */
import fs from "fs";
import path from "path";

const CODE = /\.(js|mjs|ts)$/;
const TEST = /__tests__|\.(test|spec)\./;
const IMPORTS = /(?:\bfrom\s*|\bimport\s*\(?\s*|new URL\(\s*)["'`]([^"'`\n]+)["'`]/g;
const REASON = /^(old|tool|[A-Z]+-?[A-Z]*\d+)\b/;

/** Comments hold example imports, so they are dropped; "://" in a string is not a comment. */
function importsOf(text) {
    const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
    return [...code.matchAll(IMPORTS)].map(match => match[1].split("?")[0]);
}

/** Files in src/ that index.html never loads, neither directly nor through imports and workers. */
export function findUnreached(root) {
    const src = path.join(root, "src");
    const files = fs.readdirSync(src, { recursive: true })
        .map(name => path.join(src, name))
        .filter(file => CODE.test(file) && !TEST.test(file) && !file.endsWith(".d.ts") && fs.statSync(file).isFile());
    const known = new Set(files);

    const resolve = (from, spec) => {
        const base = spec.startsWith("/src/") ? path.join(root, spec)
            : spec.startsWith("@core/") ? path.join(src, "core", spec.slice(6))
                : spec.startsWith(".") ? path.resolve(path.dirname(from), spec)
                    : null;
        return base && [base, `${base}.js`, `${base}.ts`, path.join(base, "index.js")].find(file => known.has(file));
    };

    const html = path.join(root, "index.html");
    const todo = [...fs.readFileSync(html, "utf8").matchAll(/["'](\/src\/[^"']+)["']/g)].map(match => resolve(html, match[1])).filter(Boolean);
    const seen = new Set();
    while (todo.length) {
        const file = todo.pop();
        if (seen.has(file)) continue;
        seen.add(file);
        for (const spec of importsOf(fs.readFileSync(file, "utf8"))) {
            const next = resolve(file, spec);
            if (next) todo.push(next);
        }
    }
    return files.filter(file => !seen.has(file)).map(file => path.relative(root, file).split(path.sep).join("/")).sort();
}

/** What is wrong between the files the game doesn't load and the list of known ones. Empty when all is well. */
export function compareWithList(unreached, list) {
    const now = new Set(unreached);
    return [
        ...unreached.filter(file => !(file in list)).map(file =>
            `${file} is new and the game never loads it. Connect it to the match or menu, or add it to scripts/audit/unreached.json with "tool" or the queue row that will connect it.`),
        ...Object.keys(list).filter(file => !now.has(file)).map(file =>
            `${file} is loaded by the game now, or gone. Take it out of scripts/audit/unreached.json.`),
        ...Object.entries(list).filter(([, why]) => !REASON.test(why)).map(([file, why]) =>
            `${file}: "${why}" is no reason. Use "tool" or a queue row such as "GM47".`)
    ];
}
