module.exports = {
    "env": {
        "browser": true,
        "es2021": true,
        "node": true,
        "jest": true
    },
    "extends": [
        "eslint:recommended",
        "plugin:@typescript-eslint/recommended"
    ],
    "parser": "@typescript-eslint/parser",
    "parserOptions": {
        "ecmaVersion": "latest",
        "sourceType": "module"
    },
    "plugins": [
        "@typescript-eslint"
    ],
    "rules": {
        "indent": [
            "warn",
            4
        ],
        "linebreak-style": [
            "error",
            "unix"
        ],
        "quotes": [
            "warn",
            "double"
        ],
        "semi": [
            "warn",
            "always"
        ],
        // This is a JS project with TS type-checking, so some TS rules are not applicable
        "@typescript-eslint/no-var-requires": "off",
        "@typescript-eslint/no-explicit-any": "warn",
        "no-undef": "warn",
        // Unused variables are reported but do not fail CI: there are 130+ in
        // code that is not wired in yet; dead-code jobs clear them (F06).
        "@typescript-eslint/no-unused-vars": ["warn", { "argsIgnorePattern": "^_", "varsIgnorePattern": "^_" }],
        // `while (true)` read/trace loops are intentional; constant `if` still errors.
        "no-constant-condition": ["error", { "checkLoops": false }]
    },
    "ignorePatterns": ["dist/", "node_modules/", "vite.config.js", "vite.config.prod.js", "mcp_servers/",
        // Unused example with literal \n characters pasted into the source; not imported anywhere.
        "src/mapgen/enhanced-example.js"]
};
