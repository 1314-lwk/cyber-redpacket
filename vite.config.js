import { defineConfig } from 'vite'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.dirname(fileURLToPath(import.meta.url))
// MediaPipe Hands 的模型权重 / wasm / 计算图放在本项目的 mediapipe/ 里，
// 不打包进 bundle，开发期用中间件直出，构建后整目录拷进 dist/。
const MEDIA_ROOT = path.join(ROOT, 'mediapipe')

const MIME = {
  '.js': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.data': 'application/octet-stream',
  '.tflite': 'application/octet-stream',
  '.binarypb': 'application/octet-stream',
  '.json': 'application/json; charset=utf-8',
}

/** 逐文件复制（Windows 上非 ASCII 路径用 fs.cpSync 会报 EIO，这里手动递归） */
function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true })
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name)
    const dst = path.join(to, entry.name)
    if (entry.isDirectory()) copyDir(src, dst)
    else fs.copyFileSync(src, dst)
  }
}

function mediapipeAssets() {
  return {
    name: 'mediapipe-assets',

    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url || !req.url.startsWith('/mediapipe/')) return next()

        const rel = decodeURIComponent(req.url.split('?')[0].slice('/mediapipe/'.length))
        const file = path.join(MEDIA_ROOT, rel)

        if (!file.startsWith(MEDIA_ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
          res.statusCode = 404
          res.end('Not found')
          return
        }

        res.setHeader('Content-Type', MIME[path.extname(file)] || 'application/octet-stream')
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
        res.setHeader('Cache-Control', 'no-cache')
        fs.createReadStream(file).pipe(res)
      })
    },

    closeBundle() {
      if (!fs.existsSync(MEDIA_ROOT)) return
      copyDir(MEDIA_ROOT, path.join(ROOT, 'dist', 'mediapipe'))
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [mediapipeAssets()],
  server: { port: 5180, host: true },
  preview: {
    port: 4180,
    host: true,
    headers: { 'Cache-Control': 'no-store' },
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
  },
})
