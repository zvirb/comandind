/** In a file of its own, loaded only where there are workers: `import.meta` does not exist under Jest. */
export const createHiddenClock = () => new Worker(new URL("./hiddenClock.worker.js", import.meta.url), { type: "module" });
