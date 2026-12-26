import { readSaved, save } from "./storage.ts";

const STORAGE_KEY = "sound";
const NOISE_SECONDS = 0.2;

/** Whether cubes click as they turn. Off at first, because nobody expects a page to make noise. */
export const sound = $state({ isOn: readSaved(STORAGE_KEY) === "on" });

let context: AudioContext | undefined;
let noise: AudioBuffer | undefined;

function createNoise({ sampleRate }: AudioContext): AudioBuffer {
    const buffer = new AudioBuffer({ length: sampleRate * NOISE_SECONDS, sampleRate });

    buffer.getChannelData(0).forEach((_, i, samples) => {
        samples[i] = Math.random() * 2 - 1;
    });

    return buffer;
}

/** Plays a short burst of noise around one pitch, like plastic touching plastic. */
function knock(audio: AudioContext, start: number, pitch: number, volume: number, seconds: number): void {
    noise ??= createNoise(audio);

    const source = new AudioBufferSourceNode(audio, { buffer: noise });
    const filter = new BiquadFilterNode(audio, { type: "bandpass", frequency: pitch, Q: 1.2 });
    const gain = new GainNode(audio, { gain: volume });

    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    source.connect(filter).connect(gain).connect(audio.destination);
    source.start(start, 0, seconds);
}

/** Gets the sound ready. Browsers allow it only while a click or a key press is handled. */
export async function wakeSound(): Promise<void> {
    if (!sound.isOn) {
        return;
    }

    context ??= new AudioContext();
    await context.resume();
}

/** Plays one turn of a layer, each a little different, as on a real cube. */
export function playTurn(): void {
    if (!sound.isOn || context?.state !== "running") {
        return;
    }

    const now = context.currentTime;
    const pitch = 1400 + Math.random() * 500;

    knock(context, now, pitch, 0.7, 0.06);
    knock(context, now + 0.03, pitch / 2, 0.25, 0.12);
}

export async function toggleSound(): Promise<void> {
    sound.isOn = !sound.isOn;
    save(STORAGE_KEY, sound.isOn ? "on" : "off");
    await wakeSound();
    playTurn();
}
