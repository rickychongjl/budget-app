import { useCallback, useEffect, useRef, useState } from 'react'
import { exitMs } from './motion'

// MASTER 7: an overlay leaves the way it came, faster than it arrived. The owner of a sheet decides when it closes, and
// usually unmounts it straight away, which leaves nothing to animate. This holds the close back for --dur-exit while the
// sheet plays its exit, then calls the real onClose. `closing` goes to the Sheet so it can play it.
// SwiftUI does this for free when a .sheet's binding goes false; here it is one hook per sheet owner.
export function useExit(onClose: () => void) {
  const [closing, setClosing] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const latest = useRef(onClose)

  useEffect(() => {
    latest.current = onClose
  }, [onClose])
  useEffect(() => () => clearTimeout(timer.current), [])

  const close = useCallback(() => {
    if (timer.current !== undefined) return
    const wait = exitMs()
    if (wait === 0) {
      latest.current()
      return
    }
    setClosing(true)
    timer.current = setTimeout(() => {
      timer.current = undefined
      setClosing(false)
      latest.current()
    }, wait)
  }, [])

  return { closing, close }
}
