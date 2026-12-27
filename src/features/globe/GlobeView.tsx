import { useEffect, useRef, useState } from 'react'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { BackButton } from '../../shared/BackButton'
import { QUESTION_IDS } from '../flashcards/deck'
import { useIsZoomShown } from '../dev/zoomDisplay'
import {
  ALL_GROUP_IDS,
  COUNTRY_SHAPES,
  createCountryMap,
  findTappedCountryIndex,
  flyToCountry,
  flyToGroup,
  groupIdOfCountry,
  resumeHoverHighlight,
  setGroupFeatureState,
  setGroupTintShown,
  setIhdiShown,
  setImageryDimmed,
  setAreaHeatmapShown,
  setPopulationHeatmapShown,
  setHeatmapsRounded,
  setPopulationShown,
  setReligionsShown,
  stopHoverHighlight,
} from './countryMap'
import { CountryInfoPanel } from './CountryInfoPanel'
import { CountrySearch } from './CountrySearch'
import { WIDE_SCREEN_MIN_PX } from './focusZoom'
import { latitudeZoomOut } from './latitudeZoom'
import { GlobeSettings } from './GlobeSettings'
import { loadExtraGlobeDataLayers } from '../../shared/settings'
import { RegionInfoPanel } from './RegionInfoPanel'
import { searchPlacesFromShapes } from './countryNameSearch'
import './GlobeView.css'

// The open info panel has its own browser history entry (on top of the globe
// screen's), so back closes the panel before leaving the globe.
function isPanelOpenInHistory(): boolean {
  return history.state?.panelOpen === true
}

// With Regions on (in the globe settings), every country is tinted in its
// region's (country group's) colour, and hovering, tapping, or searching for a
// country highlights and selects its whole region instead. A selected region
// gets its own info panel, which also uses the panel's history entry.

// When a country is selected the globe turns to centre its main landmass in
// the space not covered by the back button and info panel, and zooms to a
// level set by the country's width and the screen width (focusZoom.ts). On wide
// screens, where the panel only covers the bottom left, that space is
// everything to the right of the panel (counted as half as wide as it is, see
// selectionShiftPx), and the country sits halfway down the screen. The padding is in pixels.
const FOCUS_PADDING = 24
const FOCUS_TOP_PADDING = 72
const FOCUS_DURATION_MS = 1200
// The panel's bottom margin, plus a gap above it.
const PANEL_BOTTOM_MARGIN = 16
// On phones the globe's resting centre sits this fraction of the screen
// height above the middle, so less of it is under an open info panel.
// The other globes stay centred.
const PHONE_GLOBE_RAISE = 0.05
// On wide screens the selection is moved right of the middle partly by sliding
// the whole globe and partly by turning it. This is the share done by sliding:
// 1 only slides the globe, and 0 only turns it.
const SLIDE_SHARE = 0.5

function isWideScreen(map: MapLibreMap): boolean {
  return map.getContainer().clientWidth >= WIDE_SCREEN_MIN_PX
}

// How far right of the middle of the screen the selection goes, in pixels: to
// the middle of the space to the right of the panel on wide screens (0 on
// phones, or with no panel open). The panel is counted as half as wide as it
// is, by choice, so the selection isn't pushed as far to the right.
function selectionShiftPx(map: MapLibreMap, panel: HTMLElement | null): number {
  if (!isWideScreen(map) || panel === null) return 0
  return (panel.offsetLeft + panel.offsetWidth / 2) / 2
}

// The part of selectionShiftPx done by turning the globe, in pixels.
function selectionTurnPx(map: MapLibreMap, panel: HTMLElement | null): number {
  return selectionShiftPx(map, panel) * (1 - SLIDE_SHARE)
}

