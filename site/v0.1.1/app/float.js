/* float.js: a small window that stays on top of all others, with "Next" and "Finish" (Document Picture-in-Picture; Chrome and Edge have it). It belongs to this page: the same policy, no other address, and it closes with the page. */
export const canFloat = () => 'documentPictureInPicture' in window
/** Only in a press. press and finish: what the two buttons do. key: what a key does. closed: when it goes. */
export async function openFloat({ press, finish, key, closed }) {
    const w = await window.documentPictureInPicture.requestWindow({ width: 280, height: 210 }), d = w.document, el = (tag, props, ...kids) => { const x = d.createElement(tag); Object.assign(x, props); x.append(...kids); return x }
    d.documentElement.lang = 'en-GB'; d.title = 'Next'; for (const f of ['theme.css', 'review.css']) d.head.append(el('link', { rel: 'stylesheet', href: new URL(f, import.meta.url).href }))
    const time = el('b', { id: 'time', textContent: '00:00' }), count = el('span', {}), next = el('button', { type: 'button', id: 'next' }, el('b', { textContent: 'Next' }), count), end = el('button', { type: 'button', id: 'finish', className: 'btn stop', textContent: 'Finish' })
    next.addEventListener('click', () => { press(); next.classList.add('hit'); w.setTimeout(() => next.classList.remove('hit'), 180) }); end.addEventListener('click', finish); w.addEventListener('keydown', key); w.addEventListener('pagehide', closed)
    d.body.className = 'float'; d.body.append(el('div', { className: 'state' }, el('span', { className: 'rec', title: 'Recording your voice', textContent: '● REC' }), time, end), next); next.focus()
    return { time: t => { time.textContent = t }, count: n => { count.textContent = `Moment ${n}` }, focus: () => w.focus(), close: () => w.close() }
}
