/**
 * Sound for the Christmas mode: tiny synthesised effects, the (public domain)
 * Jingle Bells chorus, and an announcer read by the browser's own voice,
 * Australian when one is installed. Everything is silent where unsupported.
 */
const JINGLE = [[659, 1], [659, 1], [659, 2], [659, 1], [659, 1], [659, 2],
    [659, 1], [784, 1], [523, 1.5], [587, 0.5], [659, 3]];
const JINGLE_BEAT = 0.17;

export class ChristmasSound {
    constructor() {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        this.context = AudioContext ? new AudioContext() : null;
        this.speech = window.speechSynthesis || null;
        this.muted = false;
        if (this.context) {
            this.output = this.context.createGain();
            this.output.gain.value = 0.12;
            this.output.connect(this.context.destination);
        }
    }

    tone(from, to, start, length, type = "triangle") {
        if (!this.context || this.muted) return;
        const at = this.context.currentTime + start;
        const oscillator = this.context.createOscillator();
        const envelope = this.context.createGain();
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(from, at);
        oscillator.frequency.exponentialRampToValueAtTime(to, at + length);
        envelope.gain.setValueAtTime(1, at);
        envelope.gain.exponentialRampToValueAtTime(0.001, at + length);
        oscillator.connect(envelope).connect(this.output);
        oscillator.start(at);
        oscillator.stop(at + length);
    }

    jingle() {
        let beat = 0;
        for (const [note, beats] of JINGLE) {
            this.tone(note, note, beat * JINGLE_BEAT, beats * JINGLE_BEAT);
            beat += beats;
        }
    }

    collect() {
        this.tone(880, 880, 0, 0.12);
        this.tone(1318, 1318, 0.09, 0.25);
    }

    thud() {
        this.tone(160, 50, 0, 0.15, "sine");
    }

    speak(line) {
        if (!this.speech || this.muted) return;
        this.speech.cancel();
        const utterance = new SpeechSynthesisUtterance(line);
        utterance.lang = "en-AU";
        const voice = this.speech.getVoices().find((v) => v.lang.replace("_", "-") === "en-AU");
        if (voice) utterance.voice = voice;
        utterance.rate = 1.05;
        this.speech.speak(utterance);
    }

    toggleMute() {
        this.muted = !this.muted;
        if (this.output) this.output.gain.value = this.muted ? 0 : 0.12;
        if (this.muted && this.speech) this.speech.cancel();
        return this.muted;
    }

    destroy() {
        if (this.speech) this.speech.cancel();
        if (this.context) this.context.close();
        this.context = null;
        this.speech = null;
    }
}
