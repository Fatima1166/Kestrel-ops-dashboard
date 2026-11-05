import { useEffect, useState } from 'react'

/**
 * A ticking clock for live dashboards. Everything derived from "now" (the date
 * window, today-so-far figures, the elapsed-day bar) reads this instead of a
 * value captured at mount, so the numbers keep up with real time: the window
 * rolls over at midnight and partial-day totals grow during the day.
 *
 * @param {number} intervalMs how often to retick (default 15s)
 * @returns {Date}
 */
export default function useNow(intervalMs = 15000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const sync = () => setNow(new Date())
    const id = setInterval(sync, intervalMs)
    // a backgrounded tab is throttled, so resync the moment it becomes visible
    const onVisible = () => { if (document.visibilityState === 'visible') sync() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [intervalMs])
  return now
}
