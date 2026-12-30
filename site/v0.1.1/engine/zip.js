/* zip.js: a ZIP file with files as they are, not made smaller: pictures and sound hardly get smaller, and so no library is needed. Up to 4 GB. */
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0 })
export const crc32 = bytes => { let c = 0xffffffff; for (const b of bytes) c = TABLE[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
/** files: [{ name, data }], data a text or a Blob. */
export async function zip(files, when = new Date()) {
    const out = [], list = []; let at = 0; const day = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate(), time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1)
    for (const { name, data } of files) {
        const body = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(await data.arrayBuffer()), n = new TextEncoder().encode(name), crc = crc32(body)
        const head = (sign, extra) => { const v = new DataView(new ArrayBuffer(extra ? 46 : 30)); let p = 0; const s = x => { v.setUint16(p, x, true); p += 2 }, l = x => { v.setUint32(p, x, true); p += 4 }; l(sign); if (extra) s(20); s(20); s(0x0800); s(0); s(time); s(day); l(crc); l(body.length); l(body.length); s(n.length); s(0); if (extra) { s(0); s(0); s(0); l(0); l(at) } return v }
        list.push(head(0x02014b50, true), n); out.push(head(0x04034b50), n, body); at += 30 + n.length + body.length
        if (at > 0xffffffff) throw new Error('This review is larger than 4 GB, and one ZIP cannot hold it.')
    }
    const size = list.reduce((a, x) => a + x.byteLength, 0), end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true)
    return new Blob([...out, ...list, end], { type: 'application/zip' })
}
