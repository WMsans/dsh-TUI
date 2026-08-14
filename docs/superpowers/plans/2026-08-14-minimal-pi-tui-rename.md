# Minimal pi-tui Front Door Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn `dsh-cc-tui` into `dsh-pi-tui`: a truly minimal TUI front door with no TUI-injected skills, no TUI-injected system prompt, webui-matching tools, a working `/preset` selector, and no legacy aliases.

**Architecture:** The package is a Cordis bundle patch (`cordis.patch.yml`) layered over `dsh-base`. Model-facing tools come from the `agent-presets` roster; the TUI only renders. We remove the TUI's global `ask_user_question` mount, packaged skill registration, the persona override, and the standalone `cordis.yml`, then mechanically rename every `cc-tui`/`dsh-cc`/`CC_TUI_`/`DSH_CC_`/`.dsh-cc` identifier to its `pi` counterpart.

**Tech Stack:** TypeScript + React (Ink-like renderer), Cordis plugin loader, `dsh` CLI profiles, pnpm.

## Global Constraints

- Package name: `dsh-pi-tui`; plugin id: `pi-tui`; profile name used in docs: `pi-tui`.
- Env prefixes: `CC_TUI_*` → `PI_TUI_*`; `DSH_CC_*` → `DSH_PI_*`. No legacy aliases.
- Prefs directory: `~/.dsh-cc` → `~/.dsh-pi`. No fallback to the old directory.
- Delete: root `cordis.yml`, `skills/` directory, `src/packaged-skills.ts`.
- Remove the global `ctx.plugin(toolAskUser)` mount and the `@deepseek-ai/dsh-tool-ask-user` dependency.
- Verification: `node scripts/verify-minimal-pi-tui.mjs` must exit 0.
- Build: `pnpm build`; smoke: `pnpm smoke`.
- Do not modify `docs/superpowers/**` (this plan and the spec intentionally mention old names).

---

### Task 1: Add the minimalism verification harness (failing)

**Files:**
- Create: `scripts/verify-minimal-pi-tui.mjs`

**Interfaces:**
- Produces: `scripts/verify-minimal-pi-tui.mjs` — exits 0 when the repo satisfies the rename/minimalism checks, 1 otherwise. Later tasks run it as their gate.

- [ ] **Step 1: Write the verification script**

Create `scripts/verify-minimal-pi-tui.mjs`:

```js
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
    text = readFileSync(new URL(`../${file}`, root), 'utf8')
  } catch {
    continue
  }
  for (const { re, label } of patterns) {
    re.lastIndex = 0
    const matches = text.match(re)
    if (matches !== null) errors.push(`${file}: ${label} (${matches.length})`)
  }
}

const pkg = JSON.parse(readFileSync(new URL('../package.json', root), 'utf8'))
if (pkg.name !== 'dsh-pi-tui') errors.push('package.json: name must be dsh-pi-tui')
if (!Array.isArray(pkg.files) || pkg.files.includes('cordis.yml') || pkg.files.includes('skills')) {
  errors.push('package.json: files must be ["lib", "cordis.patch.yml"]')
}
if (pkg.exports?.['./cordis.yml'] !== undefined) errors.push('package.json: remove ./cordis.yml export')
if (pkg.dependencies?.['@deepseek-ai/dsh-tool-ask-user'] !== undefined) {
  errors.push('package.json: remove unused @deepseek-ai/dsh-tool-ask-user dependency')
}
if (files.includes('cordis.yml')) errors.push('tracked file cordis.yml must be deleted')
if (files.includes('skills/audit/SKILL.md')) errors.push('tracked skills/ directory must be deleted')
if (files.includes('dsh-cc.cmd')) errors.push('tracked dsh-cc.cmd must be renamed to dsh-pi.cmd')

if (errors.length > 0) {
  console.error('pi-tui minimalism verification failed:')
  for (const error of errors) console.error('  ' + error)
  process.exit(1)
}
console.log('pi-tui minimalism verification passed')
```

- [ ] **Step 2: Run the harness to confirm it fails**

Run: `node scripts/verify-minimal-pi-tui.mjs`
Expected: exit code 1 with a list of old-name matches (package name, `cc-tui`, `dsh-cc`, tracked `cordis.yml`, etc.).

- [ ] **Step 3: Commit the failing harness**

```bash
git add scripts/verify-minimal-pi-tui.mjs
git commit -m "test: add pi-tui minimalism verification harness"
```

