import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc(b) {
  let c = 0xffffffff
  for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const t = Buffer.from(type),
    b = Buffer.concat([t, data]),
    n = Buffer.alloc(4),
    c = Buffer.alloc(4)
  n.writeUInt32BE(data.length)
  c.writeUInt32BE(crc(b))
  return Buffer.concat([n, b, c])
}
function distance(x, y, a, b, c, d) {
  const dx = c - a,
    dy = d - b,
    t = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(x - a - t * dx, y - b - t * dy)
}
function icon(n) {
  const data = Buffer.alloc((n * 4 + 1) * n),
    lines = [
      [0.22, 0.68, 0.4, 0.32],
      [0.4, 0.32, 0.56, 0.58],
      [0.56, 0.58, 0.72, 0.3],
      [0.72, 0.3, 0.83, 0.68],
      [0.25, 0.72, 0.78, 0.72],
    ]
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * (n * 4 + 1) + 1 + x * 4,
        lit = lines.some(([a, b, c, d]) => distance(x / n, y / n, a, b, c, d) < 0.022)
      data.set(lit ? [239, 250, 242, 255] : [35, 119, 93, 255], i)
    }
  const h = Buffer.alloc(13)
  h.writeUInt32BE(n, 0)
  h.writeUInt32BE(n, 4)
  h[8] = 8
  h[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', h),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
mkdirSync('public/icons', { recursive: true })
for (const [name, n] of [
  ['icon-192', 192],
  ['icon-512', 512],
  ['maskable', 512],
  ['apple-touch', 180],
])
  writeFileSync('public/icons/' + name + '.png', icon(n))
