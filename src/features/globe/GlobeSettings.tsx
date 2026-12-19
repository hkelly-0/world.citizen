import { useEffect, useState } from 'react'
import { Popup } from '../../shared/Popup'
import { loadExtraGlobeDataLayers } from '../../shared/settings'
import { RELIGION_LEGEND, STRIPED_RELIGION_MIN_SHARE } from './religions'
import './GlobeSettings.css'

// The open popup has its own browser history entry (on top of the globe
// screen's, and the info panel's if open), so back closes the popup first.
function isPopupOpenInHistory(): boolean {
  return history.state?.globeSettingsOpen === true
}

type GlobeSettingsProps = {
  isShowingRegions: boolean
  onShowRegionsChange: (shown: boolean) => void
  isShowingPopulation: boolean
  onShowPopulationChange: (shown: boolean) => void
  isShowingReligions: boolean
  onShowReligionsChange: (shown: boolean) => void
  isShowingIhdi: boolean
  onShowIhdiChange: (shown: boolean) => void
  isShowingPopulationHeatmap: boolean
  onShowPopulationHeatmapChange: (shown: boolean) => void
  isShowingAreaHeatmap: boolean
  onShowAreaHeatmapChange: (shown: boolean) => void
  isRoundingHeatmaps: boolean
  onRoundHeatmapsChange: (rounded: boolean) => void
}

// A gear button under the back button on the globe screen, which opens and
// closes the globe's settings. Nothing here is saved: the globe screen starts
// with every setting off.
// With Settings' "Globe: show extra data layers" on, the gear opens
// the switches in a popup instead of a panel under it, closed by its Close
// button, tapping the dimmed screen, Escape, or back. Regions, Religions, the
// population and area colours, and Round to Ranges are only in the popup; with
// the option off, they stay as the globe screen starts them (Round to Ranges
// off, so the IHDI is smooth).
export function GlobeSettings({
  isShowingRegions,
  onShowRegionsChange,
  isShowingPopulation,
  onShowPopulationChange,
  isShowingReligions,
  onShowReligionsChange,
  isShowingIhdi,
  onShowIhdiChange,
  isShowingPopulationHeatmap,
  onShowPopulationHeatmapChange,
  isShowingAreaHeatmap,
  onShowAreaHeatmapChange,
  isRoundingHeatmaps,
  onRoundHeatmapsChange,
}: GlobeSettingsProps) {
  const [isOpen, setIsOpen] = useState(false)
  // Read once, as it can only be changed on the Settings screen.
  const [isUsingPopup] = useState(loadExtraGlobeDataLayers)
  // Starts open when reloading the website on the popup's history entry.
  const [isPopupOpen, setIsPopupOpen] = useState(() => isUsingPopup && isPopupOpenInHistory())

  // Back (browser or Android) from the popup's entry closes the popup.
  useEffect(() => {
    const showPopupInHistory = () => setIsPopupOpen(isPopupOpenInHistory())
    window.addEventListener('popstate', showPopupInHistory)
    return () => window.removeEventListener('popstate', showPopupInHistory)
  }, [])

  function openPopup() {
    history.pushState({ ...history.state, globeSettingsOpen: true }, '')
    setIsPopupOpen(true)
  }

  // Going back fires 'popstate', which closes the popup (above).
  function closePopup() {
    if (isPopupOpenInHistory()) history.back()
  }

  // The lights and IHDI switches are in both the panel and the popup; Regions,
  // Religions, Population, and Area are only in the popup (below), and the lights' label
  // is longer there.
  const lightsSwitch = (label: string) => (
    <label className="globe-settings__row">
      {label}
      <button
        className="globe-settings__switch"
        role="switch"
        aria-checked={isShowingPopulation}
        onClick={() => onShowPopulationChange(!isShowingPopulation)}
      >
        <span className="globe-settings__switch-knob" />
      </button>
    </label>
  )
  const ihdiSwitch = (
    <label className="globe-settings__row">
      IHDI
      <button
        className="globe-settings__switch"
        role="switch"
        aria-checked={isShowingIhdi}
        onClick={() => onShowIhdiChange(!isShowingIhdi)}
      >
        <span className="globe-settings__switch-knob" />
      </button>
    </label>
  )

  return (
    // The popup is outside .globe-settings, whose z-index would otherwise
    // keep it below anything drawn above the gear.
    <>
      <div className="globe-settings">
        <button
          className="globe-settings__gear"
          onClick={isUsingPopup ? openPopup : () => setIsOpen(!isOpen)}
          aria-label="Globe settings"
          aria-expanded={isUsingPopup ? isPopupOpen : isOpen}
        >
          {/* The "settings" icon from Feather Icons (MIT licence). */}
          <svg className="globe-settings__gear-icon" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
        {isOpen && (
          <section className="globe-settings__panel" aria-label="Globe settings">
            {lightsSwitch('Pop. Lights')}
            {ihdiSwitch}
          </section>
        )}
      </div>
      {isPopupOpen && (
        <Popup
          title="Extra Data Layers"
          buttons={[{ label: 'Close', onClick: closePopup }]}
          onDismiss={closePopup}
        >
          <div className="globe-settings__popup-switches">
            <label className="globe-settings__row">
              Regions
              <button
                className="globe-settings__switch"
                role="switch"
                aria-checked={isShowingRegions}
                onClick={() => onShowRegionsChange(!isShowingRegions)}
              >
                <span className="globe-settings__switch-knob" />
              </button>
            </label>
            {lightsSwitch('Population Lights')}
            <label className="globe-settings__row">
              Religions
              <button
                className="globe-settings__switch"
                role="switch"
                aria-checked={isShowingReligions}
                onClick={() => onShowReligionsChange(!isShowingReligions)}
              >
                <span className="globe-settings__switch-knob" />
              </button>
            </label>
            {/* Only while the Religions fill is shown, as it explains its colours. */}
            {isShowingReligions && (
              <div className="globe-settings__legend">
                <ul className="globe-settings__legend-list" aria-label="Religions legend">
                  {RELIGION_LEGEND.map(({ name, colour }) => (
                    <li key={name} className="globe-settings__legend-entry">
                      <span
                        className="globe-settings__legend-swatch"
                        style={{ background: colour }}
                      />
                      {name}
                    </li>
                  ))}
                </ul>
                <p className="globe-settings__legend-note">
                  Stripes show the proportion of each religion, including only groups with at least
                  a {STRIPED_RELIGION_MIN_SHARE}% share.
                </p>
              </div>
            )}
            <h3 className="globe-settings__subtitle">Heatmaps</h3>
            <label className="globe-settings__row">
              Area
              <button
                className="globe-settings__switch"
                role="switch"
                aria-checked={isShowingAreaHeatmap}
                onClick={() => onShowAreaHeatmapChange(!isShowingAreaHeatmap)}
              >
                <span className="globe-settings__switch-knob" />
              </button>
            </label>
            <label className="globe-settings__row">
              Population
              <button
                className="globe-settings__switch"
                role="switch"
                aria-checked={isShowingPopulationHeatmap}
                onClick={() => onShowPopulationHeatmapChange(!isShowingPopulationHeatmap)}
              >
                <span className="globe-settings__switch-knob" />
              </button>
            </label>
            {ihdiSwitch}
            <label className="globe-settings__row">
              Round to Ranges
              <button
                className="globe-settings__switch"
                role="switch"
                aria-checked={isRoundingHeatmaps}
                onClick={() => onRoundHeatmapsChange(!isRoundingHeatmaps)}
              >
                <span className="globe-settings__switch-knob" />
              </button>
            </label>
          </div>
        </Popup>
      )}
    </>
  )
}
