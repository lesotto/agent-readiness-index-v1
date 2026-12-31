import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { resolve, dirname, basename } from 'node:path'
import { publicUrl } from './network.mjs'
export function replayTransport(dir) {
  mkdirSync(dir, { recursive: true })
  const root = realpathSync(dir)
  let manifest = {}
  try {
    manifest = JSON.parse(readFileSync(resolve(root, 'manifest.json'), 'utf8'))
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
  const known = new Map(Object.entries(manifest).map(([url, value]) => [publicUrl(url).href, value]))
  const wanted = []
  const save = () => writeFileSync(resolve(root, 'wanted.json'), JSON.stringify(wanted, null, 2) + '\n')
  save()
  return async function transport(url, { method = 'GET' } = {}) {
    if (method !== 'GET') throw Error('Read-only replay')
    const key = publicUrl(url).href
    const row = known.get(key)
    if (!row) {
      if (!wanted.includes(key)) {
        wanted.push(key)
        save()
      }
      return { status: 0, headers: {}, body: '', finalUrl: key }
    }
    let body = ''
    if (row.file) {
      if (basename(row.file) !== row.file) throw Error('Body file must be inside replay directory')
      const path = realpathSync(resolve(root, row.file))
      if (dirname(path) !== root) throw Error('Body file must be inside replay directory')
      body = readFileSync(path, 'utf8')
    }
    return { status: Number(row.status), headers: {}, body, finalUrl: row.finalUrl || key }
  }
}
