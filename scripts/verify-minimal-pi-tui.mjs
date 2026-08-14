import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const root = new URL('..', import.meta.url)
const files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
  .split('\0')
  .filter(Boolean)

const skipPrefix = 'docs/superpowers/'
const skipExact = new Set(['scripts/verify-minimal-pi-tui.mjs'])
const skipExtensions = new Set(['.png'])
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
for (const file of files) {
  if (file.startsWith(skipPrefix)) continue
  if (skipExact.has(file)) continue
  if ([...skipExtensions].some(ext => file.endsWith(ext))) continue
  let text
  try {
    text = readFileSync(new URL(file, root), 'utf8')
  } catch (err) {
    errors.push(`${file}: unreadable (${err.code})`)
    continue
  }
  for (const { re, label } of patterns) {
    re.lastIndex = 0
    const matches = text.match(re)
    if (matches !== null) errors.push(`${file}: ${label} (${matches.length})`)
  }
}

const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'))
if (pkg.name !== 'dsh-pi-tui') errors.push('package.json: name must be dsh-pi-tui')
if (JSON.stringify(pkg.files) !== '["lib","cordis.patch.yml"]') {
  errors.push('package.json: files must be ["lib", "cordis.patch.yml"]')
}
if (pkg.exports?.['./cordis.yml'] !== undefined) errors.push('package.json: remove ./cordis.yml export')
if (pkg.dependencies?.['@deepseek-ai/dsh-tool-ask-user'] !== undefined) {
  errors.push('package.json: remove unused @deepseek-ai/dsh-tool-ask-user dependency')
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
