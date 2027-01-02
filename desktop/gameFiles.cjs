// Hands the game's files to its window, as a web server would.
const fs = require("fs");
const path = require("path");
const { Readable } = require("stream");

const TYPES = {
    ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
    ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".png": "image/png",
    ".jpg": "image/jpeg", ".webp": "image/webp", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".m4a": "audio/mp4",
    ".webm": "video/webm", ".mp4": "video/mp4", ".woff2": "font/woff2"
};

/** The file of an address, or null when it lies outside the game's folder. */
function fileFor(root, url) {
    let asked;
    try {
        asked = decodeURIComponent(new URL(url).pathname);
    } catch {
        return null;
    }
    if (asked.includes("\0")) return null;
    const file = path.resolve(root, `.${asked === "/" ? "/index.html" : asked}`);
    return file.startsWith(root + path.sep) ? file : null;
}

/** First and last byte that a `Range` header asks for, or null for the whole file; "bad" when it can't be met. */
function byteRange(header, size) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? "");
    if (!match || (!match[1] && !match[2])) return null;
    const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    return start <= end && start < size ? { start, end } : "bad";
}

/** Answers one request. Sound and video ask for parts of a file, so ranges matter. */
async function answer(root, request) {
    const file = fileFor(path.resolve(root), request.url);
    const stat = file && await fs.promises.stat(file).catch(() => null);
    if (!stat?.isFile()) return new Response("Not found", { status: 404 });
    const headers = { "Content-Type": TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream", "Accept-Ranges": "bytes" };
    const range = byteRange(request.headers.get("Range"), stat.size);
    if (range === "bad") return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${stat.size}` } });
    const { start, end } = range ?? { start: 0, end: stat.size - 1 };
    headers["Content-Length"] = String(end - start + 1);
    if (range) headers["Content-Range"] = `bytes ${start}-${end}/${stat.size}`;
    const body = request.method === "HEAD" || stat.size === 0 ? null : Readable.toWeb(fs.createReadStream(file, { start, end }));
    return new Response(body, { status: range ? 206 : 200, headers });
}

module.exports = { answer, byteRange, fileFor };
