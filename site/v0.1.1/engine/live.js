/* live.js: a screen that is shared, and the microphone. The screen is a source of single pictures and is never recorded. From nr-capture.js and live-capture.js of SGraph-AI__Tools (Apache 2.0). */
import { Sound } from './sound.js'
const WORKLET = new URL('../app/pcm-worklet.js', import.meta.url).href
/** A shared screen arrives a little late: who changes the screen and presses at once means the new one. */
const SETTLE = 120
const no = (code, text) => Object.assign(new Error(text), { code })

/** To be called in a press: the browser shows its list of screens only then. ended() is called when the person stops sharing in the browser itself. */
export async function openLive({ ended = () => {} } = {}) {
    if (!navigator.mediaDevices?.getDisplayMedia) throw no('no-screen', 'This browser cannot share a screen. On a phone, open a film instead.')
    let screen, mic, ctx; const video = document.createElement('video'), close = () => { for (const s of [screen, mic]) s?.getTracks().forEach(t => t.stop()); video.srcObject = null; video.remove(); ctx?.close().catch(() => {}); ctx = null }
    try { screen = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }) } catch { throw no('no-screen', 'No screen was shared, so nothing has started.') }
    try {
        try { mic = await navigator.mediaDevices.getUserMedia({ audio: true }) } catch { throw no('no-microphone', 'The microphone is not allowed, so nothing has started. Allow it for this page, and start again.') }
        Object.assign(video, { muted: true, autoplay: true, playsInline: true, srcObject: screen }); video.className = 'nr-source'; video.ariaHidden = 'true'; document.body.append(video); await video.play().catch(() => {})
        if (!video.videoWidth) await new Promise((ok, bad) => { video.onresize = video.onloadeddata = () => video.videoWidth && ok(); setTimeout(() => bad(no('no-screen', 'No picture came from the screen.')), 8000) })
        ctx = new AudioContext({ sampleRate: 16000 }); await ctx.resume(); await ctx.audioWorklet.addModule(WORKLET)
        const sound = new Sound(ctx.sampleRate), from = ctx.createMediaStreamSource(mic), node = new AudioWorkletNode(ctx, 'pcm'); node.port.onmessage = e => sound.push(e.data); from.connect(node); node.connect(ctx.destination)
        screen.getVideoTracks()[0].addEventListener('ended', () => ended()); mic.getAudioTracks()[0].addEventListener('ended', () => ended())
        if (screen.getVideoTracks()[0].readyState === 'ended') throw no('no-screen', 'The sharing stopped before the review began.')
        return { sound, close, picture: async () => { await new Promise(ok => setTimeout(ok, SETTLE)); return pictureOf(video) } }
    } catch (e) { close(); throw e }
}

/** The picture that a <video> shows now, in full size. */
export function pictureOf(video) {
    if (!video.videoWidth) return Promise.resolve(null)
    const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight; c.getContext('2d').drawImage(video, 0, 0); return new Promise(ok => c.toBlob(ok, 'image/png'))
}