---

### Task 2: Mechanical rename across the repo

**Files:**
- Modify: every tracked text file under the repo except `docs/superpowers/**`, `lib/**`, `scripts/verify-minimal-pi-tui.mjs`, and binary images.
- Rename: `dsh-cc.cmd` → `dsh-pi.cmd`

**Interfaces:**
- Consumes: Task 1 harness (still failing; this task reduces its failures).
- Produces: renamed identifiers in all source/docs/scripts text; new launcher path `dsh-pi.cmd`.

- [ ] **Step 1: Run the ordered rename script**

Run from the repo root:

```bash
python3 - <<'PY'
import subprocess
from pathlib import Path

root = Path.cwd()
files = subprocess.check_output(['git', 'ls-files', '-z'], cwd=root).decode('utf-8').split('\0')
files = [f for f in files if f]

skip_prefixes = ('docs/superpowers/', 'lib/')
skip_files = {'scripts/verify-minimal-pi-tui.mjs'}
skip_extensions = ('.png',)

replacements = [
    ('dsh-cc-tui', 'dsh-pi-tui'),
    ('cc-tui', 'pi-tui'),
    ('dsh-cc', 'dsh-pi'),
    ('CC_TUI_', 'PI_TUI_'),
    ('DSH_CC_', 'DSH_PI_'),
    ('.dsh-cc', '.dsh-pi'),
]

changed = []
for rel in files:
    if rel.startswith(skip_prefixes):
        continue
    if rel in skip_files:
        continue
    if rel.endswith(skip_extensions):
        continue
    path = root / rel
    try:
        text = path.read_text(encoding='utf-8')
    except UnicodeDecodeError:
        continue
    original = text
    for old, new in replacements:
        text = text.replace(old, new)
    if text != original:
        path.write_text(text, encoding='utf-8')
        changed.append(rel)

print(f'changed {len(changed)} files')
for rel in changed:
    print(rel)
PY
```

Expected: prints the list of changed files; no errors.

- [ ] **Step 2: Rename the Windows launcher**

```bash
git mv dsh-cc.cmd dsh-pi.cmd
```

- [ ] **Step 3: Spot-check the rename**

Run: `grep -RniI "dsh-cc\|cc-tui\|CC_TUI_\|DSH_CC_\|\.dsh-cc" src scripts README* docs install.sh .github package.json cordis.patch.yml 2>/dev/null | head -40`
Expected: only matches that are inside `docs/superpowers` (grep excludes? this command does not exclude it; expect only docs/superpowers paths) and no `src`/`scripts`/README/docs-config matches. If any non-superpowers match appears, fix it in that file before continuing.

- [ ] **Step 4: Commit the mechanical rename**

```bash
git add -A
git commit -m "refactor: rename cc-tui to pi-tui across the repo"
```

---

### Task 3: Manifest and composition cleanup

**Files:**
- Delete: `cordis.yml`
- Modify: `package.json`
- Modify: `cordis.patch.yml`

**Interfaces:**
- Consumes: Task 2 renamed files.
- Produces: a package manifest that ships only `lib` + `cordis.patch.yml`; a bundle patch with no persona row and `pi` identifiers.

- [ ] **Step 1: Delete the standalone config**

```bash
git rm cordis.yml
```

- [ ] **Step 2: Update `package.json`**

Apply these edits to `package.json`:

- `"name": "dsh-pi-tui"` (already done by Task 2 if present; verify).
- Remove the `"./cordis.yml": "./cordis.yml",` line from `exports`.
- Set `"files": ["lib", "cordis.patch.yml"]`.
- Remove the dependency `"@deepseek-ai/dsh-tool-ask-user": "^0.1.0-rc.6",`.

The resulting relevant sections must look like:

