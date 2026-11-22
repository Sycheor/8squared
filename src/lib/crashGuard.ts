// Notices when the last visit crashed (the phone shut the page down, leaving it white) and starts
// this visit in a light mode instead: no glow or reflections, lower resolution. Saved settings are
// also reset to the defaults, in case one of them is what crashed it. Must load before anything else.
//
// How: each visit writes "starting" when it begins and "ok" once the page has been up for a few
// seconds. If a visit begins and finds "starting" still there, the previous one never got that far.

const BOOT = '8squared-boot'
const LIGHT = '8squared-light-mode'

function read(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // storage blocked (e.g. some private modes): run normally
  }
}

const previousVisitCrashed = read(BOOT) === 'starting'
// Once a crash has been seen on this device, stay light here: otherwise it would crash every other visit.
if (previousVisitCrashed) {
  write(LIGHT, '1')
  try {
    localStorage.removeItem('8squared-settings')
  } catch {
    // storage blocked: nothing saved to reset
  }
}
write(BOOT, 'starting')

/** True when this device crashed before: start the 3D views on their lightest settings. */
export const lightMode = read(LIGHT) === '1'

/** Call once the page is showing; a few seconds later this visit counts as having started fine. */
export function markStartedOk() {
  setTimeout(() => write(BOOT, 'ok'), 5000)
}
