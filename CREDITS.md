# Credits

world.citizen is built on the work below. Each item keeps its own licence, whatever the licence status of the rest of this repo.

## Country data

`src/data/countries.json`, `src/data/territories.json`, `src/data/currencies.json`, and `src/data/religions.json` combine these sources:

- **Names, native names, capitals, area, and currencies:** [mledoze/countries](https://github.com/mledoze/countries). Contains information from mledoze/countries, which is made available here under the [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Changes: only the 197 countries and the areas of the territories on the globe are kept, and a few missing second capitals are added (`EXTRA_CAPITALS` in `scripts/make-country-data.mjs`). This data stays available under the ODbL, and the rest of this repo's licence status doesn't restrict it.
- **Population:** United Nations, Department of Economic and Social Affairs, Population Division (2024), [World Population Prospects 2024](https://population.un.org/wpp/), used under [CC BY 3.0 IGO](https://creativecommons.org/licenses/by/3.0/igo/). Changes: uses the 2025 medium-variant projection, shown rounded and as named ranges.
- **Territories the sources above leave out:** figures from national statistics offices and censuses, each source listed in `src/data/territoryFiguresByHand.json`.
- **HDI and IHDI:** United Nations Development Programme, [Human Development Report 2025](https://hdr.undp.org/), used under [CC BY 3.0 IGO](https://creativecommons.org/licenses/by/3.0/igo/). Changes: uses each country's latest year, shown rounded and as named ranges. `ihdiEstimate` is this project's own estimate from the country's other UNDP figures and those of similar countries, not a UNDP figure, and the UNDP doesn't endorse this project.
- **Kosovo's HDI:** Global Data Lab, [Subnational Human Development Index (v10.2)](https://globaldatalab.org/shdi/), Radboud University, as the UNDP doesn't list Kosovo. Changes: uses Kosovo's national total for 2023 (`HDI_BY_HAND` in `scripts/make-country-data.mjs`); its IHDI is this project's estimate from that HDI.
- **Taiwan's HDI:** Directorate-General of Budget, Accounting and Statistics (DGBAS), [Human Development Index (HDI)](https://data.gov.tw/dataset/25711), as the UNDP doesn't list Taiwan. Changes: uses the 2023 value (`HDI_BY_HAND` in `scripts/make-country-data.mjs`); its IHDI is this project's estimate from that HDI.

- **Median income (IHDI breakdown):** World Bank, [Poverty and Inequality Platform](https://pip.worldbank.org/) (release `PIP_RELEASE` in `scripts/make-country-data.mjs`), used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: uses the 2024 national median of household income or spending per person, turned from per day into per year and brought to recent US prices by the US consumer price index. Values marked as estimated are the World Bank's model estimates for countries with no survey.
- **Currency conversion:** World Bank, World Development Indicators, [PPP conversion factor, GDP](https://data.worldbank.org/indicator/PA.NUS.PPP) and [GDP, PPP](https://data.worldbank.org/indicator/NY.GDP.MKTP.PP.CD), used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: uses each currency's latest year, leaves out factors older than `OLDEST_FACTOR_YEAR`, and gives monetary unions their members' GDP-weighted average (`scripts/make-currencies.mjs`).
- **Religions:** Hackett, Stonawski, Tong, Kramer, Shi, and Zanetti (2026), [Religious Composition by Country, 2010-2070](https://www.pewresearch.org/religion/feature/religious-composition-by-country-2010-2070/), Pew Research Center, from its Global Religious Futures Dataset, used under Pew's [terms of use](https://www.pewresearch.org/about/terms-and-conditions/). Changes: uses the 2020 estimates, rounded to one decimal place; countries Pew leaves out (under 100,000 people) have none. Pew Research Center bears no responsibility for the analyses or interpretations of the data presented here.

The UN and UNDP sources don't endorse this project either, and its data may not reflect their latest updates.

## Maps and imagery

- **Country borders:** [Natural Earth](https://www.naturalearthdata.com/) 4.1.0 (public domain), by way of [world-atlas](https://github.com/topojson/world-atlas) (ISC licence, copyright 2013-2019 Michael Bostock). Made with Natural Earth. Changes: the Morocco–Western Sahara border is moved to 27°40'N.
- **Satellite imagery:** Blue Marble: Next Generation, June 2004, by Reto Stöckli, [NASA Earth Observatory](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/). Cut into map tiles for this app. NASA doesn't endorse this project.
- **Population lights:** Schiavina, Freire, Carioli, and MacManus (2023), [GHS-POP R2023A](https://doi.org/10.2905/2FF68A52-5B5B-4A22-8F40-C41DA8332CFE), European Commission, Joint Research Centre, used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: the 2025 grid at 30 arcseconds is drawn as randomly placed dots of light and cut into map tiles. The European Commission doesn't endorse this project.
- **Flags:** [hampusborgos/country-flags](https://github.com/hampusborgos/country-flags), described by that project as public domain and sourced from Wikimedia Commons. National flags can have other legal restrictions on how they're used.

## Fonts

- **[Roboto Mono](https://github.com/googlefonts/RobotoMono):** Copyright 2015 The Roboto Mono Project Authors. Licensed under the [SIL Open Font License 1.1](https://openfontlicense.org/). Used through [@fontsource/roboto-mono](https://github.com/fontsource/font-files), and subset for `src/assets/fonts/roboto-mono-symbols.woff2`.
- **[JetBrains Mono](https://github.com/JetBrains/JetBrainsMono):** Copyright 2020 The JetBrains Mono Project Authors. Licensed under the [SIL Open Font License 1.1](https://openfontlicense.org/). Subset for `src/assets/fonts/jetbrains-mono-symbols.woff2`.

## Libraries

| Library                                                                        | Used for                | Licence      |
| ------------------------------------------------------------------------------ | ----------------------- | ------------ |
| [React](https://react.dev/)                                                    | User interface          | MIT          |
| [MapLibre GL JS](https://maplibre.org/)                                        | Globe and maps          | BSD-3-Clause |
| [Capacitor](https://capacitorjs.com/)                                          | Android app             | MIT          |
| [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs)                   | Spaced repetition       | MIT          |
| [d3-geo](https://github.com/d3/d3-geo)                                         | Geographic calculations | ISC          |
| [topojson-client](https://github.com/topojson/topojson-client)                 | Reading border data     | ISC          |
| [i18n-iso-countries](https://github.com/michaelwittig/node-i18n-iso-countries) | Country code conversion | MIT          |

Development tools are listed in `package.json`.

## Hand-written and AI-written content

The country groups, continents, alternative names, and territory descriptions in `src/data/` were written for this project. So was the text in `src/data/countryInfo/`, most of it drafted by [Claude](https://www.anthropic.com/claude), an AI model, as were the native capital names in `src/data/capitalNativeNames.json`. These may contain mistakes.