// The map padding that puts the globe's centre where it belongs: a little
// above the middle on phones, and slid right by its share of selectionShiftPx
// on wide screens. Padding on one side moves the centre the other way by half
// its size.
function globePadding(map: MapLibreMap, panel: HTMLElement | null) {
  if (isWideScreen(map)) {
    const slidePx = selectionShiftPx(map, panel) * SLIDE_SHARE
    return { top: 0, bottom: 0, left: 2 * slidePx, right: 0 }
  }
  const raisePx = map.getContainer().clientHeight * PHONE_GLOBE_RAISE
  return { top: 0, bottom: 2 * raisePx, left: 0, right: 0 }
}

// The map's zoom level as it would be at the equator, so the same number means
// the same size of globe at any latitude (see latitudeZoom.ts). The zoom shown
// by the dev menu's switch is lower than this away from the equator.
function equatorZoom(map: MapLibreMap): number {
  return map.getZoom() + latitudeZoomOut(map.getCenter().lat)
}

// Zooming out after closing the panel has slid the globe back to the middle by
// this zoom level (equatorZoom).
const SLID_BACK_ZOOM = 2.5

// Closer than this to the zoom where the slide ends counts as being there.
const SLIDE_END_TOLERANCE = 0.01

// Closing the panel on a wide screen leaves the globe where it slid to. Zooming
// out from oldZoom to newZoom (equatorZoom) then slides it back to the middle
// by the same proportion of the way to SLID_BACK_ZOOM. If the panel was closed
// further out than that (e.g. a large region), the slide ends when fully zoomed
// out instead.
function slideGlobeBack(map: MapLibreMap, oldZoom: number, newZoom: number) {
  const padding = map.getPadding()
  // MapLibre's minimum zoom is given for the equator (see zoomLimits.ts).
  const endZoom = oldZoom > SLID_BACK_ZOOM ? SLID_BACK_ZOOM : map.getMinZoom()
  // Only wide screens have left padding. With no zooming out left to slide
  // during, the globe stays put rather than jumping.
  if (!padding.left || oldZoom - endZoom < SLIDE_END_TOLERANCE) return
  const left = padding.left * (Math.max(newZoom - endZoom, 0) / (oldZoom - endZoom))
  // Not map.setPadding, which would stop the zoom that is under way. This is
  // internal to MapLibre (its own setMaxZoom uses it), so check it still works
  // after updating MapLibre.
  map._camera.applyTransformChange((transform) => transform.setPadding({ ...padding, left }))
}

// Every country and territory on the map, for the search box.
const SEARCH_PLACES = searchPlacesFromShapes(COUNTRY_SHAPES)

type GlobeViewProps = {
  onBack: () => void
  // A country (e.g. "FRA") selected as the globe opens, when opened by a
  // flashcard's "See on Globe". Otherwise nothing is selected.
  initialCountryCode?: string
  // The back button's label, when it doesn't return to the main menu.
  backLabel?: string
}

