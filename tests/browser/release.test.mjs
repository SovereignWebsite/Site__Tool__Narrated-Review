/* release.test.mjs: the Narrated Review in a real browser, with a screen, a voice and a film that the test makes itself.
 *   [VERSION=v0.1.1] [LIVE=https://narrated-review.tool.sovereignweb.site] node --test tests/browser/release.test.mjs */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, writeFile, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { serve } from './serve.mjs'

const VERSION = process.env.VERSION ?? 'v0.1.1', ROOT = path.resolve(import.meta.dirname, '../../site'); let browser, server, base, dir
before(async () => {
    const { chromium } = await import('playwright').catch(() => import(path.join(execFileSync('npm', ['root', '-g']).toString().trim(), 'playwright/index.mjs')))
    if (process.env.LIVE) base = `${process.env.LIVE.replace(/\/$/, '')}/${VERSION}`; else { server = await serve(ROOT); base = `http://localhost:${server.address().port}/${VERSION}` }
    dir = await mkdtemp(path.join(tmpdir(), 'nr-')); browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] })
})
after(async () => { await browser.close(); server?.close() })

/** A screen of one colour for each scene, and a voice that is a tone. window.scene(n) and window.voice(on) drive them; film() plays five scenes and records them. */
const world = () => {
    const c = document.createElement('canvas'); c.width = 640; c.height = 360; const x = c.getContext('2d'), colours = ['#cc0000', '#00aa00', '#0000cc', '#ccaa00', '#aa00aa', '#00aaaa']; let n = 0, voice, asked = { screen: 0, microphone: 0 }, tracks = []
    const paint = () => { x.fillStyle = colours[n]; x.fillRect(0, 0, 640, 360); x.fillStyle = '#fff'; x.fillRect(20 + 90 * n, 40, 60, 200) }; paint(); setInterval(paint, 40)
    const sound = () => { const a = new AudioContext(), o = a.createOscillator(), g = a.createGain(), d = a.createMediaStreamDestination(); o.frequency.value = 300; g.gain.value = 0; o.connect(g).connect(d); o.start(); voice = on => { g.gain.value = on ? 0.4 : 0 }; return d.stream }
    Object.assign(window, { asked, tracks, scene: k => { n = k; paint() }, voice: on => voice(on) })
    navigator.mediaDevices.getDisplayMedia = async () => { asked.screen++; if (window.refuse === 'screen') throw new DOMException('', 'NotAllowedError'); const s = c.captureStream(25); tracks.push(...s.getTracks()); return s }
    navigator.mediaDevices.getUserMedia = async () => { asked.microphone++; if (window.refuse === 'microphone') throw new DOMException('', 'NotAllowedError'); const s = sound(); tracks.push(...s.getTracks()); return s }
    window.makeFilm = async (talk = true) => {
        const wait = ms => new Promise(ok => setTimeout(ok, ms)), s = new MediaStream([...c.captureStream(25).getTracks(), ...sound().getTracks()]), r = new MediaRecorder(s, { mimeType: 'video/webm;codecs=vp8,opus' }), bits = []; r.ondataavailable = e => bits.push(e.data); n = 0; r.start(); await wait(600)
        for (let k = 0; k < 5; k++) { n = k; await wait(500); voice(talk); await wait(1300); voice(false); await wait(1100) }
        await new Promise(ok => { r.onstop = ok; r.stop() }); const b = new Uint8Array(await new Blob(bits).arrayBuffer()); let t = ''; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(t)
    }
}
const visit = async (o = {}, at = '/') => {
    const context = await browser.newContext({ acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'], ...o }), page = await context.newPage(), seen = { out: [], faults: [] }; await context.addInitScript(world)
    await context.addInitScript(() => { window.breaks = []; document.addEventListener('securitypolicyviolation', e => window.breaks.push(`${e.violatedDirective} ${e.blockedURI}`)) })
    page.on('request', r => { if (!/^(blob|data):/.test(r.url())) seen.out.push(r.url()) }); page.on('pageerror', e => seen.faults.push(e.message)); page.on('console', m => m.type() === 'error' && seen.faults.push(m.text()))
    await page.goto(base + at); await page.waitForSelector('#begin'); return { context, page, seen }
}
const say = async (page, ms = 900) => { await page.evaluate(() => voice(true)); await page.waitForTimeout(ms); await page.evaluate(() => voice(false)) }
/** A review with five moments: talk, pause, go to the next screen, press while the next words have begun. */
const five = async page => {
    await page.click('#begin'); await page.waitForSelector('#next'); await say(page)
    for (let k = 1; k < 5; k++) { await page.waitForTimeout(1000); await page.evaluate(k => scene(k), k); await page.waitForTimeout(150); await page.evaluate(() => voice(true)); await page.waitForTimeout(450); await page.keyboard.press('Space'); await page.waitForTimeout(500); await page.evaluate(() => voice(false)) }
    await page.waitForTimeout(300); await page.click('#finish'); await page.waitForSelector('.moment')
}
const colours = page => page.evaluate(() => Promise.all([...document.querySelectorAll('.moment .seen > img')].map(async i => { i.loading = 'eager'; await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return [...x.getImageData(5, 5, 1, 1).data].slice(0, 3).map(v => Math.round(v / 85)).join('') })))
const RIGHT = ['200', '020', '002', '220', '202'], good = async (page, seen) => { assert.deepEqual(await page.evaluate(() => breaks), []); assert.deepEqual(seen.faults, []) }
const save = async (page, id) => { const [d] = await Promise.all([page.waitForEvent('download'), page.click(id)]), to = path.join(dir, `${Date.now()}-${d.suggestedFilename()}`); await d.saveAs(to); return to }

test('five moments, live: each picture with its own words; nothing asked before the press, and all let go at the end', async () => {
    const { context, page, seen } = await visit(); assert.deepEqual(await page.evaluate(() => asked), { screen: 0, microphone: 0 }); await five(page)
    assert.equal(await page.locator('.moment').count(), 5); assert.deepEqual(await colours(page), RIGHT); assert.deepEqual(await page.evaluate(() => [asked, tracks.map(t => t.readyState)]), [{ screen: 1, microphone: 1 }, ['ended', 'ended']])
    const file = await save(page, '#save'), py = JSON.parse(execFileSync('python3', ['-I', '-c', `
import zipfile,json,sys,wave,io,array
z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None
d=json.loads(z.read('review.json')); o=[]
for m in d['moments']:
    w=wave.open(io.BytesIO(z.read(m['audio']))); a=array.array('h',w.readframes(w.getnframes())); n=w.getframerate()//50
    loud=[max(map(abs,a[i:i+n])) > 3000 for i in range(0,len(a)-n,n)]
    o.append(dict(sound=sum(loud)*20, parts=sum(1 for i,l in enumerate(loud) if l and (i==0 or not loud[i-1])), starts=loud[0], png=z.read(m['image'])[:4].hex(), ms=m['end_ms']-m['start_ms'], long=round(1000*w.getnframes()/w.getframerate())))
print(json.dumps(dict(names=z.namelist(),moments=o,md=z.read('review.md').decode())))`, file]).toString())
    assert.equal(py.names.length, 14); assert.equal(py.md.match(/^## /gm).length, 5)
    for (const [i, m] of py.moments.entries()) { assert.equal(m.png, '89504e47'); assert.equal(m.parts, 1, `moment ${i + 1} has the words of one moment: ${JSON.stringify(py.moments)}`); assert.ok(m.sound > 700 && m.sound < 1250, JSON.stringify(m)); if (i) assert.equal(m.starts, false, 'the first word is not cut'); assert.ok(Math.abs(m.ms - m.long) <= 40) }
    await good(page, seen); await context.close()
})
test('a review is there after the page is closed; and "New review" throws it away, after a question', async () => {
    const { context, page, seen } = await visit(); await five(page); await page.fill('#name', 'Home page'); await page.fill('.moment textarea >> nth=0', 'The logo is small'); await page.waitForTimeout(1200)
    await page.reload(); await page.click('#open-old'); assert.equal(await page.inputValue('#name'), 'Home page'); assert.equal(await page.inputValue('.moment textarea >> nth=0'), 'The logo is small'); assert.deepEqual(await colours(page), RIGHT)
    assert.ok(await page.evaluate(async () => { const a = document.querySelector('.moment audio'); a.preload = 'auto'; a.load(); await new Promise((ok, no) => { a.oncanplay = ok; a.onerror = no }); return a.duration > 0.5 }))
    await page.click('#new'); await page.click('#sure-no'); assert.equal(await page.locator('.moment').count(), 5); await page.click('#new'); await page.click('#sure-yes'); await page.waitForSelector('#begin'); assert.equal(await page.locator('#again').count(), 0); await page.reload(); await page.waitForSelector('#begin'); assert.equal(await page.locator('#again').count(), 0)
    await good(page, seen); await context.close()
})
test('move, remove, put back, and a moment by hand', async () => {
    const { context, page, seen } = await visit(); await five(page); const first = () => page.locator('.moment').first().getAttribute('data-id')
    await page.click('[aria-label="Move moment 1 down"]'); assert.equal(await first(), 'm02'); assert.equal(await page.evaluate(() => document.activeElement.id), 'down-m01'); await page.click('[aria-label="Move moment 2 up"]'); assert.equal(await first(), 'm01')
    await page.click('[aria-label="Remove moment 1"]'); assert.equal(await page.locator('.moment').count(), 4); await page.click('#undo'); assert.equal(await first(), 'm01'); assert.equal(await page.locator('.moment').count(), 5)
    await page.click('#add'); await page.keyboard.type('One more thing'); assert.equal(await page.inputValue('.moment >> nth=5 >> textarea >> nth=0'), 'One more thing'); await good(page, seen); await context.close()
})
test('words with markup in them stay words, on the page, in the ZIP and in the one page, which opens from the disk with no internet', async () => {
    const { context, page, seen } = await visit(), bad = '<img src=x onerror="window.hit=1"><script>window.hit=1</script>'; await five(page); await page.fill('#name', bad); await page.fill('.moment textarea >> nth=0', bad); await page.fill('.moment textarea >> nth=1', bad); await page.click('#copy'); assert.ok((await page.evaluate(() => navigator.clipboard.readText())).includes(bad))
    const file = await save(page, '#page'), other = await browser.newContext({ offline: true }), p = await other.newPage(); await p.goto(pathToFileURL(file).href)
    assert.deepEqual(await p.evaluate(async () => { const i = [...document.images]; await Promise.all(i.map(x => x.decode())); return [window.hit, i.length, document.querySelectorAll('audio').length, document.scripts.length, document.querySelector('.w').textContent, document.querySelector('h1').textContent] }), [undefined, 5, 5, 0, bad, bad.slice(0, 80)])
    assert.equal(await p.evaluate(async () => { const a = document.querySelector('audio'); a.preload = 'auto'; a.load(); return new Promise(ok => { a.oncanplay = () => ok(true); a.onerror = () => ok(false) }) }), true); assert.equal(await page.evaluate(() => window.hit), undefined)
    await other.close(); await good(page, seen); await context.close()
})
test('a film with five parts: five moments, each with its picture; another picture can be chosen; the film goes nowhere', async () => {
    const { context, page, seen } = await visit(), film = path.join(dir, 'My film.webm'); await writeFile(film, Buffer.from(await page.evaluate(() => makeFilm()), 'base64')); const before = seen.out.length
    await page.setInputFiles('#film', film); await page.waitForSelector('.moment', { timeout: 60_000 }); assert.equal(await page.inputValue('#name'), 'My film'); assert.equal(await page.locator('.moment').count(), 5); assert.deepEqual(await colours(page), RIGHT)
    await page.locator('.moment >> nth=1 >> .frame').first().click(); await page.waitForTimeout(600); assert.equal((await colours(page))[1], '200'); assert.equal(seen.out.length, before); await good(page, seen); await context.close()
})
test('what is not there is said, and nothing starts: no screen, no microphone, a file that is no film, a film without speech; and the kept review stays', async () => {
    const { context, page } = await visit()
    await page.evaluate(() => { refuse = 'screen' }); await page.click('#begin'); await page.waitForFunction(() => /No screen/.test(document.getElementById('says').textContent)); await page.evaluate(() => { refuse = 'microphone' }); await page.click('#begin'); await page.waitForFunction(() => /microphone is not allowed/.test(document.getElementById('says').textContent)); assert.ok(await page.evaluate(() => tracks.every(t => t.readyState === 'ended')))
    const f = path.join(dir, 'no.webm'); await writeFile(f, 'this is no film'); await page.setInputFiles('#film', f); await page.waitForFunction(() => /cannot read the sound/.test(document.getElementById('says').textContent)); assert.ok(await page.locator('#begin').isVisible())
    const quiet = path.join(dir, 'quiet.webm'); await writeFile(quiet, Buffer.from(await page.evaluate(() => makeFilm(false)), 'base64')); await page.evaluate(() => { refuse = '' }); await five(page); await page.waitForTimeout(900); await page.reload(); await page.waitForSelector('#again'); await page.setInputFiles('#film', quiet); await page.click('#sure-yes'); await page.waitForFunction(() => /No speech was found/.test(document.getElementById('says').textContent)); await page.click('#open-old'); assert.equal(await page.locator('.moment').count(), 5); await context.close()
})
test('the browser stops the sharing: the review is finished, and not lost', async () => {
    const { context, page, seen } = await visit(); await page.click('#begin'); await page.waitForSelector('#next'); await say(page); await page.evaluate(() => { tracks[0].stop(); tracks[0].dispatchEvent(new Event('ended')) }); await page.waitForSelector('.moment'); assert.equal(await page.locator('.moment').count(), 1); assert.ok(await page.evaluate(() => tracks.every(t => t.readyState === 'ended'))); await good(page, seen); await context.close()
})
test('the small window on top: Next, a key and Finish work in it, it has no other address, and it goes at the end', { skip: VERSION === 'v0.1.0' }, async () => {
    const { context, page, seen } = await visit(); await page.click('#begin'); await page.waitForSelector('#next'); assert.ok(await page.locator('#float').isVisible(), 'this browser has it'); await say(page); await page.click('#float'); await page.waitForFunction(() => documentPictureInPicture.window?.document.getElementById('next'))
    const inside = f => page.evaluate(f); await page.waitForTimeout(500); assert.deepEqual(await inside(() => { const w = documentPictureInPicture.window, b = w.document.getElementById('next'), r = b.getBoundingClientRect(); return [w.getComputedStyle(b).borderRadius, r.height > 60, w.document.documentElement.scrollWidth <= w.innerWidth, w.document.documentElement.scrollHeight <= w.innerHeight] }), ['20px', true, true, true])
    await page.evaluate(() => scene(1)); await inside(() => documentPictureInPicture.window.document.getElementById('next').click()); await page.waitForTimeout(900); await page.evaluate(() => scene(2)); await inside(() => { const w = documentPictureInPicture.window; w.document.getElementById('next').dispatchEvent(new w.KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })) }); await page.waitForTimeout(900)
    assert.match(await inside(() => documentPictureInPicture.window.document.body.textContent), /REC.*00:0\d.*Moment 3/); assert.equal(await page.textContent('#count'), 'Moment 3'); await inside(() => documentPictureInPicture.window.document.getElementById('finish').click()); await page.waitForSelector('.moment')
    assert.deepEqual(await colours(page), RIGHT.slice(0, 3)); assert.equal(await inside(() => documentPictureInPicture.window), null); assert.deepEqual(seen.out.filter(u => new URL(u).origin !== new URL(base).origin), []); await good(page, seen); await context.close()
})
test('no request leaves this site, and the policy of the page allows none', async () => {
    const { context, page, seen } = await visit(); await five(page); const own = new URL(base).origin; assert.deepEqual(seen.out.filter(u => new URL(u).origin !== own), [])
    const policy = await page.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content'); for (const p of ["default-src 'none'", "script-src 'self'", "connect-src 'none'", "require-trusted-types-for 'script'", "trusted-types 'none'"]) assert.ok(policy.includes(p), p)
    assert.equal(await page.evaluate(() => fetch('/').then(() => 'out', () => 'stopped')), 'stopped'); await context.close()
})
test('inside another page it does not start', async () => {
    const context = await browser.newContext(), page = await context.newPage(); await page.goto(base + '/'); await page.route('**/frame-test', r => r.fulfill({ contentType: 'text/html', body: `<iframe src="${base}/" width="800" height="500"></iframe>` })); await page.goto(new URL('/frame-test', base).href)
    const f = page.frameLocator('iframe'); await f.locator('.framed').waitFor(); assert.equal(await f.locator('#begin').count(), 0); await context.close()
})
test('320 to 1280 pixels, light and dark: nothing runs out at the side, and each button is large enough to press', async () => {
    for (const [width, height, colorScheme] of [[320, 568, 'light'], [390, 844, 'dark'], [1280, 800, 'light']]) {
        const { context, page } = await visit({ viewport: { width, height }, colorScheme }), look = async name => { const r = await page.evaluate(() => ({ side: document.documentElement.scrollWidth > innerWidth, small: [...document.querySelectorAll('button, summary')].filter(b => b.offsetParent && (b.offsetHeight < 44 || b.offsetWidth < 44)).map(b => b.textContent) })); assert.deepEqual(r, { side: false, small: [] }, `${name} ${width}`); if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, `${name}-${width}-${colorScheme}.png`), fullPage: true }) }
        await look('start'); await page.click('#begin'); await page.waitForSelector('#next'); await say(page, 600); await look('live'); await page.waitForTimeout(900); await page.evaluate(() => scene(1)); await page.click('#next'); await page.waitForTimeout(400); await page.click('#finish'); await page.waitForSelector('.moment'); await look('review'); await context.close()
    }
})
test('axe finds no fault in the three views, light and dark', { skip: !process.env.AXE && 'needs AXE=<axe.min.js>' }, async () => {
    const axe = await readFile(process.env.AXE, 'utf8')
    for (const colorScheme of ['light', 'dark']) { const { context, page } = await visit({ colorScheme }), look = async name => { await page.evaluate(axe); assert.deepEqual((await page.evaluate(() => window.axe.run())).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(' ')}`), [], `${name} ${colorScheme}`) }; await look('start'); await page.click('#begin'); await page.waitForSelector('#next'); await say(page); await look('live'); await page.click('#finish'); await page.waitForSelector('.moment'); await look('review'); await page.click('#new'); await look('question'); await context.close() }
})
test('files.json: each file of the version with its hash, and no other', async () => {
    const { createHash } = await import('node:crypto'), root = path.join(ROOT, VERSION), { sha256 } = JSON.parse(await readFile(path.join(root, 'files.json'))), all = (await readdir(root, { recursive: true, withFileTypes: true })).filter(e => e.isFile() && e.name !== 'files.json').map(e => path.relative(root, path.join(e.parentPath, e.name))).sort(); assert.deepEqual(Object.keys(sha256).sort(), all)
    for (const f of all) { const b = process.env.LIVE ? Buffer.from(await (await fetch(`${base}/${f}`)).arrayBuffer()) : await readFile(path.join(root, f)); assert.equal(createHash('sha256').update(b).digest('hex'), sha256[f], f) }
})
