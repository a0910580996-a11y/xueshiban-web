// Runs before first paint so a saved light/dark or palette preference never flashes the wrong look.
try {
  const theme = JSON.parse(localStorage.getItem('xueshiban:theme'))
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme
} catch {}
try {
  const palette = JSON.parse(localStorage.getItem('xueshiban:palette'))
  if (palette === 'classic') document.documentElement.dataset.palette = 'classic'
} catch {}
try {
  const root = document.documentElement
  const classic = root.dataset.palette === 'classic'
  const theme = root.dataset.theme
  const dark = theme === 'dark' || (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)
  const paper = classic ? (dark ? '#121614' : '#f9f4e8') : (dark ? '#0b1220' : '#ffffff')
  document.querySelectorAll('meta[name="theme-color"]').forEach(meta => { meta.content = paper })
} catch {}
