import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

import { useEscape } from './useEscape'

/** The list scrolls while the pointer is this near one of its edges, in pixels. */
const EDGE = 48
/** Pixels per second, for each pixel past that line. */
const SCROLL_SPEED = 20
const MAX_SCROLL_SPEED = 900

/** A row on its way from one place to another. `offset` is how far it looks from the first. */
type Drag = { from: number; to: number; offset: number }

type Grip = {
  from: number
  rowHeight: number
  startY: number
  y: number
  startScroll: number
  scroller: HTMLElement | null
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

function dragOf(grip: Grip, last: number): Drag {
  const { from, rowHeight, startY, y, startScroll, scroller } = grip
  const scrolled = (scroller?.scrollTop ?? 0) - startScroll
  const offset = clamp(y - startY + scrolled, -from * rowHeight, (last - from) * rowHeight)
  return { from, to: from + Math.round(offset / rowHeight), offset }
}

export type Reorder = ReturnType<typeof useReorder>

/**
 * Lets the rows of a table change places with the pointer or the arrow keys. Rows have one height
 * and only look moved until the drop. HTML drag and drop never starts in Alethe on Windows, where
 * the window takes it for file drops.
 */
export function useReorder(ids: readonly string[], onMove: (from: number, to: number) => void) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const grip = useRef<Grip | null>(null)
  const isDragging = drag !== null
  const last = ids.length - 1

  const follow = () => {
    if (grip.current) setDrag(dragOf(grip.current, last))
  }
  const letGo = () => {
    grip.current = null
    setDrag(null)
  }

  // Once the list changes, the row being dragged may be another model.
  const list = ids.join()
  useEffect(letGo, [list])

  useEscape(isDragging, letGo)
  useEffect(() => {
    if (!isDragging) return
    let before = performance.now()
    let frame = requestAnimationFrame(function scroll(now) {
      const { scroller = null, y = 0 } = grip.current ?? {}
      if (scroller) {
        const { top, bottom } = scroller.getBoundingClientRect()
        const past = Math.min(y - top - EDGE, 0) + Math.max(y - bottom + EDGE, 0)
        const speed = clamp(past * SCROLL_SPEED, -MAX_SCROLL_SPEED, MAX_SCROLL_SPEED)
        scroller.scrollTop += (speed * (now - before)) / 1000
        if (speed !== 0) follow()
      }
      before = now
      frame = requestAnimationFrame(scroll)
    })
    return () => cancelAnimationFrame(frame)
  }, [isDragging])

  /** How many places a row gives way while another one passes over it. */
  const stepOf = (index: number): number => {
    if (!drag) return 0
    if (index > drag.from && index <= drag.to) return -1
    if (index < drag.from && index >= drag.to) return 1
    return 0
  }

  return {
    isDragging,
    placeOf: (index: number): number =>
      drag && index === drag.from ? drag.to : index + stepOf(index),
    rowProps: (index: number) => {
      if (!drag) return {}
      const isHeld = index === drag.from
      const offset = isHeld ? drag.offset : stepOf(index) * (grip.current?.rowHeight ?? 0)
      return { 'data-held': isHeld || undefined, style: { transform: `translateY(${offset}px)` } }
    },
    handleProps: (index: number) => ({
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        const row = event.currentTarget.closest('tr')
        if (event.button !== 0 || !row) return
        event.currentTarget.setPointerCapture(event.pointerId)
        const scroller = row.closest<HTMLElement>('[data-scroller]')
        grip.current = {
          from: index,
          rowHeight: row.getBoundingClientRect().height,
          startY: event.clientY,
          y: event.clientY,
          startScroll: scroller?.scrollTop ?? 0,
          scroller,
        }
        follow()
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        if (!grip.current) return
        grip.current.y = event.clientY
        follow()
      },
      onPointerUp: (event: PointerEvent<HTMLElement>) => {
        if (!grip.current) return
        const { from, to } = dragOf({ ...grip.current, y: event.clientY }, last)
        letGo()
        if (from !== to) onMove(from, to)
      },
      onPointerCancel: letGo,
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
        if (step === 0) return
        event.preventDefault()
        const to = index + step
        if (to >= 0 && to <= last) onMove(index, to)
      },
    }),
  }
}