export default function GlobeView({ onBack, initialCountryCode, backLabel }: GlobeViewProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const panelRef = useRef<HTMLElement>(null)
  // Index into COUNTRY_SHAPES, or null when no country is selected.
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  // The selected region's group id, or null. Only one of the selected country
  // and region is set at a time.
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null)
  const [isShowingRegions, setIsShowingRegions] = useState(false)
  // The same, for the map's event handlers, which are set up only once.
  const isShowingRegionsRef = useRef(false)
  // The Population switch only changes how the map looks, so tapping and search work
  // the same with it on, and it can be on along with Regions.
  const [isShowingPopulation, setIsShowingPopulation] = useState(false)
  // The same goes for the IHDI, population, area, and religion colours, but
  // only one of them and Regions can be on at once (turnOffOtherFills), as
  // their fills would blend into colours that mean neither.
  const [isShowingIhdi, setIsShowingIhdi] = useState(false)
  const [isShowingPopulationHeatmap, setIsShowingPopulationHeatmap] = useState(false)
  const [isShowingAreaHeatmap, setIsShowingAreaHeatmap] = useState(false)
  const [isShowingReligions, setIsShowingReligions] = useState(false)
  // Whether the heatmaps' colours are flat by range, as the map starts, or
  // smooth. Can be flipped with none on. Without Settings' Advanced option the
  // Round to Ranges switch isn't shown, and the IHDI, the only heatmap then,
  // is smooth.
  const [isRoundingHeatmaps, setIsRoundingHeatmaps] = useState(loadExtraGlobeDataLayers)
  // Whether the imagery is dimmed on the map now (see the effect below).
  const isImageryDimmedRef = useRef(false)
  // The region under the pointer while Regions is on. Kept outside React
  // state: hover changes often and only affects the map.
  const hoveredGroupIdRef = useRef<string | null>(null)
  // Starts the flight to the selected country or region again, while that
  // flight is under way; null once it ends. See updateGlobePadding.
  const flightToSelectionRef = useRef<(() => void) | null>(null)
  // The map's current zoom level, shown for debugging on the dev server only,
  // while the dev menu's switch is on.
  const [zoom, setZoom] = useState<number | null>(null)
  const isZoomShown = useIsZoomShown()

  // Opening the panel adds its history entry; tapping another country (or
  // region) while it's open just swaps what the panel shows.
  function openPanelInHistory() {
    if (!isPanelOpenInHistory()) {
      history.pushState({ ...history.state, panelOpen: true }, '')
    }
  }

  function selectCountry(index: number) {
    openPanelInHistory()
    setSelectedGroupId(null)
    setSelectedIndex(index)
  }

  function selectRegion(groupId: string) {
    openPanelInHistory()
    setSelectedIndex(null)
    setSelectedGroupId(groupId)
  }

  // A tapped or searched-for country selects itself, or its region while
  // Regions is on. Map areas outside the 197 have no region, so with
  // Regions on they close the panel when tapped and do nothing when searched for.
  function selectCountryOrRegion(index: number, isTap: boolean) {
    if (!isShowingRegionsRef.current) {
      selectCountry(index)
      return
    }
    const groupId = groupIdOfCountry(index)
    if (groupId !== null) selectRegion(groupId)
    else if (isTap) closePanel()
  }

  // Highlights the whole region under the pointer, while Regions is on.
  function setHoveredGroup(groupId: string | null) {
    const map = mapRef.current
    if (map === null) return
    const hoveredId = hoveredGroupIdRef.current
    if (hoveredId !== null) setGroupFeatureState(map, hoveredId, { groupHovered: false })
    if (groupId !== null) setGroupFeatureState(map, groupId, { groupHovered: true })
    hoveredGroupIdRef.current = groupId
    map.getCanvas().style.cursor = groupId === null ? '' : 'pointer'
  }

  // Switches the map between highlighting countries and regions.
  function setRegionsShown(shown: boolean) {
    setIsShowingRegions(shown)
    isShowingRegionsRef.current = shown
    const map = mapRef.current
    if (map === null) return
    setGroupTintShown(map, shown)
    setHoveredGroup(null)
    if (shown) stopHoverHighlight(map)
    else resumeHoverHighlight(map)
  }

  // Flipping the switch keeps what it can of the selection: a selected
  // country becomes its region, but a selected region has no single country
  // to go back to, so its panel closes.
  function changeShowRegions(shown: boolean) {
    if (shown) turnOffOtherFills('regions')
    setRegionsShown(shown)
    if (shown && selectedIndex !== null) {
      const groupId = groupIdOfCountry(selectedIndex)
      if (groupId === null) closePanel()
      else selectRegion(groupId)
    } else if (!shown && selectedGroupId !== null) {
      closePanel()
    }
  }

  function changeShowPopulation(shown: boolean) {
    setIsShowingPopulation(shown)
    if (mapRef.current !== null) setPopulationShown(mapRef.current, shown)
  }

  // Turns off every coloured fill but the one being turned on. Regions goes
  // through changeShowRegions so an open region panel closes too.
  function turnOffOtherFills(kept: 'regions' | 'ihdi' | 'population' | 'area' | 'religions') {
    if (kept !== 'regions' && isShowingRegions) changeShowRegions(false)
    if (kept !== 'ihdi' && isShowingIhdi) changeShowIhdi(false)
    if (kept !== 'population' && isShowingPopulationHeatmap) changeShowPopulationHeatmap(false)
    if (kept !== 'area' && isShowingAreaHeatmap) changeShowAreaHeatmap(false)
    if (kept !== 'religions' && isShowingReligions) changeShowReligions(false)
  }

  function changeShowIhdi(shown: boolean) {
    if (shown) turnOffOtherFills('ihdi')
    setIsShowingIhdi(shown)
    if (mapRef.current !== null) setIhdiShown(mapRef.current, shown)
  }

  function changeShowPopulationHeatmap(shown: boolean) {
    if (shown) turnOffOtherFills('population')
    setIsShowingPopulationHeatmap(shown)
    if (mapRef.current !== null) setPopulationHeatmapShown(mapRef.current, shown)
  }

  function changeRoundHeatmaps(rounded: boolean) {
    setIsRoundingHeatmaps(rounded)
    if (mapRef.current !== null) setHeatmapsRounded(mapRef.current, rounded)
  }

  function changeShowAreaHeatmap(shown: boolean) {
    if (shown) turnOffOtherFills('area')
    setIsShowingAreaHeatmap(shown)
    if (mapRef.current !== null) setAreaHeatmapShown(mapRef.current, shown)
  }

  function changeShowReligions(shown: boolean) {
    if (shown) turnOffOtherFills('religions')
    setIsShowingReligions(shown)
    if (mapRef.current !== null) setReligionsShown(mapRef.current, shown)
  }

  // The imagery and ocean are dimmed while any data layer is on, so the layer
  // stands out. Only a change is applied, so nothing is set on the map before
  // a switch is flipped, when its style may still be loading.
  const isAnyDataLayerShown =
    isShowingRegions ||
    isShowingPopulation ||
    isShowingIhdi ||
    isShowingPopulationHeatmap ||
    isShowingAreaHeatmap ||
    isShowingReligions
  useEffect(() => {
    const map = mapRef.current
    if (map === null || isAnyDataLayerShown === isImageryDimmedRef.current) return
    setImageryDimmed(map, isAnyDataLayerShown)
    isImageryDimmedRef.current = isAnyDataLayerShown
  }, [isAnyDataLayerShown])

  // Clicking a country's name in a region's panel turns Regions off and
  // selects that country, keeping the panel's history entry.
  function selectCountryFromRegion(index: number) {
    setRegionsShown(false)
    selectCountry(index)
  }

  // Clicking a country's name in the info panel (a territory's subtitle or a
  // paragraph) works like tapping it on the globe, as does choosing a place in
  // the search box.
  function selectCountryByCode(isoAlpha3: string) {
    const index = COUNTRY_SHAPES.findIndex((shape) => shape.isoAlpha3 === isoAlpha3)
    if (index !== -1) selectCountry(index)
  }

  // Going back fires 'popstate', which clears the selection (below).
  function closePanel() {
    if (isPanelOpenInHistory()) history.back()
  }

  // With the panel open, its history entry is skipped too.
  function goToMenu() {
    if (isPanelOpenInHistory()) history.go(-2)
    else onBack()
  }

  // Back (browser or Android) from the panel's entry closes the panel.
  useEffect(() => {
    const closePanelIfLeft = () => {
      if (!isPanelOpenInHistory()) {
        setSelectedIndex(null)
        setSelectedGroupId(null)
      }
    }
    window.addEventListener('popstate', closePanelIfLeft)
    return () => window.removeEventListener('popstate', closePanelIfLeft)
  }, [])

  // Create the map once, when the component mounts.
  useEffect(() => {
    const container = containerRef.current
    if (container === null) return

    // Every region can be tinted, but the tint starts hidden (Regions
    // starts off).
    const map = createCountryMap(container, ALL_GROUP_IDS, false)
    mapRef.current = map
    // The map starts rounded, and can only be recoloured once its style has
    // loaded. Read once, like the setting itself.
    if (!isRoundingHeatmaps) map.once('load', () => setHeatmapsRounded(map, false))

    // Set again when the screen is resized (e.g. a phone turned sideways, or its
    // keyboard closing after a search). setPadding stops any animation, so a
    // flight to the selection that was under way is started again.
    function updateGlobePadding() {
      const interruptedFlight = flightToSelectionRef.current
      map.setPadding(globePadding(map, panelRef.current))
      interruptedFlight?.()
    }
    updateGlobePadding()
    map.on('resize', updateGlobePadding)
    // Any movement ending (finished, stopped, or interrupted by a drag) ends
    // the flight to the selection.
    map.on('moveend', () => {
      flightToSelectionRef.current = null
    })

    let lastZoom = equatorZoom(map)
    map.on('zoom', () => {
      const newZoom = equatorZoom(map)
      // Not during a flight to a selection, which sets the padding itself.
      const isPanelClosed = panelRef.current === null
      if (isPanelClosed && flightToSelectionRef.current === null && newZoom < lastZoom) {
        slideGlobeBack(map, lastZoom, newZoom)
      }
      lastZoom = newZoom
    })

    // Tapping a country selects it (or its region); tapping the ocean closes
    // the info panel.
    map.on('click', (event) => {
      const index = findTappedCountryIndex(map, event.point)
      if (index === null) closePanel()
      else selectCountryOrRegion(index, true)
    })

    // Mouse events only come from devices that can hover. Single countries
    // are highlighted by createCountryMap, so this only handles regions.
    map.on('mousemove', (event) => {
      if (!isShowingRegionsRef.current) return
      const index = findTappedCountryIndex(map, event.point)
      const groupId = index === null ? null : groupIdOfCountry(index)
      if (groupId !== hoveredGroupIdRef.current) setHoveredGroup(groupId)
    })
    map.on('mouseout', () => {
      if (isShowingRegionsRef.current) setHoveredGroup(null)
    })

    // Selected as if tapped, once the country outlines exist.
    if (initialCountryCode !== undefined) {
      map.once('load', () => selectCountryByCode(initialCountryCode))
    }

    if (import.meta.env.DEV) {
      setZoom(map.getZoom())
      map.on('zoom', () => setZoom(map.getZoom()))
    }

    return () => {
      map.remove()
      mapRef.current = null
      hoveredGroupIdRef.current = null
    }
    // The map is set up once, so initialCountryCode is only read when it is
    // created, by design: a change to it shouldn't rebuild the map.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Highlight the selected country, and un-highlight it when the selection changes.
  useEffect(() => {
    if (selectedIndex === null) return
    mapRef.current?.setFeatureState({ source: 'countries', id: selectedIndex }, { selected: true })

    return () => {
      // The map may already be removed if the whole view is unmounting.
      mapRef.current?.setFeatureState(
        { source: 'countries', id: selectedIndex },
        { selected: false },
      )
    }
  }, [selectedIndex])

  // On phones, the space at the bottom of the map taken by the open panel, in pixels. The
  // panel must already be on screen, so it can be measured.
  function panelBottomPadding(map: MapLibreMap): number {
    const mapHeight = map.getContainer().clientHeight
    const panel = panelRef.current
    let panelHeight = panel?.offsetHeight ?? 0
    // The flag sits just above the panel, outside it, so add the space it takes.
    const flag = panel?.querySelector('.country-info-panel__flag')
    if (panel && flag) {
      panelHeight += panel.getBoundingClientRect().top - flag.getBoundingClientRect().top
    }
    // On a short screen the panel could leave no room, so it gets at most 40%.
    return Math.min(panelHeight + PANEL_BOTTOM_MARGIN + FOCUS_PADDING, mapHeight * 0.4)
  }

  // Turn and zoom the globe to the selected country.
  useEffect(() => {
    const map = mapRef.current
    if (selectedIndex === null || map === null) return
    const country = selectedIndex
    function fly() {
      if (map === null) return
      const isWide = isWideScreen(map)
      flyToCountry(
        map,
        country,
        isWide ? 0 : FOCUS_TOP_PADDING,
        isWide ? 0 : panelBottomPadding(map),
        FOCUS_DURATION_MS,
        globePadding(map, panelRef.current),
        selectionTurnPx(map, panelRef.current),
      )
      // Not if it finished at once (as with reduced motion).
      if (map.isMoving()) flightToSelectionRef.current = fly
    }
    fly()
  }, [selectedIndex])

  // Highlight the selected region, un-highlight it when the selection changes,
  // and fly to it.
  useEffect(() => {
    const map = mapRef.current
    if (selectedGroupId === null || map === null) return
    setGroupFeatureState(map, selectedGroupId, { groupSelected: true })
    const groupId = selectedGroupId
    function fly() {
      if (map === null) return
      flyToGroup(
        map,
        groupId,
        FOCUS_TOP_PADDING,
        // The same as the top on wide screens, so the region is halfway down.
        isWideScreen(map) ? FOCUS_TOP_PADDING : panelBottomPadding(map),
        // Turning the globe moves the region right after it is fitted, so the
        // fit leaves room for that.
        FOCUS_PADDING + selectionTurnPx(map, panelRef.current),
        FOCUS_DURATION_MS,
        globePadding(map, panelRef.current),
        selectionTurnPx(map, panelRef.current),
      )
      // Not if it finished at once (as with reduced motion).
      if (map.isMoving()) flightToSelectionRef.current = fly
    }
    fly()

    return () => {
      // The map may already be removed if the whole view is unmounting.
      if (mapRef.current !== null) {
        setGroupFeatureState(mapRef.current, selectedGroupId, { groupSelected: false })
      }
    }
  }, [selectedGroupId])

  const selectedCountry = selectedIndex === null ? null : COUNTRY_SHAPES[selectedIndex]

  return (
    <div className="globe-view">
      <div className="globe-view__canvas" ref={containerRef} />
      <BackButton onClick={goToMenu} label={backLabel} />
      <GlobeSettings
        isShowingRegions={isShowingRegions}
        onShowRegionsChange={changeShowRegions}
        isShowingPopulation={isShowingPopulation}
        onShowPopulationChange={changeShowPopulation}
        isShowingReligions={isShowingReligions}
        onShowReligionsChange={changeShowReligions}
        isShowingIhdi={isShowingIhdi}
        onShowIhdiChange={changeShowIhdi}
        isShowingPopulationHeatmap={isShowingPopulationHeatmap}
        onShowPopulationHeatmapChange={changeShowPopulationHeatmap}
        isShowingAreaHeatmap={isShowingAreaHeatmap}
        onShowAreaHeatmapChange={changeShowAreaHeatmap}
        isRoundingHeatmaps={isRoundingHeatmaps}
        onRoundHeatmapsChange={changeRoundHeatmaps}
      />
      <CountrySearch
        places={SEARCH_PLACES}
        onSelect={(index) => selectCountryOrRegion(index, false)}
        isBesideLongBackButton={backLabel !== undefined}
      />
      {selectedCountry !== null && (
        <CountryInfoPanel
          country={selectedCountry}
          // The globe is for exploring, so it shows every fact and paragraph,
          // whatever is learned in Settings.
          learnedQuestionIds={QUESTION_IDS}
          onClose={closePanel}
          onSelectCountry={selectCountryByCode}
          showCountryInfo
          ref={panelRef}
        />
      )}
      {selectedGroupId !== null && (
        <RegionInfoPanel
          groupId={selectedGroupId}
          onClose={closePanel}
          onSelectCountry={selectCountryFromRegion}
          ref={panelRef}
        />
      )}
      {isZoomShown && zoom !== null && (
        <div className="globe-view__zoom">Zoom {zoom.toFixed(2)}</div>
      )}
    </div>
  )
}
