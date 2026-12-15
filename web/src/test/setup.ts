import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

afterEach(() => cleanup())

// jsdom lacks ResizeObserver, which Recharts' ResponsiveContainer needs.
if (!('ResizeObserver' in globalThis)) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
}

// jsdom evaluates media queries against a 1024 px window, which would make every test "wide".
// Tests run phone-sized (480 px) unless one sets window.innerWidth (it is reset after each test).
// Only min-width is understood; every other query (reduced motion, transparency) is false.
Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 480 })
window.matchMedia = ((query: string) => {
  const min = /\(min-width:\s*(\d+)px\)/.exec(query)
  return {
    get matches() {
      return min ? window.innerWidth >= Number(min[1]) : false
    },
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  }
}) as unknown as typeof window.matchMedia
afterEach(() => {
  window.innerWidth = 480
})
const proto = Element.prototype as unknown as Record<string, unknown>
for (const m of ['setPointerCapture', 'releasePointerCapture']) if (!proto[m]) proto[m] = () => {}
if (!proto.hasPointerCapture) proto.hasPointerCapture = () => false
if (!proto.scrollIntoView) proto.scrollIntoView = () => {}

// The first render in a file is slow when several files run in parallel (cold motion/React imports).
import { configure } from '@testing-library/react'
configure({ asyncUtilTimeout: 5000 })
