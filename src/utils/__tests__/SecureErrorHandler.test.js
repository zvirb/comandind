import { secureErrorHandler } from "../SecureErrorHandler.js";

describe("SecureErrorHandler path patterns", () => {
    const redact = (text) => secureErrorHandler.sensitivePatterns
        .reduce((out, pattern) => out.replace(pattern, "[REDACTED]"), text);

    test("redacts Linux and macOS home folders but keeps the rest of the path", () => {
        expect(redact("/home/alice/game/src/index.js")).toBe("[REDACTED]/game/src/index.js");
        expect(redact("/Users/bob/dev/app.js")).toBe("[REDACTED]/dev/app.js");
    });

    test("redacts Windows user folders", () => {
        expect(redact("C:\\Users\\carol\\game\\main.js")).toBe("[REDACTED]\\game\\main.js");
    });

    test("sanitizeFilename keeps only the last path segment for backslash paths", () => {
        expect(secureErrorHandler.sanitizeFilename("D:\\work\\game\\main.js")).toBe("main.js");
    });
});
