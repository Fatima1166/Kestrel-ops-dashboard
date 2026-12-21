export const THEME_KEY = 'kestrel-theme'

export function getSavedTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch { /* ignore storage errors */ }
  return 'light'
}

export function applyTheme(theme) {
  const next = theme === 'dark' ? 'dark' : 'light'
  document.documentElement.dataset.theme = next
  try { localStorage.setItem(THEME_KEY, next) } catch { /* ignore storage errors */ }
  return next
}