```json
{
  "name": "dsh-pi-tui",
  "version": "0.4.1",
  "exports": {
    ".": {
      "types": "./lib/types/index.d.ts",
      "import": "./lib/types/index.js"
    },
    "./working-activity": {
      "types": "./lib/types/working-activity.d.ts",
      "import": "./lib/types/working-activity.js"
    },
    "./invariant": {
      "types": "./lib/types/invariant.d.ts",
      "default": "./lib/invariant.js"
    },
    "./cordis.patch.yml": "./cordis.patch.yml",
    "./package.json": "./package.json",
    "./src/*": "./src/*"
  },
  "files": [
    "lib",
    "cordis.patch.yml"
  ],
  "dependencies": {
    "@alcalzone/ansi-tokenize": "^0.3.0",
    "@deepseek-ai/dsh-agent": "^0.1.0-rc.6",
    "@deepseek-ai/dsh-agent-instructions": "^0.1.0-rc.6",
    "@deepseek-ai/dsh-agent-presets": "^0.1.0-rc.6",
    "@deepseek-ai/dsh-agent-tool-presentation": "^0.1.0-rc.6",
    "@deepseek-ai/dsh-commands": "^0.1.0-rc.6",
    "@deepseek-ai/dsh-cordis-host-runner": "^0.1.0-rc.6",
    "@deepseek-ai/dsh-llm": "^0.1.0-rc.6",
    "@deepseek-ai/dsh-persona": "^0.1.0-rc.6",
    "@deepseek-ai/dsh-session": "^0.1.0-rc.6",
    "@deepseek-ai/dsh-skill": "^0.1.0-rc.6",
    "@deepseek-ai/dsh-system-prompt": "^0.1.0-rc.6",
    "@deepseek-ai/dsh-terminal": "^0.1.0-rc.6",
    "@deepseek-ai/dsh-terminal-bash": "^0.1.0-rc.6",
    "@deepseek-ai/dsh-user-questions": "^0.1.0-rc.6",
    "@deepseek-ai/schemastery": "^3.18.1",
    "auto-bind": "^4.0.0 || ^5.0.0",
    "bidi-js": "^1.0.0",
    "chalk": "^5.0.0",
    "cli-boxes": "^3.0.0 || ^4.0.0",
    "cli-highlight": "^2.1.11",
    "code-excerpt": "^3.0.0 || ^4.0.0",
    "dsh-working-activity": "^0.2.2",
    "emoji-regex": "^10.0.0",
    "figures": "^6.1.0",
    "get-east-asian-width": "^1.0.0",
    "highlight.js": "^11.11.1",
    "indent-string": "^5.0.0",
    "lodash-es": "^4.17.0",
    "marked": "^18.0.7",
    "react": "^19.2.0",
    "react-reconciler": "^0.33.0",
    "semver": "^7.0.0",
    "signal-exit": "^4.0.0",
    "stack-utils": "^2.0.0",
    "strip-ansi": "^7.0.0",
    "supports-hyperlinks": "^3.0.0",
    "type-fest": "^4.0.0",
    "usehooks-ts": "^3.1.0",
    "wrap-ansi": "^8.0.0 || ^9.0.0"
  }
}
```

- [ ] **Step 3: Remove the persona override from `cordis.patch.yml`**

After Task 2, `cordis.patch.yml` contains a block like:

```yaml
# The pi-tui deployment persona; PI_TUI_PERSONA overrides the coding-agent
# default (the base persona is empty).
- id: system-prompt
  config:
    persona: !!js process.env.PI_TUI_PERSONA ?? 'You are a coding agent.'
```

Delete that entire block. The base `dsh-base` `system-prompt` row (empty persona) is then the only host identity row.

Also update the two comments that still mention the deleted standalone config:

- Replace `# `dsh --config cordis.yml` boots), then mounts the model-facing` with `# boots without the bundle patch), then mounts the model-facing`.
- Replace `# profile-boot (bare `dsh --config cordis.yml`) leaves the roster empty;` with `# profile-boot (a boot that never applies the bundle patch) leaves the roster empty;`.

And update the compaction comment so it no longer names retired env vars:

- Replace `# PI_TUI_COMPACT_RATIO/PI_TUI_COMPACT_RETAIN tunables retired with this host` with `# The old compact-ratio tunables retired with this host`.

- [ ] **Step 4: Install to regenerate lockfiles with the new package name**

