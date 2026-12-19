import { useState } from 'react'
import { BackButton } from '../../shared/BackButton'
import { Popup } from '../../shared/Popup'
import { SwitchRow } from '../../shared/SwitchRow'
import { CURRENCIES } from '../../shared/currencies'
import {
  loadCurrency,
  loadExtraGlobeDataLayers,
  saveCurrency,
  saveExtraGlobeDataLayers,
  type CountryIcon,
} from '../../shared/settings'
import {
  INFO_QUESTION_IDS,
  QUESTION_IDS,
  isInfoQuestion,
  type QuestionId,
} from '../flashcards/deck'
import { TutorialNote } from '../tutorial/TutorialNote'
import { ConfirmMessage } from './ConfirmMessage'
// The main menu's centred column layout, with the cards and switches shared
// with Custom Practice.
import '../menu/MainMenu.css'
import '../../shared/OptionsPage.css'
import './SettingsMenu.css'

const LABELS: Record<QuestionId, string> = {
  globe: 'Location',
  flag: 'Flag',
  area: 'Area',
  population: 'Population',
  ihdi: 'IHDI',
  capital: 'Capital',
  history: 'History',
  people: 'People',
  economy: 'Economy',
  // Shortened to fit on one line beside its switch.
  internationalRelations: 'Int. Relations',
}

// The question types that aren't info questions, listed under "Fundamentals".
const FACT_QUESTION_IDS = QUESTION_IDS.filter((id) => !isInfoQuestion(id))

const ICON_LABELS: { icon: CountryIcon; label: string }[] = [
  { icon: 'outline', label: 'Outline' },
  { icon: 'flag', label: 'Flag' },
]

type SettingsMenuProps = {
  // The question types currently learned, shown ticked.
  learnedQuestionIds: QuestionId[]
  // The picture currently shown for each country in the Passport, shown chosen.
  countryIcon: CountryIcon
  onBack: () => void
  // Called on every change with the ticked question types, in the order of
  // QUESTION_IDS, and the chosen country icon, to save them.
  onSave: (questionIds: QuestionId[], countryIcon: CountryIcon) => void
  // Opens the Passport editor, once the user has confirmed.
  onEditPassport: () => void
  // Closes Settings and starts the tutorial again.
  onReplayTutorial: () => void
  // Opens the Credits screen.
  onOpenCredits: () => void
  // Given when shown as a step of the tutorial: this note, with a Next button
  // that calls onTutorialNext, is shown below the title, and the back button
  // and the buttons below the choices are left out.
  tutorialNote?: string
  onTutorialNext?: () => void
}

