#!/usr/bin/env node
/**
 * Deterministic client bundler for `dsh-swarm`.
 * Compiles `src/client/entry.js` with `esbuild`, maps `react` to host `require('react')`,
 * wraps the output in `window.__ModuleLoader__.load({ id: 'dsh-swarm', factory })`,
 * and supports `--check` to verify `client.js` & `client.js.map` stay in sync.
 */

import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '..')
const ENTRY_FILE = path.join(ROOT_DIR, 'src', 'client', 'entry.js')
const PKG_FILE = path.join(ROOT_DIR, 'package.json')
const OUT_JS = path.join(ROOT_DIR, 'client.js')
const OUT_MAP = path.join(ROOT_DIR, 'client.js.map')

async function readPackageName() {
  const raw = await fs.readFile(PKG_FILE, 'utf8')
  const pkg = JSON.parse(raw)
  if (!pkg || typeof pkg.name !== 'string' || !pkg.name.trim()) {
    throw new Error('package.json is missing a valid "name" field.')
  }
  return pkg.name.trim()
}

async function loadEsbuild() {
  const candidates = [
    path.join(ROOT_DIR, 'node_modules', 'esbuild', 'lib', 'main.js'),
    path.join(ROOT_DIR, 'node_modules', 'esbuild', 'esbuild.js'),
  ]
  const req = createRequire(import.meta.url)
  try {
    const resolved = req.resolve('esbuild', { paths: [ROOT_DIR] })
    const mod = await import(pathToFileURL(resolved).href)
    return mod.default || mod
  } catch {
    for (const c of candidates) {
      try {
        await fs.access(c)
        const mod = await import(pathToFileURL(c).href)
        return mod.default || mod
      } catch {
        // Try next candidate.
      }
    }
  }
  throw new Error('Could not resolve "esbuild". Run "npm install" in dsh-swarm first.')
}

const externalizeHostReactPlugin = {
  name: 'dsh-host-react',
  setup(build) {
    build.onResolve({ filter: /^react$/ }, () => ({
      path: 'react',
      external: true,
    }))
  },
}

function normalizeLf(text) {
  return String(text || '').replace(/\r\n/g, '\n')
}

function bundleBanner(pkgName) {
  return [
    '/**',
    ` * ${pkgName} — 智能体蜂群总览、共享留言板、关系图、Session 活动与工具卡片（Client 构建产物）。`,
    ' *',
    ' * 由 `npm run build:client` 从 `src/client/` 确定性打包生成，请勿直接手工修改本文件。',
    ' */',
    `window.__ModuleLoader__.load({ id: ${JSON.stringify(pkgName)}, factory: (require) => {`,
    '  var module = { exports: {} };',
    '  var exports = module.exports;',
  ].join('\n')
}

function bundleFooter() {
  return [
    "  if (module.exports && typeof module.exports === 'object' && !(Symbol.toStringTag in module.exports)) {",
    "    Object.defineProperty(module.exports, Symbol.toStringTag, { value: 'Module' });",
    '  }',
    '  return module.exports;',
    '} });',
  ].join('\n')
}

async function compileClient() {
  const [esbuild, pkgName] = await Promise.all([loadEsbuild(), readPackageName()])
  const result = await esbuild.build({
    entryPoints: [ENTRY_FILE],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'browser',
    target: ['es2022'],
    jsx: 'transform',
    jsxFactory: 'React.createElement',
    jsxFragment: 'React.Fragment',
    outfile: OUT_JS,
    absWorkingDir: ROOT_DIR,
    sourceRoot: '',
    sourcemap: 'external',
    minify: false,
    legalComments: 'none',
    logLevel: 'silent',
    banner: { js: bundleBanner(pkgName) },
    footer: { js: bundleFooter() },
    plugins: [externalizeHostReactPlugin],
  })

  let rawJs = null
  let rawMap = null
  for (const out of result.outputFiles || []) {
    if (out.path.endsWith('.map')) rawMap = out.text
    else if (out.path.endsWith('.js')) rawJs = out.text
  }
  if (rawJs === null || rawMap === null) {
    throw new Error('esbuild did not emit both client.js and client.js.map')
  }

  // Ensure deterministic relative paths and zero absolute machine paths in sourcemap.
  const mapObj = JSON.parse(rawMap)
  if (Array.isArray(mapObj.sources)) {
    mapObj.sources = mapObj.sources.map((src) => {
      if (typeof src !== 'string') return src
      if (src.startsWith('host-react:')) return src
      const normalized = src.replace(/\\/g, '/')
      const idx = normalized.indexOf('src/client/')
      return idx >= 0 ? normalized.slice(idx) : normalized
    })
  }
  // Normalize the embedded source text to LF so the artifact never depends on the
  // line endings of the working tree (autocrlf / editor settings). Without this a
  // CRLF checkout emits a different client.js.map than an LF checkout, and
  // `--check` then fails on an otherwise identical commit.
  if (Array.isArray(mapObj.sourcesContent)) {
    mapObj.sourcesContent = mapObj.sourcesContent.map((text) =>
      typeof text === 'string' ? text.replace(/\r\n/g, '\n') : text,
    )
  }

  return {
    js: normalizeLf(rawJs).trimEnd() + '\n',
    map: normalizeLf(JSON.stringify(mapObj, null, 2)) + '\n',
  }
}

async function readIfExists(filePath) {
  try {
    return normalizeLf(await fs.readFile(filePath, 'utf8'))
  } catch {
    return null
  }
}

async function main() {
  const isCheck = process.argv.includes('--check')
  const { js, map } = await compileClient()

  if (isCheck) {
    const [existingJs, existingMap] = await Promise.all([
      readIfExists(OUT_JS),
      readIfExists(OUT_MAP),
    ])
    const jsMatch = existingJs === js
    const mapMatch = existingMap === map
    if (!jsMatch || !mapMatch) {
      const mismatched = [
        !jsMatch ? 'client.js' : null,
        !mapMatch ? 'client.js.map' : null,
      ].filter(Boolean).join(', ')
      console.error(`[build-client] Check failed: ${mismatched} is missing or out of date. Run "npm run build:client".`)
      process.exitCode = 1
      return
    }
    console.log('[build-client] Check passed: client.js and client.js.map are up to date.')
    return
  }

  await Promise.all([
    fs.writeFile(OUT_JS, js, 'utf8'),
    fs.writeFile(OUT_MAP, map, 'utf8'),
  ])
  console.log(`[build-client] Built ${path.relative(ROOT_DIR, OUT_JS)} (${Buffer.byteLength(js, 'utf8')} bytes) and client.js.map`)
}

main().catch((err) => {
  console.error('[build-client] Error:', err instanceof Error ? err.message : err)
  process.exitCode = 1
})
