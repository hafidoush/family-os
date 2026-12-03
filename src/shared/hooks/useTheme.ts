import { useState, useEffect } from 'react'

/** Deux modes seulement : clair ou sombre (le mode « auto » a été retiré). */
export type ThemeMode = 'light' | 'dark'

const STORAGE_KEY = 'fos-theme'

/** Ancienne valeur « system » (mode auto) ou absente → clair. */
function lireMode(): ThemeMode {
  return localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light'
}

function applyTheme(mode: ThemeMode) {
  document.documentElement.setAttribute('data-theme', mode)
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', mode === 'dark' ? '#16161c' : '#6B5B95')
}

export function useTheme() {
  const [mode, setMode] = useState<ThemeMode>(lireMode)

  useEffect(() => {
    applyTheme(mode)
    localStorage.setItem(STORAGE_KEY, mode)
  }, [mode])

  const toggle = () => setMode(prev => (prev === 'dark' ? 'light' : 'dark'))

  return { mode, setMode, toggle }
}

export function initTheme() {
  applyTheme(lireMode())
}
