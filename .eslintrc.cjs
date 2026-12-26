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
        "no-constant-condition": ["error", { "checkLoops": false }],
        // Use `log` from src/utils/logger.js so normal sessions stay quiet (F10).
        "no-console": ["error", { "allow": ["warn", "error"] }]
    },
    "overrides": [
        {
            // Not loaded by the game yet, or command-line scripts. Take a path off
            // this list when its job wires it in, and switch it to `log`.
            "files": [
                "src/ai/**",
                "src/mapgen/**",
                "src/monitoring/**",
                "src/core/InputBatcher.js",
                "src/ecs/BackendSystemIntegrator.js",
                "src/ecs/HarvesterAISystem.js",
                "src/ecs/OptimizedSelectionSystem.js",
                "src/rendering/BrowserCompatibilityChecker.js",
                "src/rendering/SpriteBatcher.js",
                "src/rendering/TextureUnitManager.js",
                "src/ui/BuildingPlacementUI.js",
                "src/ui/ResourceEconomyUI.js",
                "src/ui/SelectionRenderer.js",
                "src/ui/UIManager.js",
                "src/ui/VisualFeedbackSystem.js",
                "src/utils/GPUMemoryMonitor.js",
                "src/utils/MemoryLeak*.js",
                "src/utils/Performance{Benchmark,Validator}.js",
                "src/utils/PathfindingPerformanceTest.js",
                "src/utils/UIEventDelegator.js",
                "src/utils/WebGLDiagnostics.js"
            ],
            "rules": { "no-console": "off" }
        },
        {
            // Ban wall-clock timers inside simulation code (E01 / M01).
            "files": ["src/ecs/*.js", "src/map/*.js"],
            "rules": {
                "no-restricted-properties": [
                    "error",
                    {
                        "object": "Date",
                        "property": "now",
                        "message": "Use deterministic world.simTimeMs / tick instead of Date.now() in sim code (E01)."
                    },
                    {
                        "object": "performance",
                        "property": "now",
                        "message": "Use deterministic world.simTimeMs / tick instead of performance.now() in sim code (E01)."
                    },
                    {
                        "object": "Math",
                        "property": "random",
                        "message": "Use SeededRNG from src/core/seededRandom.js instead of Math.random() (E02)."
                    }
                ]
            }
        },
        {
            // Ban Math.random across simulation, AI, and map generation (E02).
            "files": ["src/ecs/**/*.js", "src/ai/**/*.js", "src/mapgen/**/*.js"],
            "rules": {
                "no-restricted-properties": [
                    "error",
                    {
                        "object": "Math",
                        "property": "random",
                        "message": "Use SeededRNG from src/core/seededRandom.js instead of Math.random() (E02)."
                    }
                ]
            }
        }
    ],
    "ignorePatterns": ["dist/", "node_modules/", "vite.config.js", "vite.config.prod.js", "mcp_servers/",
        // Unused example with literal \n characters pasted into the source; not imported anywhere.
        "src/mapgen/enhanced-example.js"]
};
