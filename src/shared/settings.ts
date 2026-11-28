import { QUESTION_IDS, type QuestionId } from '../features/flashcards/deck'
import { currencyByCode, defaultCurrencyCode, type Currency } from './currencies'

// The information the user wants to learn, chosen in Settings and kept in the
// browser's localStorage, on this device only. Information left out isn't
// shown on the globe's info panel or asked on any flashcards.
const STORAGE_KEY = 'geography-app/learned-question-ids'

// Everything is learned until the user changes it. Always returns at least one
// question type, in the order of QUESTION_IDS.
export function loadLearnedQuestionIds(): QuestionId[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === null) return QUESTION_IDS
    const savedIds = JSON.parse(saved) as QuestionId[]
    const learned = QUESTION_IDS.filter((id) => savedIds.includes(id))
    return learned.length === 0 ? QUESTION_IDS : learned
  } catch {
    // Storage can be blocked (e.g. some private browsing modes) or hold
    // unreadable data; learn everything rather than crash.
    return QUESTION_IDS
  }
}

export function saveLearnedQuestionIds(questionIds: QuestionId[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(questionIds))
  } catch {
    // If storage is unavailable, the settings last only until the page closes.
  }
}

// The picture shown for each country in the Passport: its outline (the
// satellite picture from scripts/make-country-images.mjs) or its flag. Chosen
// in Settings, whether or not the flag is learned.
export type CountryIcon = 'outline' | 'flag'
const COUNTRY_ICONS: CountryIcon[] = ['outline', 'flag']

const COUNTRY_ICON_STORAGE_KEY = 'geography-app/country-icon'

// The outline until the user changes it.
export function loadCountryIcon(): CountryIcon {
  try {
    const saved = localStorage.getItem(COUNTRY_ICON_STORAGE_KEY) as CountryIcon
    return COUNTRY_ICONS.includes(saved) ? saved : 'outline'
  } catch {
    // Storage can be blocked (e.g. some private browsing modes).
    return 'outline'
  }
}

export function saveCountryIcon(icon: CountryIcon): void {
  try {
    localStorage.setItem(COUNTRY_ICON_STORAGE_KEY, icon)
  } catch {
    // If storage is unavailable, the choice lasts only until the page closes.
  }
}

// The currency incomes are shown in (the IHDI breakdown's), chosen in
// Settings. Read straight from storage where it's shown, as nothing else needs
// it.
const CURRENCY_STORAGE_KEY = 'geography-app/currency'

// The device's region's currency until the user changes it. A saved currency
// that has since been left out of the list is treated as unsaved.
export function loadCurrency(): Currency {
  try {
    const saved = localStorage.getItem(CURRENCY_STORAGE_KEY)
    const savedCurrency = saved === null ? undefined : currencyByCode(saved)
    if (savedCurrency !== undefined) return savedCurrency
  } catch {
    // Storage can be blocked (e.g. some private browsing modes).
  }
  // Always in the list, as the fallback is.
  return currencyByCode(defaultCurrencyCode(navigator.language))!
}

export function saveCurrency(code: string): void {
  try {
    localStorage.setItem(CURRENCY_STORAGE_KEY, code)
  } catch {
    // If storage is unavailable, the choice lasts only until the page closes.
  }
}

// Whether the globe shows more data visualizations, chosen in Settings'
// Advanced section. Read straight from storage by GlobeSettings, which opens
// its switches in a popup when it's on.
const MORE_GLOBE_VISUALIZATIONS_STORAGE_KEY = 'geography-app/more-globe-visualizations'

// Off until the user turns it on.
export function loadMoreGlobeVisualizations(): boolean {
  try {
    return localStorage.getItem(MORE_GLOBE_VISUALIZATIONS_STORAGE_KEY) === 'true'
  } catch {
    // Storage can be blocked (e.g. some private browsing modes).
    return false
  }
}

export function saveMoreGlobeVisualizations(isEnabled: boolean): void {
  try {
    localStorage.setItem(MORE_GLOBE_VISUALIZATIONS_STORAGE_KEY, String(isEnabled))
  } catch {
    // If storage is unavailable, the choice lasts only until the page closes.
  }
}
