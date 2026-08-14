import { isEnvTruthy } from './envUtils.js'

/**
 * Whether mouse click handling is disabled for the ported Ink core. pi-tui
 * reads its own env flag (`PI_TUI_DISABLE_MOUSE`); the original module
 * consulted Claude Code's fullscreen state.
 * @returns True when PI_TUI_DISABLE_MOUSE is set to a truthy value.
 */
export function isMouseClicksDisabled(): boolean {
  return isEnvTruthy(process.env.PI_TUI_DISABLE_MOUSE)
}
