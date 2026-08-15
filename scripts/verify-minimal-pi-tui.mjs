import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const root = new URL('..', import.meta.url)

function fail(message) {
  console.error('pi-tui minimalism verification failed:')
  console.error('  ' + message)
  process.exit(1)
}

let files
try {
  files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
    .split('\0')
    .filter(Boolean)
} catch (err) {
  fail(`git ls-files failed: ${err.message}`)
}

const skipPrefix = 'docs/superpowers/'
const skipExact = new Set(['scripts/verify-minimal-pi-tui.mjs'])
const skipExtensions = new Set(['.png'])
const isSkipped = (file) =>
  file.startsWith(skipPrefix) ||
  skipExact.has(file) ||
  [...skipExtensions].some(ext => file.endsWith(ext))

// Negative checks: these legacy dsh-cc / packaged-skill markers must be gone.
const patterns = [
  { re: /dsh-cc-tui/g, label: 'dsh-cc-tui' },
  { re: /cc-tui/gi, label: 'cc-tui' },
  { re: /dsh-cc/gi, label: 'dsh-cc' },
  { re: /CC_TUI_/g, label: 'CC_TUI_' },
  { re: /DSH_CC_/g, label: 'DSH_CC_' },
  { re: /\.dsh-cc/g, label: '.dsh-cc' },
  { re: /packaged-skills/g, label: 'packaged-skills' },
  { re: /SKILL_PROMPTS/g, label: 'SKILL_PROMPTS' },
  { re: /skill-audit-prompt/g, label: 'skill-audit-prompt' },
  { re: /toolAskUser|dsh-tool-ask-user/gi, label: 'toolAskUser / dsh-tool-ask-user' },
  { re: /dsh-cc\.cmd/g, label: 'dsh-cc.cmd' },
  { re: /PI_TUI_PERSONA/g, label: 'PI_TUI_PERSONA (persona seam must be removed)' },
]

const errors = []
const positive = { tildeHome: 0, envPrefix: 0 }

for (const file of files) {
  if (isSkipped(file)) continue
  let text
  try {
    text = readFileSync(new URL(file, root), 'utf8')
  } catch (err) {
    errors.push(`${file}: unreadable (${err.code}: ${err.message})`)
    continue
  }
  for (const { re, label } of patterns) {
    re.lastIndex = 0
    const matches = text.match(re)
    if (matches !== null) errors.push(`${file}: ${label} (${matches.length})`)
  }
  // Positive source checks run over tracked, non-docs, non-lib files so they
  // prove src/scripts actually use the pi-tui paths and env prefixes.
  if (file.startsWith('docs/') || file.startsWith('lib/')) continue
  if (/~\/\.dsh-pi/.test(text)) positive.tildeHome += 1
  if (/PI_TUI_|DSH_PI_/.test(text)) positive.envPrefix += 1
}

try {
  const indexText = readFileSync(new URL('src/index.ts', root), 'utf8')
  if (!/export const name = 'pi-tui'/.test(indexText)) {
    errors.push("src/index.ts: missing plugin id 'pi-tui'")
  }
} catch (err) {
  errors.push(`src/index.ts: unreadable (${err.code}: ${err.message})`)
}

if (positive.tildeHome === 0) errors.push('no tracked source file references ~/.dsh-pi')
if (positive.envPrefix === 0) errors.push('no tracked source file uses a PI_TUI_/DSH_PI_ env prefix')

let pkg
try {
  pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'))
} catch (err) {
  errors.push(`package.json: unparseable (${err.message})`)
}

if (pkg) {
  if (pkg.name !== 'dsh-pi-tui') errors.push('package.json: name must be dsh-pi-tui')
  if (JSON.stringify(pkg.files) !== '["lib","cordis.patch.yml"]') {
    errors.push('package.json: files must be ["lib", "cordis.patch.yml"]')
  }
  if (pkg.exports?.['./cordis.yml'] !== undefined) errors.push('package.json: remove ./cordis.yml export')
  if (pkg.dependencies?.['@deepseek-ai/dsh-tool-ask-user'] !== undefined) {
    errors.push('package.json: remove unused @deepseek-ai/dsh-tool-ask-user dependency')
  }
}
if (files.includes('cordis.yml')) errors.push('tracked file cordis.yml must be deleted')
if (files.some(f => f.startsWith('skills/'))) errors.push('tracked skills/ directory must be deleted')
if (files.includes('src/packaged-skills.ts')) errors.push('tracked file src/packaged-skills.ts must be deleted')
if (files.includes('dsh-cc.cmd')) errors.push('tracked dsh-cc.cmd must be renamed to dsh-pi.cmd')
if (!files.includes('dsh-pi.cmd')) errors.push('tracked dsh-pi.cmd must exist (renamed from dsh-cc.cmd)')

if (errors.length > 0) {
  console.error('pi-tui minimalism verification failed:')
  for (const error of errors) console.error('  ' + error)
  process.exit(1)
}
console.log('pi-tui minimalism verification passed')
