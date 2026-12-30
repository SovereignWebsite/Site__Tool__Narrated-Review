/* review.js: a review is a list of moments, in order. A moment is a picture, the sound and the words about it, and notes. From nr-state.js, nr-marker.js and nr-edit.js of SGraph-AI__Tools (Apache 2.0). */
const SHORTEST = 500, TWICE = 300

export class Review {
    constructor(name = '') { this.id = crypto.randomUUID(); this.name = name; this.made = Date.now(); this.ms = 0; this.from = 'live'; this.moments = []; this.count = 0 }
    add(m, at = this.moments.length) { const x = { id: 'm' + String(++this.count).padStart(2, '0'), at: null, start: null, end: null, picture: null, sound: null, words: '', notes: '', from: 'live', frames: null, ...m }; this.moments.splice(at, 0, x); return x }
    get(id) { return this.moments.find(m => m.id === id) }
    move(id, by) { const i = this.moments.findIndex(m => m.id === id), to = Math.max(0, Math.min(this.moments.length - 1, i + by)); if (i < 0 || to === i) return false; const [m] = this.moments.splice(i, 1); this.moments.splice(to, 0, m); return true }
    /** Gives what puts the moment back. */
    remove(id) { const i = this.moments.findIndex(m => m.id === id); if (i < 0) return () => {}; const [m] = this.moments.splice(i, 1); return () => { this.moments.splice(Math.min(i, this.moments.length), 0, m) } }
}

/** The three jobs of one press: it takes the picture, it cuts the sound, and it ties the two together. closed(moment): its sound is whole. */
export class Marker {
    constructor(review, live, closed = () => {}) { Object.assign(this, { review, live, closed, open: null, last: -Infinity }) }
    /** The first moment has the screen as it is when the review starts. Without it each picture would be one behind the words. */
    async first() { const m = this.open = this.review.add({ at: 0, start: 0 }); return this.take(m, this.live.picture()) }
    /** The picture of a moment is ready a little later: finish() waits for it. */
    async take(m, shot) { this.shot = shot; m.picture = await shot; return m }
    /** "Next": the moment that was talked about ends at the pause before the press, and the new one begins there, with the picture of now. */
    async next() {
        const t = this.live.sound.now; if (t - this.last < TWICE || !this.open) return null
        this.last = t; const shot = this.live.picture(), cut = Math.min(Math.max(this.live.sound.snap(t), this.open.start + SHORTEST), Math.max(t, this.open.start + SHORTEST)); this.end(cut)
        return this.take(this.open = this.review.add({ at: t, start: cut }), shot)
    }
    end(at) { const m = this.open; if (!m) return; m.end = Math.max(at, m.start + 100); m.sound = this.live.sound.wav(m.start, m.end); this.open = null; this.closed(m) }
    async finish() { this.review.ms = this.live.sound.now; this.end(this.review.ms); await this.shot }
}
