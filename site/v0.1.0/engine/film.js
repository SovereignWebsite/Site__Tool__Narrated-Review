/* film.js: a film that is there already becomes a review. Its pauses do the pressing. From nr-video.js and nr-frames.js of SGraph-AI__Tools (Apache 2.0).
 * In a film of a screen the picture leads the words: one switches, waits a little, and begins to talk. So for each part that is spoken, this looks from 2.5 seconds before the words to 1.2 after, finds
 * the last change of the picture, and takes the first one that stands still. Two parts with the same picture are one moment. It is a first guess: the other pictures are kept small, to choose from. */
import { createVad } from './live-vad.js'
import { soundOf, FRAME_MS } from './sound.js'
import { pictureOf } from './live.js'
const PAUSE = 900, BEFORE = 250, LONGEST = 30_000, LEAD = 2500, LAG = 1200, STEP = 400, CHANGED = 0.02, SAME = 0.01, W = 32, H = 18, SMALL = 240
const no = (code, text) => Object.assign(new Error(text), { code })

/** A hidden <video> that can be put at any time. */
export class Film {
    static async open(file) {
        const f = new Film(), v = f.video = document.createElement('video'); f.url = URL.createObjectURL(file); Object.assign(v, { muted: true, playsInline: true, preload: 'auto', src: f.url }); v.className = 'nr-source'; v.ariaHidden = 'true'; document.body.append(v)
        try { await new Promise((ok, bad) => { const t = setTimeout(bad, 15_000); v.onloadedmetadata = () => { clearTimeout(t); ok() }; v.onerror = () => { clearTimeout(t); bad() } }) } catch { f.close(); throw no('no-film', 'This browser cannot open this film.') }
        if (!v.videoWidth) { f.close(); throw no('no-film', 'This file has no picture that this browser can show.') }
        f.ms = Number.isFinite(v.duration) ? v.duration * 1000 : await f.length(); return f
    }
    /** A film from a recorder in a browser often does not say how long it is: going far past its end finds out. */
    length() { const v = this.video; return new Promise(ok => { const t = setTimeout(done, 5000); function done() { clearTimeout(t); v.ondurationchange = null; const ms = Number.isFinite(v.duration) ? v.duration * 1000 : 0; v.currentTime = 0; ok(ms) } v.ondurationchange = () => Number.isFinite(v.duration) && done(); v.currentTime = 1e101 }) }
    go(ms) { const v = this.video, s = Math.max(0, Math.min(this.ms / 1000 - 0.05, ms / 1000)); if (Math.abs(v.currentTime - s) < 0.005 && v.readyState >= 2) return Promise.resolve(); return new Promise(ok => { const done = () => { clearTimeout(t); v.onseeked = null; ok() }, t = setTimeout(done, 4000); v.onseeked = done; v.currentTime = s }) }
    async picture(ms) { await this.go(ms); return pictureOf(this.video) }
    /** The picture at ms as a few grey dots, to compare, and small, to show. */
    async look(ms) {
        await this.go(ms); const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(this.video, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data, grey = new Uint8Array(W * H)
        for (let i = 0; i < grey.length; i++) grey[i] = d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114
        const s = document.createElement('canvas'); s.width = SMALL; s.height = Math.max(1, Math.round(SMALL * this.video.videoHeight / this.video.videoWidth)); s.getContext('2d').drawImage(this.video, 0, 0, s.width, s.height)
        return { at: Math.round(ms), grey, small: await new Promise(ok => s.toBlob(ok, 'image/jpeg', 0.7)) }
    }
    close() { URL.revokeObjectURL(this.url); this.video.removeAttribute('src'); this.video.remove() }
}
/** How far two pictures are apart: 0 is the same, 1 is black and white. */
export const apart = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) n += Math.abs(a[i] - b[i]); return n / (a.length * 255) }

/** The parts that are spoken: [{ start, end }], and how many were cut only because they were too long. */
export function spoken(sound) {
    const { silence, speech } = sound.levels(), parts = [], none = new Float32Array(0); let cut = 0
    const vad = createVad({ frameMs: FRAME_MS, silenceThreshold: silence, speechThreshold: speech, endpointMs: PAUSE, preRollMs: BEFORE, minSpeechMs: 400, maxUtteranceMs: LONGEST, onUtterance: (_, m) => { if (m.capped) cut++; parts.push({ start: m.startMs, end: m.startMs + m.durationMs }) } })
    for (const l of sound.loud) vad.pushFrame(l, none); vad.flush(); return { parts, cut }
}
/** Which of the looks belongs to the words: the last change, and then the first that stands still. */
export function choose(looks, start) {
    let i = -1; for (let k = 1; k < looks.length; k++) if (apart(looks[k - 1].grey, looks[k].grey) > CHANGED) i = k
    if (i < 0) i = looks.reduce((best, l, k) => Math.abs(l.at - start) < Math.abs(looks[best].at - start) ? k : best, 0)
    while (i + 1 < looks.length && apart(looks[i].grey, looks[i + 1].grey) > CHANGED) i++
    return i
}
/** Fills the review from a film. step(done, all) tells how far it is. Gives { film, unsure }: unsure when it found no pauses, so that the cuts are by the clock. */
export async function readFilm(file, review, { step = () => {}, signal } = {}) {
    const sound = await soundOf(file), film = await Film.open(file)
    try {
        film.ms ||= sound.now; review.ms = Math.max(sound.now, film.ms); review.from = 'film'
        const { parts, cut } = spoken(sound); if (!parts.length) throw no('no-speech', 'No speech was found in this film, so there is nothing to cut it by.')
        const groups = []
        for (const [n, p] of parts.entries()) {
            signal?.throwIfAborted(); const looks = [], to = Math.min(film.ms, p.start + LAG); for (let at = Math.max(0, p.start - LEAD); at <= to; at += STEP) looks.push(await film.look(at)); if (!looks.length) looks.push(await film.look(p.start))
            const i = choose(looks, p.start), l = groups.at(-1); if (l && apart(l.grey, looks[i].grey) <= SAME) l.end = p.end; else groups.push({ ...p, at: looks[i].at, grey: looks[i].grey, frames: looks.map(x => ({ at: x.at, small: x.small })) })
            step(n + 1, parts.length)
        }
        for (const g of groups) review.add({ at: g.at, start: g.start, end: g.end, picture: await film.picture(g.at), sound: sound.wav(g.start, g.end), from: 'film', frames: g.frames })
        return { film, unsure: cut > parts.length / 2 }
    } catch (e) { film.close(); throw e }
}
