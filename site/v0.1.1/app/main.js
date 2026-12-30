/* main.js: the page of the Narrated Review. Three views: start, live, review. Everything is written with elements and textContent: a word from the person is never markup.
 * Nothing goes out: the policy of the page has connect-src 'none'. The screen, the microphone and a film are used only after a press. */
import { openLive } from '../engine/live.js'
import { Review, Marker } from '../engine/review.js'
import { readFilm } from '../engine/film.js'
import { asText, asZip, asOnePage, cleanName, clock } from '../engine/document.js'
import { keep, kept, forget } from './store.js'
import './menu.js'
import { canFloat, openFloat } from './float.js'

const $ = id => document.getElementById(id), root = $('app')
const h = (tag, props = {}, ...kids) => { const el = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k === 'text') el.textContent = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v) } el.append(...kids.flat().filter(k => k != null && k !== false)); return el }
const button = (text, onclick, kind = '', props = {}) => h('button', { type: 'button', class: `btn ${kind}`, text, onclick, ...props })
let review = null, live = null, marker = null, film = null, wake = null, small = null, busy = null, urls = []
const url = b => { const u = URL.createObjectURL(b); urls.push(u); return u }
const show = (name, ...kids) => { urls.splice(0).forEach(u => URL.revokeObjectURL(u)); root.dataset.view = name; root.replaceChildren(...kids.flat().filter(Boolean)) }
const say = (text, kind = '') => { const p = $('says'); p.textContent = text; p.dataset.kind = kind }

// ── kept in this browser ──
let later = 0, unsaved = false, writing = Promise.resolve(), fault = false
function changed(now = false) { unsaved = true; clearTimeout(later); if (now) return write(); later = setTimeout(write, 700) }
function write() { clearTimeout(later); const r = review; if (!r) return writing; return writing = writing.then(async () => { try { unsaved = false; if (r === review) await keep(r); fault = false } catch { unsaved = fault = true } const k = $('kept'); if (k) { k.textContent = fault ? 'This browser could not keep the review. Save it now, before you close the page.' : 'Kept in this browser until you start a new one.'; k.dataset.kind = fault ? 'bad' : '' } }) }
addEventListener('beforeunload', e => { if (live || busy || unsaved) { e.preventDefault(); e.returnValue = '' } })
addEventListener('pagehide', () => { small?.close(); live?.close() })

// ── start ──
async function start() {
    review = null; closeFilm(); const old = await kept().catch(() => null)
    const file = h('input', { type: 'file', id: 'film', accept: 'video/*', class: 'hide', onchange: e => e.target.files[0] && openFilm(e.target.files[0]) })
    show('start', old?.moments?.length && h('section', { class: 'box again', id: 'again' }, h('h2', { text: 'You have a review here' }), h('p', { text: `${old.name || 'Without a name'}: ${old.moments.length} ${old.moments.length === 1 ? 'moment' : 'moments'}, kept in this browser on ${new Date(old.kept).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}.` }),
        h('p', { class: 'row' }, button('Open it', () => { review = Object.assign(new Review(), old); delete review.kept; edit() }, 'first', { id: 'open-old' }), button('Throw it away', async () => { if (await sure('Throw this review away?', 'It is only in this browser. It cannot be brought back.', 'Throw it away')) { await forget(); start() } }, '', { id: 'drop-old' }))),
    h('div', { class: 'two' },
        h('section', { class: 'box' }, h('h2', { text: 'Share a screen, and talk' }), h('p', { text: 'Press a key each time you move on to the next thing. Each press takes a picture, and keeps what you say with it.' }), h('p', { class: 'row' }, button('Share a screen and start', () => begin(!!old?.moments?.length), 'first', { id: 'begin' })), h('p', { class: 'small', text: 'Put this window beside the one that you talk about. No film is made: only pictures, at each press, and your voice. They stay in this browser until you throw them away.' })),
        h('section', { class: 'box drop', id: 'drop' }, h('h2', { text: 'Or open a film' }), h('p', { text: 'A film of a screen with your voice, for example from the Video Recorder. Where you paused, a new moment begins.' }), h('p', { class: 'row' }, button('Choose a film', () => file.click(), '', { id: 'choose' }), file), h('p', { class: 'small', text: 'You can also drop it here. It stays in this browser.' }))))
}
for (const ev of ['dragover', 'drop']) addEventListener(ev, e => { if (![...e.dataTransfer?.types ?? []].includes('Files')) return; e.preventDefault(); if (ev === 'drop' && root.dataset.view === 'start' && e.dataTransfer.files[0]) openFilm(e.dataTransfer.files[0]) })

