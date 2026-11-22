// A diagnostics panel for phones, where there's no developer console to look at. Open the site with
// "?debug" at the end of the address (e.g. 8squared.vercel.app/?debug) and a yellow panel lists any
// errors, plus what's on screen once a second: which element covers the middle of the page, the 3D
// views' sizes and whether they're alive, and the saved settings. Without "?debug" this does nothing.

const enabled = new URLSearchParams(location.search).has('debug')
let sink: ((text: string) => void) | null = null

/** Experiment switches for phones, set in the address: e.g. "?debug&noimg" skips the 2D board's
 *  background image, to test whether it's what breaks a page. */
export const debugFlag = (name: string) => enabled && new URLSearchParams(location.search).has(name)

/** Adds a line to the panel's log (does nothing without "?debug"). Used to mark startup steps. */
export function debugLog(text: string) {
  sink?.(text)
}

if (enabled) {
  const started = performance.now()
  const lines: string[] = []
  const panel = document.createElement('pre')
  panel.style.cssText =
    'position:fixed;left:0;right:0;top:0;z-index:2147483647;max-height:60vh;overflow:auto;margin:0;' +
    'padding:6px;background:#ffeb3b;color:#000;font:11px/1.35 ui-monospace,monospace;white-space:pre-wrap;' +
    'pointer-events:none;opacity:0.93'
  let status = ''
  const render = () => (panel.textContent = status + '\n— log —\n' + lines.join('\n'))
  const log = (text: string) => {
    lines.push(`${((performance.now() - started) / 1000).toFixed(1)}s ${text}`)
    if (lines.length > 40) lines.shift()
    render()
  }
  const show = () => {
    if (!panel.isConnected) document.documentElement.appendChild(panel)
  }
  if (document.body) show()
  else document.addEventListener('DOMContentLoaded', show)

  window.addEventListener('error', (e) => log(`ERROR ${e.message} @ ${e.filename?.split('/').pop()}:${e.lineno}`), true)
  window.addEventListener('unhandledrejection', (e) => log(`REJECTED ${String(e.reason?.message ?? e.reason)}`))
  // Resources that fail to load (scripts, styles, images) report on the element, caught here.
  window.addEventListener(
    'error',
    (e) => {
      const el = e.target as HTMLElement & { src?: string; href?: string }
      if (el && el !== (window as unknown) && (el.src || el.href)) log(`LOAD FAILED ${el.tagName} ${el.src || el.href}`)
    },
    true,
  )
  for (const level of ['error', 'warn'] as const) {
    const original = console[level].bind(console)
    console[level] = (...args: unknown[]) => {
      log(
        `${level.toUpperCase()} ${args
          .map((a) => (a instanceof Error ? a.message : String(a)))
          .join(' ')
          .slice(0, 200)}`,
      )
      original(...args)
    }
  }
  for (const event of ['pagehide', 'pageshow', 'visibilitychange'])
    window.addEventListener(event, (e) =>
      log(`${event} ${(e as PageTransitionEvent).persisted ?? document.visibilityState}`),
    )
  document.addEventListener('webglcontextlost', () => log('WEBGL CONTEXT LOST'), true)

  const describe = (el: Element | null) =>
    el ? `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${String(el.className).slice(0, 60)}` : 'none'

  setInterval(() => {
    const canvases = [...document.querySelectorAll('canvas')].map((c) => {
      const gl = c.getContext('webgl2') ?? c.getContext('webgl')
      return `${c.width}x${c.height}${gl ? (gl.isContextLost() ? ' LOST' : ' ok') : ' 2d'}`
    })
    let settings = ''
    try {
      settings = localStorage.getItem('8squared-settings') ?? 'none'
    } catch {
      settings = 'storage blocked'
    }
    const middle = document.elementFromPoint(innerWidth / 2, innerHeight / 2)
    status = [
      `t=${((performance.now() - started) / 1000).toFixed(0)}s  path=${location.pathname}  ${innerWidth}x${innerHeight} dpr=${devicePixelRatio}`,
      `splash=${!!document.getElementById('splash')}  root children=${document.getElementById('root')?.childElementCount}`,
      `middle of screen: ${describe(middle)}  bg=${middle ? getComputedStyle(middle).backgroundColor : '-'}`,
      `body bg=${getComputedStyle(document.body).backgroundColor}  flags=${[...new URLSearchParams(location.search).keys()].join(',')}`,
      ...[...document.styleSheets].map((sheet) => {
        let rules: number | string
        try {
          rules = sheet.cssRules.length
        } catch (e) {
          rules = `unreadable (${(e as Error).name})`
        }
        const href = sheet.href?.split('/').pop() ?? 'inline <style>'
        const entry = sheet.href
          ? (performance.getEntriesByName(sheet.href)[0] as PerformanceResourceTiming | undefined)
          : undefined
        const net = entry ? ` status=${entry.responseStatus ?? '?'} bytes=${entry.decodedBodySize}` : ''
        return `css ${href}: rules=${rules}${net} disabled=${sheet.disabled}`
      }),
      `canvases: ${canvases.join(', ') || 'none'}`,
      `settings: ${settings.slice(0, 220)}`,
    ].join('\n')
    render()
  }, 1000)
  sink = log
  log('debug panel on')
}
