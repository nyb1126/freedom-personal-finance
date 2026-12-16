import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
export default async function setup() {
  await new Promise<void>((resolve, reject) => {
    const probe = createServer()
    probe.once('error', () => reject(new Error('测试端口 4173 已被占用')))
    probe.listen(4173, '127.0.0.1', () => probe.close(() => resolve()))
  })
  const child = spawn(
    process.execPath,
    [
      'node_modules/vite/bin/vite.js',
      'preview',
      '--outDir',
      'dist-e2e',
      '--host',
      '127.0.0.1',
      '--port',
      '4173',
      '--strictPort',
    ],
    { stdio: 'ignore' },
  )
  let stopped = false
  child.on('exit', () => {
    stopped = true
  })
  try {
    for (let i = 0; i < 150; i++) {
      if (stopped) throw new Error('预览服务提前退出')
      try {
        const r = await fetch('http://127.0.0.1:4173')
        if (r.ok)
          return () => {
            child.kill()
          }
      } catch {
        /* 服务尚未启动 */
      }
      await new Promise((resolve) => setTimeout(resolve, 200))
    }
    throw new Error('预览服务启动超时')
  } catch (e) {
    child.kill()
    throw e
  }
}
