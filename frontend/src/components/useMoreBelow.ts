import { useEffect, useState } from 'react'

/**
 * Fades the foot of a list that scrolls, as mockup 3 does, so a cut-off row reads as "more below".
 * A mask only uses its colors' opacity, so black here isn't a color on screen.
 */
export const FADE_BELOW = { maskImage: 'linear-gradient(to bottom, black calc(100% - 40px), transparent)' }

/**
 * Whether a scrolling element has more below what's showing. Returns a ref callback for
 * the element and the answer, which updates as it scrolls, resizes or its content changes.
 */
export function useMoreBelow<T extends HTMLElement>() {
  const [node, setNode] = useState<T | null>(null)
  const [more, setMore] = useState(false)

  useEffect(() => {
    if (!node) return
    const check = () => setMore(node.scrollHeight - node.scrollTop - node.clientHeight > 1)
    check()
    node.addEventListener('scroll', check, { passive: true })
    // jsdom, in the unit tests, has neither observer.
    const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check)
    resized?.observe(node)
    const changed = typeof MutationObserver === 'undefined' ? null : new MutationObserver(check)
    changed?.observe(node, { childList: true, subtree: true })
    return () => {
      node.removeEventListener('scroll', check)
      resized?.disconnect()
      changed?.disconnect()
    }
  }, [node])

  return [setNode, more] as const
}
