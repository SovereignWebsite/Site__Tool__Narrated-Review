/* store.js: the review that is open, kept in this browser until it is thrown away, so that a closed tab loses nothing. One at a time. The pictures and the sound stay as they are, in IndexedDB. */
const NAME = 'narrated-review', KEY = 'open'
let base = null
const db = () => base ??= new Promise((ok, bad) => { const r = indexedDB.open(NAME, 1); r.onupgradeneeded = () => r.result.createObjectStore('reviews'); r.onsuccess = () => ok(r.result); r.onerror = () => { base = null; bad(r.error) } })
const run = async (mode, f) => { const d = await db(); return new Promise((ok, bad) => { const t = d.transaction('reviews', mode), r = f(t.objectStore('reviews')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => bad(t.error) }) }
export const keep = r => run('readwrite', s => s.put({ id: r.id, name: r.name, made: r.made, ms: r.ms, from: r.from, count: r.count, moments: r.moments, kept: Date.now() }, KEY))
export const kept = () => run('readonly', s => s.get(KEY))
export const forget = () => run('readwrite', s => s.delete(KEY))
