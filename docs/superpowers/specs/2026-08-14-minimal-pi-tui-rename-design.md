# Minimal pi-tui Front Door Design (cc-tui → pi-tui, webui-parity)

Date: 2026-08-14

Status: Approved design, pending spec review

## Goal

Make the TUI plugin a truly minimal front door to the DeepSeek Harness agent:

- No TUI-injected skills.
- No TUI-injected system prompt.
- Model-facing tool set identical to the web UI (`dsh-base` + `dsh-web-app`).
- Agent preset selector can switch between `standard`, `code`, `minimal`, and any
  user-installed preset.
- Rename the project from `cc-tui` to `pi-tui` everywhere, with no legacy aliases.

## Decisions

1. **System prompt**: remove the TUI's `system-prompt` override. The `dsh-base`
   layer keeps its empty persona; only the selected agent preset contributes
   identity/persona text.
2. **Skills**: full removal. Packaged skills are deleted, their slash commands
   removed, and the `skills/` directory is no longer shipped.
3. **Tool set**: align with `dsh-web-app`. The bundle patch already disables the
   same model-facing host-tool rows as the web UI. The only runtime leak is the
   TUI mounting `ask_user_question` globally, which is removed.
4. **Standalone `cordis.yml`**: delete it. The current `dsh` CLI only boots
   profiles, and only profile boot injects the shipped agent-preset root.
5. **Rename**: full rename `cc-tui` → `pi-tui`, no legacy aliases.

## Changes

### 1. Composition — `cordis.patch.yml`

- Delete the `system-prompt` override row (persona injection).
- Keep the disabled host-tool rows as-is; verify they match
  `dsh-web-app/cordis.patch.yml` for every model-facing row.
- Keep the `agent-presets` insert with `default: standard`.
- Rename plugin row `cc-tui` → `pi-tui` and package name
  `dsh-cc-tui` → `dsh-pi-tui`.
- Rename working-activity row `dsh-cc-tui/working-activity` →
  `dsh-pi-tui/working-activity`.
- Rename env seams: `CC_TUI_PRESET` → `PI_TUI_PRESET`,
  `DSH_CC_RESUME_SESSION` → `DSH_PI_RESUME_SESSION`.

### 2. Plugin runtime — `src/plugin.ts`

- Remove `import * as toolAskUser` and the `ctx.plugin(toolAskUser)` call.
  `ask_user_question` then appears only when the active preset mounts it
  (standard/code/cordis do, minimal does not), matching the web UI.
- Keep the `userQuestions` service lookup, `QuestionStore`, and questionnaire
  provider registration; these are UI answer rendering, not a model-facing
  tool mount.
- Remove `registerPackagedSkills` import and call.
- Rename user-facing strings and the no-profile resume fallback so it no longer
  references the deleted `cordis.yml`.

### 3. Packaged skills removal

- Delete `src/packaged-skills.ts`.
- Delete the `skills/` directory.
- Remove the 7 skill slash commands from `src/commands.ts`
  (`audit`, `bug`, `practice`, `review`, `pr_comments`, `release-notes`,
  `vuln-check`).
- Remove `SKILL_PROMPTS` and the skill-command switch case from
  `src/screens/Chat.tsx`.
- Remove the 7 `skill-*-prompt` strings from `src/i18n.ts`.

### 4. Full rename

- **Package/plugin identity**:
  - `package.json` name → `dsh-pi-tui`.
  - `src/index.ts` `name` → `pi-tui`.
  - `src/invariant.ts` → `@deepseek-ai/dsh-pi-tui`.
  - `src/update.ts` package name → `dsh-pi-tui`.
  - `src/working-activity.ts` module docs → `dsh-pi-tui/working-activity`.
- **Profile/launcher**:
  - Docs and scripts use `dsh --profile pi-tui`.
  - Install command becomes `dsh plugin --profile pi-tui add dsh-pi-tui`.
  - Rename `dsh-cc.cmd` → `dsh-pi.cmd`; update contents.
- **Persistence dirs**: `~/.dsh-cc` → `~/.dsh-pi` in
  `activityPrefs.ts`, `effortPrefs.ts`, `history.ts`, `i18n.ts`,
  `modelPrefs.ts`, `presetPrefs.ts`, `themePrefs.ts`, `customTheme.ts`,
  `sessionHistory.ts`, and Chat/doctor path strings.
- **Env vars**: `CC_TUI_*` → `PI_TUI_*`; `DSH_CC_*` → `DSH_PI_*`.
- **UI text**: title fallback `dsh-cc` → `dsh-pi`, wordmark `✦ dsh-cc` →
  `✦ dsh-pi`, export filename `dsh-cc-export-<ts>.md` → `dsh-pi-export-<ts>.md`,
  notifications, command descriptions, and all i18n strings.
- **Docs/CI/install**: update `README*`, `docs/*`, `install.sh`,
  `.github/workflows/publish.yml`, and dev scripts; remove `cordis.yml`
  references.

### 5. Package manifest — `package.json`

- `name`: `dsh-pi-tui`.
- Remove the `./cordis.yml` export.
- `files`: `["lib", "cordis.patch.yml"]`.
- Remove the now-unused `@deepseek-ai/dsh-tool-ask-user` dependency.
- Regenerate lockfiles via `pnpm install`.

## Non-goals

- No change to `dsh-web-app`, `dsh-base`, or shipped agent presets.
- No change to host-plane HMR (`hmr`), sandbox/approval policy, or working
  activity cadence; these are not model-facing tools.
- No legacy aliases for old names/env vars/prefs directories.

## Verification

1. `pnpm install` then `pnpm build` — typecheck passes.
2. `pnpm smoke` — TUI renders in the smoke harness.
3. Grep for leftovers: `cc-tui`, `dsh-cc`, `CC_TUI_`, `DSH_CC_`,
   `packaged-skills`, `SKILL_PROMPTS`, `skill-audit`, `cordis.yml`. Only
   intentional historical references should remain.
4. Review `git diff` before committing.
