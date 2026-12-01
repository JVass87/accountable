/** The Sea Green logo mark and the Accountable wordmark, for the band and the sign-in screen (spec 4.7). */
export function Logo() {
  return (
    <span className="flex items-center gap-2.5 text-[17px] font-semibold text-ink-on-dark">
      <span
        className="grid size-8 place-items-center rounded-control bg-primary text-[17px] font-bold text-ink-on-bright"
        aria-hidden="true"
      >
        A
      </span>
      Accountable
    </span>
  )
}
