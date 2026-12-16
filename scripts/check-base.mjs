import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const [dir,base]=process.argv.slice(2)
if(!dir||!base) throw new Error('用法: node scripts/check-base.mjs <构建目录> <base>')
const manifest=JSON.parse(await readFile(dir+'/manifest.webmanifest','utf8'))
assert.equal(manifest.id,base)
assert.equal(manifest.scope,base)
assert.equal(manifest.start_url,base)
assert.ok(manifest.icons.every(icon=>icon.src.startsWith(base+'icons/')))
const html=await readFile(dir+'/index.html','utf8')
assert.ok(html.includes(base+'assets/'))
const sw=await readFile(dir+'/sw.js','utf8')
assert.ok(sw.includes('index.html'))
console.log('构建路径与 PWA 清单检查通过：'+base)