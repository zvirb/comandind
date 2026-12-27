/** On its own, because Jest can't read `import.meta`. */
export const startAudioWorker = () => new Worker(new URL("./audio.worker.js", import.meta.url), { type: "module" });