Run: `pnpm install`
Expected: command completes with exit 0; `package-lock.json`/`pnpm-lock.yaml` now reference `dsh-pi-tui` and no longer reference `dsh-cc-tui`.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "chore: pi-tui manifest and composition cleanup"
```

---

### Task 4: Remove global ask_user_question and packaged skill registration

**Files:**
- Delete: `src/packaged-skills.ts`
- Delete: `skills/` (all files)
- Modify: `src/plugin.ts`

**Interfaces:**
- Consumes: Task 3 cleaned manifest.
- Produces: a plugin runtime that registers only the UI-side questionnaire provider; no model-facing tool is mounted globally.

- [ ] **Step 1: Delete packaged skills**

```bash
git rm src/packaged-skills.ts
git rm -r skills
```

- [ ] **Step 2: Edit `src/plugin.ts`**

Remove the two imports:

```ts
import * as toolAskUser from '@deepseek-ai/dsh-tool-ask-user'
import { registerPackagedSkills } from './packaged-skills.js'
```

Replace the user-interaction setup block (currently containing `ctx.plugin(toolAskUser)`) with:

```ts
  // DSH user-interaction seam: the model-facing ask_user_question tool is
  // mounted by the selected agent preset (standard/code/cordis), never
  // globally by the TUI. The UI-side provider below answers questions when
  // such a tool call arrives. Create the service defensively when no
  // composition provides it; optional-service access goes through `ctx.get`.
  const userQuestions = ctx.get('userQuestions') ?? new UserQuestionService(ctx)
  const questionStore = new QuestionStore()
```

Delete the packaged-skills registration block:

```ts
  // Packaged skills (/audit, /bug, …): contribute them through the host's
  // skill registry so they resolve with zero manual copying.
  registerPackagedSkills(ctx)
```

Update the `resumeCommand` fallback so it no longer points at the deleted `cordis.yml`. Find:

```ts
  const boot = profile === undefined ? 'dsh --config cordis.yml' : `dsh --profile ${profile}`
```

and replace it with:

```ts
  const boot = profile === undefined ? 'dsh --profile <your-profile>' : `dsh --profile ${profile}`
```

- [ ] **Step 3: Run the typecheck**

Run: `pnpm build`
Expected: exit 0. If the build reports a missing `./packaged-skills.js` or unused `toolAskUser` import, a removal in Step 2 was missed; fix it and rerun.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "refactor: remove global ask_user_question mount and packaged skills"
```

---

### Task 5: Remove skill slash commands and prompts

**Files:**
- Modify: `src/commands.ts`
- Modify: `src/screens/Chat.tsx`
- Modify: `src/i18n.ts`

**Interfaces:**
- Consumes: Task 4 removed the packaged skill registry.
- Produces: no `/audit`-style local commands and no skill activation prompts.

- [ ] **Step 1: Remove skill commands from `src/commands.ts`**

Delete this whole block:

```ts
  // Built-in skills (CC's skill commands, driven through DSH skills)
  { name: 'audit', description: 'Run a comprehensive code audit on this project' },
  { name: 'bug', description: 'Capture a bug report' },
  { name: 'practice', description: 'Practice programming with dsh-pi' },
  { name: 'review', description: 'Run a comprehensive code review on this project' },
  { name: 'pr_comments', description: 'Review pull request comments' },
  { name: 'release-notes', description: 'Generate release notes' },
  { name: 'vuln-check', description: 'Run a security vulnerability check' },
```

- [ ] **Step 2: Remove the skill prompt map from `src/screens/Chat.tsx`**

First remove the now-unused `I18nKey` type import. Change:

```ts
import { t, getLang, setLang, isLang, writeLangPref, subscribeLang, type I18nKey } from '../i18n.js'
```

to:

```ts
import { t, getLang, setLang, isLang, writeLangPref, subscribeLang } from '../i18n.js'
```

Delete the entire `SKILL_PROMPTS` declaration:

```ts
const SKILL_PROMPTS: Readonly<Record<string, I18nKey>> = {
  audit: 'skill-audit-prompt',
  bug: 'skill-bug-prompt',
  practice: 'skill-practice-prompt',
  review: 'skill-review-prompt',
  pr_comments: 'skill-pr-comments-prompt',
  'release-notes': 'skill-release-notes-prompt',
  'vuln-check': 'skill-vuln-check-prompt',
}
```

Delete the skill-command switch cases:

```ts
      case 'audit':
      case 'bug':
      case 'practice':
      case 'review':
      case 'pr_comments':
      case 'release-notes':
      case 'vuln-check': {
        // CC's skill commands: drive the DSH skill system by sending the
        // activation prompt to the model (it loads the skill via its skill
        // catalog/load tools when the SKILL.md ships in ~/.dsh/skills).
        const key = SKILL_PROMPTS[name]
        if (key) channel.submit(t(key))
        return true
      }
```

- [ ] **Step 3: Remove skill prompt strings from `src/i18n.ts`**

Delete these seven entries from the `dict` object:

```ts
  'skill-audit-prompt': { zh: '请使用 audit 技能对当前项目做一次全面的代码审计，找出安全、正确性与质量问题。', en: 'Use the audit skill to do a thorough code audit of the current project, finding security, correctness and quality issues.' },
  'skill-bug-prompt': { zh: '请使用 bug 技能协助我记录一份完整的 bug 报告（现象、复现步骤、期望行为）。', en: 'Use the bug skill to help me write a complete bug report (symptoms, reproduction steps, expected behavior).' },
  'skill-practice-prompt': { zh: '请使用 practice 技能陪我进行一轮编程练习。', en: 'Use the practice skill to run a round of programming practice with me.' },
  'skill-review-prompt': { zh: '请使用 review 技能对当前项目做一次全面的代码评审。', en: 'Use the review skill to do a thorough code review of the current project.' },
  'skill-pr-comments-prompt': { zh: '请使用 pr-comments 技能审查当前分支的拉取请求评论并给出改进建议。', en: 'Use the pr-comments skill to review pull request comments on the current branch and suggest improvements.' },
  'skill-release-notes-prompt': { zh: '请使用 release-notes 技能为当前项目生成发布说明。', en: 'Use the release-notes skill to generate release notes for the current project.' },
  'skill-vuln-check-prompt': { zh: '请使用 vuln-check 技能对当前项目做一次安全漏洞检查。', en: 'Use the vuln-check skill to run a security vulnerability check on the current project.' },
```

- [ ] **Step 4: Run the typecheck**

Run: `pnpm build`
Expected: exit 0. If `SKILL_PROMPTS` or any deleted i18n key is still referenced, the typecheck fails; remove the reference and rerun.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "refactor: remove packaged skill slash commands and prompts"
```

---

### Task 6: Rebuild lib and clean standalone-config references

**Files:**
- Delete: `lib/` (regenerated)
- Modify: `src/channel.ts`, `src/screens/Chat.tsx`, `src/plugin.ts`, `src/presets.ts`, `src/modelRoute.ts`, `src/modelPrefs.ts`, `src/presetPrefs.ts`, `src/index.ts`, `src/i18n.ts`
- Modify: `docs/configuration.md`, `docs/configuration.en.md`, and any other docs still describing the deleted standalone config.
- Modify: `scripts/run.ts`, `scripts/leak-hunt*.mts` (profile root config path stays `cordis.yml`; only old-name/profile references change).

**Interfaces:**
- Consumes: Tasks 1–5 source changes.
- Produces: clean, rebuilt `lib/` and no stale references to the deleted standalone `cordis.yml` in source docs.

- [ ] **Step 1: Replace source-code references to the deleted plugin config**

These source comments all described the plugin config; after deleting the standalone file, they must say `cordis.patch.yml`. Run:

```bash
python3 - <<'PY'
from pathlib import Path
for p in list(Path('src').rglob('*.ts')) + list(Path('src').rglob('*.tsx')):
    text = p.read_text(encoding='utf-8')
    new = text.replace('dsh --config cordis.yml', 'dsh --profile pi-tui')
    new = new.replace('cordis.yml', 'cordis.patch.yml')
    if new != text:
        p.write_text(new, encoding='utf-8')
        print(p)
PY
```

Expected: prints the modified files.

- [ ] **Step 2: Update doctor config candidates and session storage**

In `src/screens/Chat.tsx` `/config` case, replace:

```ts
          t('doctor-example-config', { path: `${channel.cwd}/examples/pi-tui-agent/cordis.patch.yml` }),
          t('doctor-user-config', { path: `${userHome}\\.dsh-pi\\cordis.patch.yml` }),
```

with:

```ts
          t('doctor-example-config', { path: `${channel.cwd}/examples/pi-tui-agent/cordis.patch.yml` }),
          t('doctor-user-config', { path: `${process.env.DSH_HOME ?? `${userHome}\\.dsh`}\\profiles\\pi-tui\\cordis.patch.yml` }),
```

In `src/channel.ts` `doctorInfo()`, replace:

```ts
      const configCandidates = [
        join(userHome, '.dsh-pi/cordis.patch.yml'),
        join(state.cwd, 'examples/pi-tui-agent/cordis.patch.yml'),
      ]