// Lets the user choose which information to learn, whether the Passport
// shows each country's outline or flag, the currency incomes are shown in, and
// whether the globe shows extra data layers (left out of the tutorial).
// Every change is saved straight away.
// At least one box stays ticked: the last ticked one is disabled. Below,
// "Manually edit Passport" asks "Are you sure?" before opening the Passport
// editor, "Replay tutorial" starts the tutorial again, and "Credits" opens the
// Credits screen. The settings are
// grouped into cards under small headings; each question type's checkbox is
// drawn as a switch.
export function SettingsMenu({
  learnedQuestionIds,
  countryIcon,
  onBack,
  onSave,
  onEditPassport,
  onReplayTutorial,
  onOpenCredits,
  tutorialNote,
  onTutorialNext,
}: SettingsMenuProps) {
  const [isConfirmingEdit, setIsConfirmingEdit] = useState(false)
  // Kept here rather than in App, as only the IHDI breakdown shows it, and it
  // reads the saved choice itself.
  const [currencyCode, setCurrencyCode] = useState(() => loadCurrency().code)

  function changeCurrency(code: string) {
    saveCurrency(code)
    setCurrencyCode(code)
  }

  // Kept here, like the currency, as GlobeSettings reads the saved choice itself.
  const [isShowingExtraGlobeDataLayers, setIsShowingExtraGlobeDataLayers] =
    useState(loadExtraGlobeDataLayers)
  // Turning the extra data layers on says where to find them. The popup has no
  // history entry, so back leaves the Settings screen with it.
  const [isShowingExtraLayersNotice, setIsShowingExtraLayersNotice] = useState(false)

  function toggleExtraGlobeDataLayers() {
    saveExtraGlobeDataLayers(!isShowingExtraGlobeDataLayers)
    setIsShowingExtraGlobeDataLayers(!isShowingExtraGlobeDataLayers)
    if (!isShowingExtraGlobeDataLayers) setIsShowingExtraLayersNotice(true)
  }

  function toggle(id: QuestionId) {
    const isTicked = learnedQuestionIds.includes(id)
    const ticked = QUESTION_IDS.filter((other) =>
      other === id ? !isTicked : learnedQuestionIds.includes(other),
    )
    onSave(ticked, countryIcon)
  }

  // The switch row for one question type.
  function questionSwitch(id: QuestionId) {
    return (
      <SwitchRow
        key={id}
        label={LABELS[id]}
        checked={learnedQuestionIds.includes(id)}
        // The last ticked box can't be unticked, so something is always learned.
        disabled={learnedQuestionIds.length === 1 && learnedQuestionIds[0] === id}
        onChange={() => toggle(id)}
      />
    )
  }

  return (
    <main className="main-menu options-page">
      {tutorialNote === undefined && <BackButton onClick={onBack} />}
      <h1 className="options-page__title">Settings</h1>
      {tutorialNote !== undefined && (
        <TutorialNote text={tutorialNote} buttonLabel="Next" onButtonClick={onTutorialNext} />
      )}
      <section className="options-page__section">
        <h2 className="options-page__heading">Information I want to learn</h2>
        <div className="options-page__card">
          <fieldset className="options-page__group">
            <legend className="options-page__group-label">Fundamentals</legend>
            {FACT_QUESTION_IDS.map(questionSwitch)}
          </fieldset>
          <fieldset className="options-page__group">
            <legend className="options-page__group-label">Textual info</legend>
            {INFO_QUESTION_IDS.map(questionSwitch)}
          </fieldset>
        </div>
      </section>
      <section className="options-page__section">
        <h2 className="options-page__heading">Passport</h2>
        <div className="options-page__card">
          <div className="options-page__row settings__icon-choice">
            <span id="country-icon-label">Main icon for countries</span>
            {/* Two joined buttons; the chosen one is highlighted. */}
            <div className="settings__toggle" role="group" aria-labelledby="country-icon-label">
              {ICON_LABELS.map(({ icon, label }) => (
                <button
                  key={icon}
                  className={
                    icon === countryIcon
                      ? 'settings__toggle-option settings__toggle-option--chosen'
                      : 'settings__toggle-option'
                  }
                  aria-pressed={icon === countryIcon}
                  onClick={() => onSave(learnedQuestionIds, icon)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {tutorialNote === undefined &&
            (isConfirmingEdit ? (
              <div className="options-page__row">
                <ConfirmMessage
                  message="Are you sure? Removing a country from your Passport deletes all its progress."
                  confirmLabel="Continue"
                  onConfirm={onEditPassport}
                  onCancel={() => setIsConfirmingEdit(false)}
                />
              </div>
            ) : (
              <button
                className="options-page__row settings__action arrow-button"
                onClick={() => setIsConfirmingEdit(true)}
              >
                Manually edit Passport
              </button>
            ))}
        </div>
      </section>
      <section className="options-page__section">
        <h2 className="options-page__heading">Units</h2>
        <div className="options-page__card">
          <label className="options-page__row settings__currency-choice">
            Currency
            <select value={currencyCode} onChange={(event) => changeCurrency(event.target.value)}>
              {CURRENCIES.map((currency) => (
                <option key={currency.code} value={currency.code}>
                  {`${currency.name} (${currency.code})`}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>
      {tutorialNote === undefined && (
        <>
          <section className="options-page__section">
            <h2 className="options-page__heading">Advanced</h2>
            <div className="options-page__card">
              <SwitchRow
                label="Globe: show extra data layers"
                checked={isShowingExtraGlobeDataLayers}
                onChange={toggleExtraGlobeDataLayers}
              />
            </div>
          </section>
          <section className="options-page__section">
            <h2 className="options-page__heading">Help</h2>
            <div className="options-page__card">
              <button
                className="options-page__row settings__action arrow-button"
                onClick={onReplayTutorial}
              >
                Replay tutorial
              </button>
            </div>
          </section>
          <section className="options-page__section">
            <h2 className="options-page__heading">About</h2>
            <div className="options-page__card">
              <button
                className="options-page__row settings__action arrow-button"
                onClick={onOpenCredits}
              >
                Credits
              </button>
            </div>
          </section>
        </>
      )}
      {isShowingExtraLayersNotice && (
        <Popup
          title="Enabled"
          buttons={[{ label: 'Close', onClick: () => setIsShowingExtraLayersNotice(false) }]}
          onDismiss={() => setIsShowingExtraLayersNotice(false)}
        >
          <p className="popup__text">
            On the Globe page, open Extra Data Layer options by tapping the gear icon.
          </p>
        </Popup>
      )}
    </main>
  )
}
