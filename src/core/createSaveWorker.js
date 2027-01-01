/** In a file of its own, loaded only where there are workers: `import.meta` does not exist under Jest. */
export const createSaveWorker = () => new Worker(new URL("./save.worker.js", import.meta.url), { type: "module" });
