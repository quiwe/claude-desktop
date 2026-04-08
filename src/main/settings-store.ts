import Store from 'electron-store'
import type { Settings } from './types.js'

// ─── Skill settings store ─────────────────────────────────────────────────────
const skillStore = new Store<{ skillSettings: Record<string, boolean> }>({
  name: 'skill-settings',
  defaults: { skillSettings: {} },
})

export function getSkillSettings(): Record<string, boolean> {
  return skillStore.get('skillSettings')
}

export function setSkillSettings(settings: Record<string, boolean>): Record<string, boolean> {
  skillStore.set('skillSettings', settings)
  return settings
}

export function resetSkillSettings(): Record<string, boolean> {
  skillStore.set('skillSettings', {})
  return {}
}

// ─── App settings store ─────────────────────────────────────────────────────────
const DEFAULT_SETTINGS: Settings = {
  claudeCliPath: '/opt/homebrew/bin/claude',
  apiKey: '',
  model: '',
  systemPrompt: '',
  theme: 'dark',
  fontSize: 14,
  streamSpeed: 'normal',
  envConfig: '',
  localProvider: {
    id: 'ollama',
    baseUrl: 'http://127.0.0.1:11434',
    apiKey: '',
    model: '',
    enabled: false,
  },
}

const store = new Store<{ settings: Settings }>({
  name: 'config',
  defaults: { settings: DEFAULT_SETTINGS },
})

export function getSettings(): Settings {
  return store.get('settings')
}

export function setSettings(patch: Partial<Settings>): Settings {
  const current = getSettings()
  const updated = { ...current, ...patch }
  store.set('settings', updated)
  return updated
}

export function resetSettings(): Settings {
  store.set('settings', DEFAULT_SETTINGS)
  return DEFAULT_SETTINGS
}
