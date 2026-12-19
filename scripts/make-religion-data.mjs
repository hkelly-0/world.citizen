// Builds src/data/religions.json: the share of each country's people in
// Pew Research Center's seven religious groups in 2020, keyed by ISO alpha-3
// code. The globe's Religions fill stripes each country by its larger groups,
// with widths following their shares (src/features/globe/religions.ts).
// Run once from the project root; the generated file is bundled with the app.
//
// Pew only covers countries with at least 100,000 people in 2010 or 2020, so
// a few small countries (e.g. Vatican City, Tuvalu) have null.
//
// Needs this source file, saved in the folder given as the first argument. It
// is in the dataset's download, which needs a free Pew Research Center account:
//   pew-religion-percentages.csv   Pew Research Center, Global Religious
//                                  Futures Dataset: Estimates and Projections
//                                  for 2010-2070 (2026), the "(Percentages).csv"
//                                  file, renamed
//     https://www.pewresearch.org/dataset/global-religious-futures-dataset-estimates-and-projections-for-2010-2070/
//
// Usage: node scripts/make-religion-data.mjs <source-folder>
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import isoCountries from 'i18n-iso-countries'

const OUTPUT = 'src/data/religions.json'
const COUNTRIES = 'src/data/countries.json'
const SOURCE_FILE = 'pew-religion-percentages.csv'

// Figures for 2010 and 2020 are Pew's estimates from censuses and surveys;
// later years are projections.
const YEAR = 2020

// Pew's columns, and the names used for them in the output.
const GROUPS = {
  Christians: 'christians',
  Muslims: 'muslims',
  Religiously_unaffiliated: 'unaffiliated',
  Hindus: 'hindus',
  Buddhists: 'buddhists',
  Jews: 'jews',
  Other_religions: 'otherReligions',
}

// Pew's rows are countries (Level 1), regions (2), and the world (3).
const COUNTRY_LEVEL = '1'

// Kosovo has no ISO code. Pew gives it 412, as the UN population data does;
// we use XKX (see CODES in scripts/make-country-data.mjs).
const CODES = { 412: 'XKX' }

const sources = process.argv[2]
if (!sources) {
  console.error('Usage: node scripts/make-religion-data.mjs <source-folder>')
  process.exit(1)
}

// Pew's file starts with a byte order mark, has Windows line endings, and has
// no quoted fields, so a plain split works.
const lines = readFileSync(join(sources, SOURCE_FILE), 'utf8')
  .replace(/^﻿/, '')
  .split(/\r?\n/)
  .filter((line) => line !== '')
const header = lines[0].split(',')
const rows = lines.slice(1).map((line) => {
  const fields = line.split(',')
  return Object.fromEntries(header.map((name, i) => [name, fields[i]]))
})

const countryCodes = Object.keys(JSON.parse(readFileSync(COUNTRIES, 'utf8'))).sort()

// Each country's percentages by group, rounded to one decimal place.
const sharesByCountry = {}
for (const row of rows) {
  if (Number(row.Year) !== YEAR || row.Level !== COUNTRY_LEVEL) continue
  const code =
    CODES[row.Countrycode] ?? isoCountries.numericToAlpha3(row.Countrycode.padStart(3, '0'))
  if (!countryCodes.includes(code)) continue
  const shares = {}
  for (const [column, name] of Object.entries(GROUPS)) {
    shares[name] = Math.round(Number(row[column]) * 10) / 10
  }
  sharesByCountry[code] = shares
}

const religions = {}
const missing = []
for (const code of countryCodes) {
  religions[code] = sharesByCountry[code] ?? null
  if (!sharesByCountry[code]) missing.push(code)
}

writeFileSync(OUTPUT, JSON.stringify(religions, null, 2) + '\n')
console.log(`Wrote ${OUTPUT}: ${countryCodes.length - missing.length} countries`)
console.log(`No figures (under Pew's population threshold): ${missing.join(', ')}`)