```

with:

```ts
      const configCandidates = [
        join(process.env.DSH_HOME ?? join(userHome, '.dsh'), 'profiles', 'pi-tui', 'cordis.patch.yml'),
        join(state.cwd, 'examples/pi-tui-agent/cordis.patch.yml'),
      ]
```

and replace:

```ts
      const sessionsDir = join(userHome, '.dsh-pi/sessions')
```

with:

```ts
      const sessionsDir = join(process.env.DSH_HOME ?? join(userHome, '.dsh'), 'sessions')
```

- [ ] **Step 3: Remove the deleted-persona env row from the docs config tables**

In `docs/configuration.md`, delete the table row:

```md
| `PI_TUI_PERSONA` | 覆盖组合注入的 Agent persona |
```

In `docs/configuration.en.md`, delete:

```md
| `PI_TUI_PERSONA` | Override the Agent persona injected by the composition |
```

In both files, replace text that still describes the deleted standalone config:

- `，裸 `cordis.yml` 启动时是 JSONL 根目录` → `（未安装本 patch 的裸启动不适用）`
- `, while bare `cordis.yml` uses a JSONL root directory` → ` (a bare boot without this patch does not apply)`
- `直接运行根目录的 `cordis.yml`` → `直接运行根目录的 patch 配置` (in `docs/architecture.md`)
- `bare `cordis.yml` boots` → `a bare boot without this patch` (in `docs/architecture.en.md` if present)

- [ ] **Step 4: Remove stale `cordis.yml` mentions from remaining docs**

Run: `grep -RniI "cordis.yml" README* docs src scripts install.sh .github 2>/dev/null | grep -v cordis.patch.yml | grep -v docs/superpowers`
Expected after the previous edits: no output. If any line appears, read it and update it to either `cordis.patch.yml` (plugin config) or the profile-root `cordis.yml` (dev scripts only, e.g. `scripts/run.ts`), then rerun the grep.

- [ ] **Step 5: Rebuild `lib/` from clean source**

```bash
rm -rf lib
pnpm build
```

Expected: exit 0; `lib/types/packaged-skills.*` must NOT exist afterward.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "chore: rebuild lib and clean standalone cordis.yml references"
```

---

### Task 7: Final verification and smoke

**Files:**
- No new files. May touch any file the verification harness flags.

**Interfaces:**
- Consumes: all previous tasks.
- Produces: a passing verification harness, passing typecheck, and passing smoke render.

- [ ] **Step 1: Run the verification harness**

Run: `node scripts/verify-minimal-pi-tui.mjs`
Expected: prints `pi-tui minimalism verification passed`; exit 0.

If it fails, fix each reported file/pattern and rerun. Common leftovers:
- old `lib/**` files if `rm -rf lib && pnpm build` was skipped,
- `dsh-pi.cmd` contents still containing `dsh-cc` if the launcher was renamed before content replacement.

- [ ] **Step 2: Run the build**

Run: `pnpm build`
Expected: exit 0.

- [ ] **Step 3: Run the smoke render**

Run: `pnpm smoke`
Expected: exit 0 and the captured output contains `hello`, markdown bold, tool card `Bash`, and `deepseek-v4-flash`.

- [ ] **Step 4: Full leftover grep**

Run:

```bash
grep -RniI "dsh-cc-tui\|cc-tui\|dsh-cc\|CC_TUI_\|DSH_CC_\|\.dsh-cc\|packaged-skills\|SKILL_PROMPTS\|skill-audit" . --exclude-dir=.git --exclude-dir=node_modules --exclude-dir=docs/superpowers --exclude='*.map' 2>/dev/null
```

Expected: no output.

Also run:

```bash
grep -RniI "dsh --config cordis.yml" . --exclude-dir=.git --exclude-dir=node_modules --exclude-dir=docs/superpowers 2>/dev/null
```

Expected: no output.

- [ ] **Step 5: Review and commit**

```bash
git status
git diff --stat
git add -A
git commit -m "test: pass pi-tui minimalism verification"
```

---

## Self-Review Notes

- Spec coverage: composition persona removal (Task 3), global ask tool removal (Task 4), packaged skills removal (Task 4/5), full rename (Task 2), manifest cleanup (Task 3), docs (Task 6), verification (Tasks 1/7).
- Placeholder scan: none — every step contains the command, code, or exact string to change.
- Type consistency: `scripts/verify-minimal-pi-tui.mjs` is the only new interface; package name `dsh-pi-tui` is used consistently across package.json, update.ts, and the verification harness.
