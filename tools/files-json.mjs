/* files-json.mjs: writes files.json of a version that is not released yet: each file with its SHA-256.  node tools/files-json.mjs v0.1.0 */
import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
const version = process.argv[2], root = path.resolve(import.meta.dirname, '../site', version), sha256 = {}
for (const f of (await readdir(root, { recursive: true, withFileTypes: true })).filter(e => e.isFile() && e.name !== 'files.json').map(e => path.relative(root, path.join(e.parentPath, e.name))).sort()) sha256[f] = createHash('sha256').update(await readFile(path.join(root, f))).digest('hex')
const text = JSON.stringify({ version, licence: 'Apache-2.0', source: ['https://github.com/the-cyber-boardroom/SGraph-AI__Tools at a905a5cae8498d3f104234353b229c4c5c0af6e5, Narrated Review v0.1.6'], sha256 }, null, 1) + '\n'
await writeFile(path.join(root, 'files.json'), text); console.log(Object.keys(sha256).length, 'files; files.json', createHash('sha256').update(text).digest('hex'))
