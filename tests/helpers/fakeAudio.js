/** A stand-in for Web Audio: it plays nothing, but remembers what was asked of it. */
export function fakeContext({ sampleRate = 48000 } = {}) {
    const param = (value = 0) => ({
        value,
        setValueAtTime(v) { this.value = v; },
        linearRampToValueAtTime(v) { this.value = v; },
        setTargetAtTime(v) { this.value = v; }
    });
    const node = (extra = {}) => ({ connect: (to) => to, disconnect: jest.fn(), ...extra });
    const context = {
        sampleRate, currentTime: 0, state: "running", sources: [], destination: node(),
        resume: jest.fn(() => Promise.resolve()), suspend: jest.fn(() => Promise.resolve()),
        createGain: () => node({ gain: param(1) }),
        createStereoPanner: () => node({ pan: param() }),
        createConvolver: () => {
            let held = null;
            return node({
                get buffer() { return held; },
                // Browsers throw here too
                set buffer(buffer) {
                    if (buffer.sampleRate !== sampleRate) throw new Error(`${buffer.sampleRate} Hz in a context of ${sampleRate} Hz`);
                    held = buffer;
                }
            });
        },
        createBiquadFilter: () => node({ type: "lowpass", frequency: param(350), Q: param(1), gain: param() }),
        createChannelSplitter: () => node(),
        createChannelMerger: () => node(),
        createWaveShaper: () => node(),
        createDynamicsCompressor: () => node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }),
        createBuffer: (channels, length, rate) => ({ length, sampleRate: rate, copyToChannel() {} }),
        createBufferSource() {
            const source = node({ playbackRate: param(1), start: jest.fn(), stop: jest.fn(), onended: null });
            context.sources.push(source);
            return source;
        }
    };
    return context;
}

/** Makes "sounds" at once, one sample each. */
export const quickMaker = () => ({
    make: jest.fn(async (jobs) => new Map(jobs.map(({ key }) => [key, [new Float32Array(1)]]))),
    destroy: jest.fn()
});

/** Let promises that are already settled run on. */
export const settle = async () => {
    for (let i = 0; i < 200; i++) await Promise.resolve();
};
