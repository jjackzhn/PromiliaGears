#!/usr/bin/env node
/**
 * Public-document checks that are not expressible as Markdownlint rules:
 * relative links and heading anchors exist, each page has one H1 and a sane
 * heading hierarchy, and public docs do not expose internal mining details.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const rootDocs = ['README.md', 'AGENTS.md', 'CHANGELOG.md']
const walk = (dir) =>
  readdirSync(dir)
    .flatMap((entry) => {
      const full = path.join(dir, entry)
      return statSync(full).isDirectory()
        ? walk(full)
        : full.endsWith('.md')
          ? [full]
          : []
    })

const files = [
  ...rootDocs.map((file) => path.join(root, file)).filter(existsSync),
  ...walk(path.join(root, 'docs')),
]
const errors = []
const rel = (file) => path.relative(root, file).replaceAll('\\', '/')

function stripInline(text) {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/[*_~]/g, '')
    .trim()
}

function headingSlug(text) {
  return stripInline(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
}

function collectAnchors(file, text) {
  const anchors = new Set()
  const used = new Map()
  const lines = text.split(/\r?\n/)
  let inFence = false
  let fence = ''
  let h1 = 0
  let previousLevel = 0
  let seenHeading = false
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const trimmed = line.trim()
    if (/^(```|~~~)/.test(trimmed)) {
      if (!inFence) {
        inFence = true
        fence = trimmed.slice(0, 3)
      } else if (trimmed.startsWith(fence)) {
        inFence = false
      }
      continue
    }
    if (inFence) continue
    const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line)
    if (!match) continue
    const level = match[1].length
    seenHeading = true
    if (level === 1) h1 += 1
    if (previousLevel && level > previousLevel + 1) {
      errors.push(`${rel(file)}:${i + 1}: heading level jumps from H${previousLevel} to H${level}`)
    }
    previousLevel = level
    if (level > 3) {
      errors.push(`${rel(file)}:${i + 1}: heading level H${level} is deeper than the documented H1–H3 range`)
    }
    const base = headingSlug(match[2])
    const count = used.get(base) ?? 0
    used.set(base, count + 1)
    anchors.add(count === 0 ? base : `${base}-${count}`)
  }
  if (h1 !== 1) errors.push(`${rel(file)}: expected exactly one H1, found ${h1}`)
  if (!seenHeading) errors.push(`${rel(file)}: no Markdown headings found`)
  return anchors
}

const anchorCache = new Map()
for (const file of files) {
  anchorCache.set(file, collectAnchors(file, readFileSync(file, 'utf8')))
}

for (const file of files) {
  const text = readFileSync(file, 'utf8')
  const lines = text.split(/\r?\n/)
 let inFence = false
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    if (/^(```|~~~)/.test(line.trim())) {
      inFence = !inFence
      continue
    }
    if (inFence) continue
    const linkRe = /!?\[[^\]]*\]\(([^)\n]+)\)/g
    let match
    while ((match = linkRe.exec(line))) {
      let target = match[1].trim()
      if (target.startsWith('<') && target.endsWith('>')) target = target.slice(1, -1)
      if (/^(https?:|mailto:|data:)/i.test(target)) continue
      const [rawPath, anchor] = target.split('#')
      const decoded = decodeURIComponent(rawPath)
      const targetFile = decoded
        ? path.resolve(path.dirname(file), decoded)
        : file
      if (!existsSync(targetFile)) {
        errors.push(`${rel(file)}:${i + 1}: missing link target ${target}`)
        continue
      }
      if (anchor) {
        const anchors = anchorCache.get(targetFile)
        if (!anchors) {
          errors.push(`${rel(file)}:${i + 1}: can only verify anchors in Markdown targets (${target})`)
        } else if (!anchors.has(anchor)) {
          errors.push(`${rel(file)}:${i + 1}: missing anchor #${anchor} in ${rel(targetFile)}`)
        }
      }
    }
  }
}

const forbidden = [
  [/PromiliaGears-tools/g, 'private tools repository name'],
  [/_research\b/g, 'local research workspace'],
  [/build_local_dataset|build_dataset\.py|client_unpack/g, 'mining/extraction tooling'],
  [/AzurPromilia_Game|skillsub_ele_value|skill_control|buff_info\b/g, 'raw client identifier'],
  [/Config[A-Z][A-Za-z]+/g, 'raw client config type'],
  [/\.asset\b/g, 'raw asset reference'],
  [/[A-Z]:[\\/]/g, 'absolute Windows path'],
  [/127\.0\.0\.1:\d+/g, 'local-only address'],
]
for (const file of files) {
  const text = readFileSync(file, 'utf8')
  for (const [pattern, label] of forbidden) {
    pattern.lastIndex = 0
    let match
    while ((match = pattern.exec(text))) {
      const before = text.slice(0, match.index)
      const line = before.split(/\r?\n/).length
      errors.push(`${rel(file)}:${line}: public boundary: ${label} (“${match[0]}”)`)
    }
  }
}

if (errors.length) {
  console.error(`Documentation check failed (${errors.length} issue${errors.length === 1 ? '' : 's'}):`)
  for (const error of errors) console.error(`- ${error}`)
  process.exit(1)
}
console.log(`Documentation check passed: ${files.length} Markdown files, links/anchors and public boundary OK.`)
