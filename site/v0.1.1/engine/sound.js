/* sound.js: the sound of one review as a line of short frames, with how loud each one is. From nr-capture.js and nr-video.js of the Narrated Review of SGraph-AI__Tools (Apache 2.0).
 * The time of a review is the time of its sound: frames counted, so a slow page does not move a cut. Nothing here records a film. */
export const FRAME_MS = 20
const PRE_ROLL = 150, GAP = 700, BACK = 30_000, LEAD = 2000

export class Sound {
    constructor(rate) { this.rate = rate; this.frames = []; this.loud = []; this.rest = new Float32Array(0) }
    get size() { return Math.max(1, Math.round(FRAME_MS * this.rate / 1000)) }
    /** ms of sound so far. */
    get now() { return this.frames.length * FRAME_MS }
    /** Takes samples of any length, and cuts them into frames of 20 ms. */
    push(samples) {
        const all = new Float32Array(this.rest.length + samples.length); all.set(this.rest); all.set(samples, this.rest.length); let off = 0; const n = this.size
        for (; all.length - off >= n; off += n) {
            const out = new Int16Array(n); let sum = 0
            for (let i = 0; i < n; i++) { const s = Math.max(-1, Math.min(1, all[off + i])); out[i] = s < 0 ? s * 0x8000 : s * 0x7fff; sum += s * s }
            this.frames.push(out); this.loud.push(Math.sqrt(sum / n))
        }
        this.rest = all.slice(off)
    }
    /** What is silence, and what is speech, in this recording: a room and a microphone have a level of their own, so a fixed number does not do. */
    levels() {
        if (this.loud.length < 50) return { silence: 0.01, speech: 0.02, own: false }
        const s = this.loud.slice().sort((a, b) => a - b), at = q => s[Math.floor(q * (s.length - 1))], floor = at(0.2), range = at(0.9) - floor
        return range > 0.005 ? { silence: floor + 0.15 * range, speech: floor + 0.4 * range, own: true } : { silence: 0.01, speech: 0.02, own: false }
    }
    /** People begin to talk before they press. So a press at t goes back to the last long pause before it; without one, two seconds. */
    snap(t) {
        const { silence } = this.levels(), from = Math.max(0, Math.floor((t - BACK) / FRAME_MS)), to = Math.min(this.loud.length, Math.floor(t / FRAME_MS)), need = Math.round(GAP / FRAME_MS); let run = 0, best = -1
        for (let i = from; i < to; i++) if (this.loud[i] <= silence) { if (++run >= need) best = i } else run = 0
        return best >= 0 ? Math.max(0, best * FRAME_MS - PRE_ROLL) : Math.max(0, t - LEAD)
    }
    /** The sound from start to end (ms) as a WAV file: 16 bits, one channel. */
    wav(start, end) {
        const part = this.frames.slice(Math.max(0, Math.floor(start / FRAME_MS)), Math.ceil(end / FRAME_MS)), n = part.length * this.size, head = new DataView(new ArrayBuffer(44)), word = (at, s) => { for (let i = 0; i < 4; i++) head.setUint8(at + i, s.charCodeAt(i)) }
        word(0, 'RIFF'); head.setUint32(4, 36 + n * 2, true); word(8, 'WAVE'); word(12, 'fmt '); head.setUint32(16, 16, true); head.setUint16(20, 1, true); head.setUint16(22, 1, true); head.setUint32(24, this.rate, true)
        head.setUint32(28, this.rate * 2, true); head.setUint16(32, 2, true); head.setUint16(34, 16, true); word(36, 'data'); head.setUint32(40, n * 2, true)
        return new Blob([head, ...part], { type: 'audio/wav' })
    }
}

/** The sound of a file, a film or a recording, as this browser reads it. */
export async function soundOf(file) {
    const c = new AudioContext(); let a
    try { a = await c.decodeAudioData(await file.arrayBuffer()) } catch { throw Object.assign(new Error('This browser cannot read the sound of this file.'), { code: 'no-sound' }) } finally { c.close().catch(() => {}) }
    const one = new Float32Array(a.length); for (let ch = 0; ch < a.numberOfChannels; ch++) { const d = a.getChannelData(ch); for (let i = 0; i < d.length; i++) one[i] += d[i] / a.numberOfChannels }
    const s = new Sound(a.sampleRate); s.push(one); return s
}
