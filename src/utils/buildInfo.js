/* global __BASE_URL__, __BUILD__ */

/** Where public/ is served from, ending in "/". "./" in the build that friends open from a web link (vite.config.web.js). */
export const BASE_URL = typeof __BASE_URL__ === "string" ? __BASE_URL__ : "/";

/** Which build this is, such as "2026-12-28 c02e184". "dev" on a developer's computer. */
export const BUILD_VERSION = typeof __BUILD__ === "string" ? __BUILD__ : "dev";
