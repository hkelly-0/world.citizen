import { useEffect, type ReactNode } from 'react'
import { ArrowLabel } from './ArrowLabel'
import './Popup.css'

// A card over the dimmed screen, with its buttons side by side along the
// bottom, each optionally tinted red or green or ending in an arrow. The first
// button is focused, so Enter presses it. A confirmation ("Ready?", "Exit?",
// "End game?", "Exit tutorial?") centres its title. The score in Name every
// country ("You win", or after Give up) has a larger green title. Given
// onDismiss, tapping the dimmed screen around the card or pressing Escape calls
// it (the globe settings, and the notice after turning on the extra data layers).
export function Popup({
  title,
  isConfirmation = false,
  isScoreTitle = false,
  buttons,
  onDismiss,
  children,
}: {
  title: string
  isConfirmation?: boolean
  isScoreTitle?: boolean
  buttons: { label: string; onClick: () => void; colour?: 'red' | 'green'; hasArrow?: boolean }[]
  onDismiss?: () => void
  children?: ReactNode
}) {
  useEffect(() => {
    if (onDismiss === undefined) return
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onDismiss()
    }
    document.addEventListener('keydown', dismissOnEscape)
    return () => document.removeEventListener('keydown', dismissOnEscape)
  }, [onDismiss])

  return (
    <div
      className="popup-overlay"
      // Only taps on the dimmed screen itself, not ones inside the card.
      onClick={(event) => {
        if (onDismiss !== undefined && event.target === event.currentTarget) onDismiss()
      }}
    >
      <div
        className={isConfirmation ? 'popup popup--confirmation' : 'popup'}
        role="dialog"
        aria-label={title}
      >
        <h2 className={isScoreTitle ? 'popup__title popup__title--score' : 'popup__title'}>
          {title}
        </h2>
        {children}
        <div className="popup__buttons">
          {buttons.map((button, index) => (
            <button
              key={button.label}
              className={[
                'popup__button',
                button.colour === undefined ? '' : `popup__button--${button.colour}`,
              ]
                .filter((name) => name !== '')
                .join(' ')}
              onClick={button.onClick}
              autoFocus={index === 0}
            >
              {button.hasArrow ? <ArrowLabel>{button.label}</ArrowLabel> : button.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
