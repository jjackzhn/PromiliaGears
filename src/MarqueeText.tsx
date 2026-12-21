import { useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'

const MARQUEE_GAP = 24
const MARQUEE_SPEED = 28

/**
 * Single-line text that scrolls continuously to the left only when it
 * overflows its grid/flex slot. Short text stays static; long text never
 * wraps or truncates with an ellipsis.
 */
export function MarqueeText({
  children,
  className = '',
  title,
}: {
  children: ReactNode
  className?: string
  title?: string
}) {
  const hostRef = useRef<HTMLSpanElement>(null)
  const primaryRef = useRef<HTMLSpanElement>(null)
  const [overflowing, setOverflowing] = useState(false)
  const [duration, setDuration] = useState(8)

  useLayoutEffect(() => {
    const host = hostRef.current
    const primary = primaryRef.current
    if (!host || !primary) return
    let frame = 0
    const measure = () => {
      const contentWidth = primary.getBoundingClientRect().width
      const viewportWidth = host.clientWidth
      const next = contentWidth > viewportWidth + 0.5
      setOverflowing(next)
      if (next) {
        setDuration(Math.max(4, (contentWidth + MARQUEE_GAP) / MARQUEE_SPEED))
      }
    }
    const schedule = () => {
      window.cancelAnimationFrame(frame)
      frame = window.requestAnimationFrame(measure)
    }
    measure()
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule)
    observer?.observe(host)
    observer?.observe(primary)
    window.addEventListener('resize', schedule)
    return () => {
      window.cancelAnimationFrame(frame)
      observer?.disconnect()
      window.removeEventListener('resize', schedule)
    }
  }, [])

  const style = {
    '--marquee-duration': `${duration.toFixed(2)}s`,
  } as CSSProperties

  return (
    <span
      ref={hostRef}
      className={`marquee-text${overflowing ? ' is-overflow' : ''}${
        className ? ` ${className}` : ''
      }`}
      style={style}
      title={title}
    >
      <span className="marquee-track">
        <span className="marquee-chunk" ref={primaryRef}>
          {children}
        </span>
        {overflowing ? (
          <span className="marquee-chunk" aria-hidden="true">
            {children}
          </span>
        ) : null}
      </span>
    </span>
  )
}
