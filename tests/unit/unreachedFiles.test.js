/** F25: code that the game never loads is found, and a new one fails the check. */
import fs from "fs";
import os from "os";
import path from "path";
import { compareWithList, findUnreached } from "../../scripts/audit/unreachedFiles.js";

describe("code the game never loads", () => {
    let root;
    const write = (name, text) => {
        const file = path.join(root, name);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, text);
    };

    beforeEach(() => {
        root = fs.mkdtempSync(path.join(os.tmpdir(), "unreached-"));
        write("index.html", "<script type=\"module\">await import('/src/index.js')</script>");
        write("src/index.js", [
            "import { a } from \"./a.js\";",
            "const site = \"https://example.com\"; import(\"./lazy.js\");",
            "new Worker(new URL(\"./w.worker.js?x\", import.meta.url));",
            "// import \"./onlyInAComment.js\";"
        ].join("\n"));
        write("src/a.js", "export * from './folder';");
        write("src/folder/index.js", "");
        write("src/lazy.js", "");
        write("src/w.worker.js", "");
    });
    afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

    test("follows imports, lazy imports, folders and workers, and ignores tests and comments", () => {
        write("src/onlyInAComment.js", "");
        write("src/rules.js", "");
        write("src/__tests__/rules.test.js", "import \"../rules.js\";");
        expect(findUnreached(root)).toEqual(["src/onlyInAComment.js", "src/rules.js"]);
    });

    test("a new file fails until it is connected or listed with a reason", () => {
        expect(compareWithList(["src/new.js"], {})).toHaveLength(1);
        expect(compareWithList(["src/new.js"], { "src/new.js": "GM47" })).toEqual([]);
        expect(compareWithList(["src/new.js"], { "src/new.js": "later" })).toHaveLength(1);
    });

    test("a listed file that the game loads now has to leave the list", () => {
        expect(compareWithList([], { "src/a.js": "old" })[0]).toMatch(/loaded by the game now/);
    });
});