const replaceOld = old => !old || sure('Start a new review?', 'It takes the place of the one that is kept in this browser.', 'Start a new one')

// ── live ──
async function begin(old) {
    if (busy) return; say('')
    if (old && !await replaceOld(old)) return
    busy = true
    try { live = await openLive({ ended: finish }) } catch (e) { say(e.message, 'bad'); return } finally { busy = null }
    review = new Review(); marker = new Marker(review, live, () => changed()); navigator.wakeLock?.request('screen').then(w => { wake = w }, () => {})
    const time = h('b', { id: 'time', text: '00:00' }), count = h('span', { id: 'count' }), level = h('meter', { id: 'level', min: '0', max: '0.2', value: '0', 'aria-label': 'How loud the microphone is' }), last = h('img', { id: 'last', alt: 'The picture of this moment' })
    const next = h('button', { type: 'button', id: 'next', onclick: press }, h('b', { text: 'Next' }), h('span', { text: 'Press any key, or here, when you move on' }))
    show('live', h('div', { class: 'state' }, h('span', { class: 'rec', role: 'status', text: '● Recording your voice' }), time, level, button('Finish', finish, 'stop', { id: 'finish' })), canFloat() && h('p', { class: 'row' }, button('Keep "Next" on top of other windows', float, 'small', { id: 'float' })), next, h('div', { class: 'now' }, last, count)); next.focus()
    const tick = setInterval(() => { if (!live) return clearInterval(tick); time.textContent = clock(live.sound.now); small?.time(time.textContent); level.value = live.sound.loud.at(-1) ?? 0 }, 200)
    shown(await marker.first())
}
function shown(m) { if (!m || root.dataset.view !== 'live') return; small?.count(review.moments.length); $('count').textContent = `Moment ${review.moments.length}`; if (m.picture) { const i = $('last'), was = i.src; i.src = URL.createObjectURL(m.picture); if (was) URL.revokeObjectURL(was) } changed() }
async function press() { if (!live) return; const n = $('next'); n?.classList.add('hit'); setTimeout(() => n?.classList.remove('hit'), 180); shown(await marker.next()) }
/** A small window that stays on top: so one can press in it, and go on in the window that one talks about. */
async function float() { if (small) return small.focus(); try { const f = await openFloat({ press, finish, key, closed: () => { small = null } }); if (!live) return f.close(); small = f; f.count(review.moments.length); say('The small window stays on top. If you share the whole screen, it is in your pictures.', 'warn') } catch { say('This browser did not open the small window. Press here instead.', 'bad') } }
addEventListener('keydown', key)
function key(e) {
    if (!live || e.repeat || e.ctrlKey || e.metaKey || e.altKey || ['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(e.key) || /^F\d/.test(e.key)) return
    if (e.target.closest?.('button, a, summary') && e.target.id !== 'next') return
    e.preventDefault(); press()
}
async function finish() { if (!live) return; const l = live; live = null; small?.close(); say(''); await marker.finish(); l.close(); wake?.release().catch(() => {}); wake = null; await edit() }

// ── a film ──
async function openFilm(file) {
    if (busy || live) return; const old = await kept().catch(() => null); if (!await replaceOld(!!old?.moments?.length)) return
    const stop = busy = new AbortController(), bar = h('progress', { id: 'bar', 'aria-label': 'How far it is' }), words = h('p', { text: 'Reading the sound of the film.' }); say('')
    show('film', h('section', { class: 'box' }, h('h2', { text: 'Looking for the moments' }), words, bar, h('p', { class: 'row' }, button('Stop', () => stop.abort(), '', { id: 'stop-film' })))); const r = new Review(file.name.replace(/\.[^.]*$/, '').slice(0, 80))
    try { const got = await readFilm(file, r, { signal: stop.signal, step: (n, all) => { bar.max = all; bar.value = n; words.textContent = `Part ${n} of ${all}: finding its picture.` } }); busy = null; review = r; film = got.film; await edit(); if (got.unsure) say('This film has few pauses, so most cuts are by the clock and not where you stopped. Look at the moments before you send them.', 'warn') }
    catch (e) { busy = null; closeFilm(); await start(); if (e.name !== 'AbortError') say(e.message, 'bad') }
}
function closeFilm() { film?.close(); film = null }

// ── the review ──
async function edit() {
    const name = h('input', { id: 'name', type: 'text', maxlength: '80', autocomplete: 'off', placeholder: 'For example: the new home page', oninput: e => { review.name = e.target.value; changed() } }); name.value = review.name
    show('review', h('section', { class: 'head' }, h('div', {}, h('label', { for: 'name', text: 'Name of the review' }), name), h('div', { class: 'row out' }, button('Save the review (ZIP)', e => out(e.target, saveZip), 'first', { id: 'save' }), button('Save as one page', e => out(e.target, savePage), '', { id: 'page' }), button('Copy the words', copyWords, '', { id: 'copy' }), button('New review', again, '', { id: 'new' })),
        h('p', { class: 'small', id: 'kept', text: 'Kept in this browser until you start a new one.' })), h('ol', { id: 'moments' }), h('p', { class: 'row' }, button('Add a moment', () => addOne(), '', { id: 'add' })))
    draw(); await changed(true)
}
function draw(focus) {
    urls.splice(0).forEach(u => URL.revokeObjectURL(u)); const list = $('moments'); list.replaceChildren(...review.moments.map((m, i) => card(m, i))); if (!review.moments.length) list.append(h('li', { class: 'none', text: 'There are no moments. Add one, or start a new review.' })); focus && $(focus)?.focus()
}
function card(m, i) {
    const n = i + 1, area = (k, label, hint, rows) => { const a = h('textarea', { id: `${k}-${m.id}`, rows, placeholder: hint, oninput: e => { m[k] = e.target.value; changed() } }); a.value = m[k]; return h('div', {}, h('label', { for: `${k}-${m.id}`, text: label }), a) }
    const move = by => () => { if (review.move(m.id, by)) { changed(); draw(`${by < 0 ? 'up' : 'down'}-${m.id}`); say(`Moment ${n} is moment ${n + by} now.`) } }
    return h('li', { class: 'moment', 'data-id': m.id }, h('div', { class: 'seen' }, h('p', { class: 'which' }, h('b', { text: String(n) }), ' ', m.at == null ? 'Added by hand' : clock(m.at)),
        m.picture ? h('img', { src: url(m.picture), alt: `The screen at moment ${n}`, loading: 'lazy' }) : h('p', { class: 'none', text: 'No picture' }), m.frames && film && frames(m), m.sound && h('audio', { controls: true, preload: 'none', src: url(m.sound), 'aria-label': `What was said at moment ${n}` })),
    h('div', { class: 'said' }, area('words', 'Words', m.sound ? 'What you said, if you want to write it down' : 'What there is to say', '4'), area('notes', 'Note', 'Something to add', '2'),
        h('p', { class: 'row' }, button('Up', move(-1), 'small', { id: `up-${m.id}`, 'aria-label': `Move moment ${n} up`, disabled: i === 0 }), button('Down', move(1), 'small', { id: `down-${m.id}`, 'aria-label': `Move moment ${n} down`, disabled: i === review.moments.length - 1 }), button(m.picture ? 'Another picture' : 'Add a picture', () => pickPicture(m), 'small'), button('Remove', () => takeOut(m, n), 'small', { 'aria-label': `Remove moment ${n}` }))))
}
/** The other pictures of the film near these words, to choose from. */
const frames = m => h('div', { class: 'frames', role: 'group', 'aria-label': 'Other pictures from the film' }, m.frames.map(f => h('button', { type: 'button', class: 'frame', 'aria-pressed': String(f.at === m.at), 'aria-label': `The picture at ${(f.at / 1000).toFixed(1)} seconds`, onclick: async () => { m.picture = await film.picture(f.at); m.at = f.at; changed(); draw() } }, h('img', { src: url(f.small), alt: '' }))))
function pickPicture(m) { const i = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', onchange: async () => { const f = i.files[0]; if (!f) return; try { const b = await createImageBitmap(f), c = h('canvas', { width: b.width, height: b.height }); c.getContext('2d').drawImage(b, 0, 0); b.close(); m.picture = await new Promise(ok => c.toBlob(ok, 'image/png')); m.frames = null; changed(); draw() } catch { say('This browser cannot open that picture.', 'bad') } } }); i.click() }
function takeOut(m, n) { const back = review.remove(m.id); changed(); draw(); say(`Moment ${n} is out. `); $('says').append(button('Put it back', () => { back(); changed(); draw(); say(`Moment ${n} is back.`) }, 'small', { id: 'undo' })) }
function addOne() { const m = review.add({ from: 'hand' }); changed(); draw(`words-${m.id}`) }
async function again() { if (await sure('Start a new review?', 'This one is thrown away in this browser. Save it first if you want to keep it.', 'Start a new one')) { clearTimeout(later); review = null; await writing; unsaved = false; await forget().catch(() => {}); say(''); start() } }

// ── what comes out ──
async function out(b, f) { if (busy) return; busy = true; b.disabled = true; say('Making it.'); try { await f() } catch (e) { say(`It did not work: ${e.message}`, 'bad') } finally { busy = null; b.disabled = false } }
function saveFile(blob, name) { const a = h('a', { download: name }); a.href = URL.createObjectURL(blob); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30_000) }
async function saveZip() { const b = await asZip(review); saveFile(b, `${cleanName(review.name)}.zip`); say('Saved: the pictures, the sound, a page to read, and a file for an AI assistant.', 'good') }
async function savePage() { const b = await asOnePage(review); saveFile(b, `${cleanName(review.name)}.html`); say('Saved: one page with all of it inside. It opens in any browser.', 'good') }
async function copyWords() { try { await navigator.clipboard.writeText(asText(review)); say('Copied, without the pictures and the sound.', 'good') } catch { say('The browser did not allow copying. Save the review instead.', 'bad') } }

/** A question before something is lost. The way back comes first and has the focus. */
function sure(title, text, yes) {
    return new Promise(done => { const end = v => { d.close(); d.remove(); done(v) }, stay = button('Not now', () => end(false), 'first', { id: 'sure-no' }), d = h('dialog', { id: 'sure', 'aria-labelledby': 'sure-title' }, h('h2', { id: 'sure-title', text: title }), h('p', { text }), h('p', { class: 'row' }, stay, button(yes, () => end(true), '', { id: 'sure-yes' }))); d.addEventListener('cancel', e => { e.preventDefault(); end(false) }); document.body.append(d); d.showModal(); stay.focus() })
}

if (window.top !== window.self) document.body.replaceChildren(h('p', { class: 'framed' }, 'The Narrated Review does not work inside another page. ', h('a', { href: location.origin + location.pathname, target: '_blank', rel: 'noopener noreferrer', text: 'Open it on its own' })))
else start()
