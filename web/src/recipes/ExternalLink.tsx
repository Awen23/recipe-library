import type { ReactNode } from 'react'

interface Props {
  href: string
  /** Said after the link's text, for screen readers, before "(opens in a new tab)". */
  hiddenText?: string
  className?: string
  children: ReactNode
}

/** A link to another site, opened in a new tab, which it says. */
export function ExternalLink({ href, hiddenText, className, children }: Props) {
  return (
    <a className={className} href={href} target="_blank" rel="noreferrer">
      {children}
      <span className="visually-hidden">
        {hiddenText && ` ${hiddenText}`} (opens in a new tab)
      </span>
    </a>
  )
}
