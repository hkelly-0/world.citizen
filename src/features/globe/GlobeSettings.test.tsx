import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { saveExtraGlobeDataLayers } from '../../shared/settings'
import { GlobeSettings } from './GlobeSettings'

function renderWithSwitchesOff() {
  render(
    <GlobeSettings
      isShowingRegions={false}
      onShowRegionsChange={() => {}}
      isShowingPopulation={false}
      onShowPopulationChange={() => {}}
      isShowingReligions={false}
      onShowReligionsChange={() => {}}
      isShowingIhdi={false}
      onShowIhdiChange={() => {}}
      isShowingPopulationHeatmap={false}
      onShowPopulationHeatmapChange={() => {}}
      isShowingAreaHeatmap={false}
      onShowAreaHeatmapChange={() => {}}
      isRoundingHeatmaps={true}
      onRoundHeatmapsChange={() => {}}
    />,
  )
}

describe('GlobeSettings', () => {
  it('opens and closes the settings with the gear', async () => {
    render(
      <GlobeSettings
        isShowingRegions={false}
        onShowRegionsChange={() => {}}
        isShowingPopulation={false}
        onShowPopulationChange={() => {}}
        isShowingReligions={false}
        onShowReligionsChange={() => {}}
        isShowingIhdi={false}
        onShowIhdiChange={() => {}}
        isShowingPopulationHeatmap={false}
        onShowPopulationHeatmapChange={() => {}}
        isShowingAreaHeatmap={false}
        onShowAreaHeatmapChange={() => {}}
        isRoundingHeatmaps={true}
        onRoundHeatmapsChange={() => {}}
      />,
    )
    const gear = screen.getByRole('button', { name: 'Globe settings' })

    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    await userEvent.click(gear)
    expect(screen.getByRole('switch', { name: 'Pop. Lights' })).not.toBeChecked()
    expect(screen.getByRole('switch', { name: 'IHDI' })).not.toBeChecked()
    // Regions and the population and area colours are only in the popup.
    expect(screen.queryByRole('switch', { name: 'Regions' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('switch')).toHaveLength(2)
    await userEvent.click(gear)
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
  })

  it('flips Pop. Lights without touching Regions', async () => {
    const onShowRegionsChange = vi.fn()
    const onShowPopulationChange = vi.fn()
    render(
      <GlobeSettings
        isShowingRegions={false}
        onShowRegionsChange={onShowRegionsChange}
        isShowingPopulation={false}
        onShowPopulationChange={onShowPopulationChange}
        isShowingReligions={false}
        onShowReligionsChange={() => {}}
        isShowingIhdi={false}
        onShowIhdiChange={() => {}}
        isShowingPopulationHeatmap={false}
        onShowPopulationHeatmapChange={() => {}}
        isShowingAreaHeatmap={false}
        onShowAreaHeatmapChange={() => {}}
        isRoundingHeatmaps={true}
        onRoundHeatmapsChange={() => {}}
      />,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Globe settings' }))
    await userEvent.click(screen.getByRole('switch', { name: 'Pop. Lights' }))

    expect(onShowPopulationChange).toHaveBeenCalledWith(true)
    expect(onShowRegionsChange).not.toHaveBeenCalled()
  })

  it('flips IHDI without touching Regions or Population', async () => {
    const onShowRegionsChange = vi.fn()
    const onShowPopulationChange = vi.fn()
    const onShowIhdiChange = vi.fn()
    render(
      <GlobeSettings
        isShowingRegions={false}
        onShowRegionsChange={onShowRegionsChange}
        isShowingPopulation={false}
        onShowPopulationChange={onShowPopulationChange}
        isShowingReligions={false}
        onShowReligionsChange={() => {}}
        isShowingIhdi={false}
        onShowIhdiChange={onShowIhdiChange}
        isShowingPopulationHeatmap={false}
        onShowPopulationHeatmapChange={() => {}}
        isShowingAreaHeatmap={false}
        onShowAreaHeatmapChange={() => {}}
        isRoundingHeatmaps={true}
        onRoundHeatmapsChange={() => {}}
      />,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Globe settings' }))
    await userEvent.click(screen.getByRole('switch', { name: 'IHDI' }))

    expect(onShowIhdiChange).toHaveBeenCalledWith(true)
    expect(onShowRegionsChange).not.toHaveBeenCalled()
    expect(onShowPopulationChange).not.toHaveBeenCalled()
  })

  describe('with extra data layers on in Settings', () => {
    afterEach(async () => {
      localStorage.clear()
      // Leaves the popup's history entry, if a test left it open.
      if (history.state?.globeSettingsOpen === true) {
        history.back()
        await waitFor(() => expect(history.state?.globeSettingsOpen).not.toBe(true))
      }
    })

    it('opens the switches in a popup, closed by its Close button', async () => {
      saveExtraGlobeDataLayers(true)
      renderWithSwitchesOff()

      await userEvent.click(screen.getByRole('button', { name: 'Globe settings' }))
      const popup = screen.getByRole('dialog', { name: 'Extra Data Layers' })
      expect(popup).toContainElement(screen.getByRole('switch', { name: 'Regions' }))
      expect(popup).toContainElement(screen.getByRole('switch', { name: 'Population Lights' }))
      expect(popup).toContainElement(screen.getByRole('switch', { name: 'Religions' }))
      expect(popup).toContainElement(screen.getByRole('switch', { name: 'IHDI' }))
      expect(popup).toContainElement(screen.getByRole('switch', { name: 'Population' }))
      expect(popup).toContainElement(screen.getByRole('switch', { name: 'Area' }))
      expect(popup).toContainElement(screen.getByRole('heading', { name: 'Heatmaps' }))

      await userEvent.click(screen.getByRole('button', { name: 'Close' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('flips Regions', async () => {
      saveExtraGlobeDataLayers(true)
      const onShowRegionsChange = vi.fn()
      render(
        <GlobeSettings
          isShowingRegions={true}
          onShowRegionsChange={onShowRegionsChange}
          isShowingPopulation={false}
          onShowPopulationChange={() => {}}
          isShowingReligions={false}
          onShowReligionsChange={() => {}}
          isShowingIhdi={false}
          onShowIhdiChange={() => {}}
          isShowingPopulationHeatmap={false}
          onShowPopulationHeatmapChange={() => {}}
          isShowingAreaHeatmap={false}
          onShowAreaHeatmapChange={() => {}}
          isRoundingHeatmaps={true}
          onRoundHeatmapsChange={() => {}}
        />,
      )

      await userEvent.click(screen.getByRole('button', { name: 'Globe settings' }))
      const toggle = screen.getByRole('switch', { name: 'Regions' })
      expect(toggle).toBeChecked()
      await userEvent.click(toggle)

      expect(onShowRegionsChange).toHaveBeenCalledWith(false)
    })

    it('flips Religions', async () => {
      saveExtraGlobeDataLayers(true)
      const onShowReligionsChange = vi.fn()
      render(
        <GlobeSettings
          isShowingRegions={false}
          onShowRegionsChange={() => {}}
          isShowingPopulation={false}
          onShowPopulationChange={() => {}}
          isShowingReligions={false}
          onShowReligionsChange={onShowReligionsChange}
          isShowingIhdi={false}
          onShowIhdiChange={() => {}}
          isShowingPopulationHeatmap={false}
          onShowPopulationHeatmapChange={() => {}}
          isShowingAreaHeatmap={false}
          onShowAreaHeatmapChange={() => {}}
          isRoundingHeatmaps={true}
          onRoundHeatmapsChange={() => {}}
        />,
      )

      await userEvent.click(screen.getByRole('button', { name: 'Globe settings' }))
      const toggle = screen.getByRole('switch', { name: 'Religions' })
      expect(toggle).not.toBeChecked()
      await userEvent.click(toggle)

      expect(onShowReligionsChange).toHaveBeenCalledWith(true)
    })

    it('shows the Religions legend only while Religions is on', async () => {
      saveExtraGlobeDataLayers(true)
      function renderWithReligions(isShowingReligions: boolean) {
        return (
          <GlobeSettings
            isShowingRegions={false}
            onShowRegionsChange={() => {}}
            isShowingPopulation={false}
            onShowPopulationChange={() => {}}
            isShowingReligions={isShowingReligions}
            onShowReligionsChange={() => {}}
            isShowingIhdi={false}
            onShowIhdiChange={() => {}}
            isShowingPopulationHeatmap={false}
            onShowPopulationHeatmapChange={() => {}}
            isShowingAreaHeatmap={false}
            onShowAreaHeatmapChange={() => {}}
            isRoundingHeatmaps={true}
            onRoundHeatmapsChange={() => {}}
          />
        )
      }
      const { rerender } = render(renderWithReligions(false))

      await userEvent.click(screen.getByRole('button', { name: 'Globe settings' }))
      expect(screen.queryByRole('list', { name: 'Religions legend' })).not.toBeInTheDocument()

      rerender(renderWithReligions(true))
      const legend = screen.getByRole('list', { name: 'Religions legend' })
      expect(legend).toHaveTextContent('Christian')
      expect(legend).toHaveTextContent('Unaffiliated')
      expect(screen.getAllByRole('listitem')).toHaveLength(7)
    })

    it('flips Population and Area', async () => {
      saveExtraGlobeDataLayers(true)
      const onShowPopulationChange = vi.fn()
      const onShowPopulationHeatmapChange = vi.fn()
      const onShowAreaHeatmapChange = vi.fn()
      render(
        <GlobeSettings
          isShowingRegions={false}
          onShowRegionsChange={() => {}}
          isShowingPopulation={false}
          onShowPopulationChange={onShowPopulationChange}
          isShowingReligions={false}
          onShowReligionsChange={() => {}}
          isShowingIhdi={false}
          onShowIhdiChange={() => {}}
          isShowingPopulationHeatmap={false}
          onShowPopulationHeatmapChange={onShowPopulationHeatmapChange}
          isShowingAreaHeatmap={true}
          onShowAreaHeatmapChange={onShowAreaHeatmapChange}
          isRoundingHeatmaps={true}
          onRoundHeatmapsChange={() => {}}
        />,
      )

      await userEvent.click(screen.getByRole('button', { name: 'Globe settings' }))
      await userEvent.click(screen.getByRole('switch', { name: 'Population' }))
      expect(onShowPopulationHeatmapChange).toHaveBeenCalledWith(true)
      // Not the lights.
      expect(onShowPopulationChange).not.toHaveBeenCalled()
      const area = screen.getByRole('switch', { name: 'Area' })
      expect(area).toBeChecked()
      await userEvent.click(area)
      expect(onShowAreaHeatmapChange).toHaveBeenCalledWith(false)
    })

    it('flips Round to Ranges', async () => {
      saveExtraGlobeDataLayers(true)
      const onRoundHeatmapsChange = vi.fn()
      render(
        <GlobeSettings
          isShowingRegions={false}
          onShowRegionsChange={() => {}}
          isShowingPopulation={false}
          onShowPopulationChange={() => {}}
          isShowingReligions={false}
          onShowReligionsChange={() => {}}
          isShowingIhdi={false}
          onShowIhdiChange={() => {}}
          isShowingPopulationHeatmap={false}
          onShowPopulationHeatmapChange={() => {}}
          isShowingAreaHeatmap={false}
          onShowAreaHeatmapChange={() => {}}
          isRoundingHeatmaps={true}
          onRoundHeatmapsChange={onRoundHeatmapsChange}
        />,
      )

      await userEvent.click(screen.getByRole('button', { name: 'Globe settings' }))
      const toggle = screen.getByRole('switch', { name: 'Round to Ranges' })
      expect(toggle).toBeChecked()
      await userEvent.click(toggle)

      expect(onRoundHeatmapsChange).toHaveBeenCalledWith(false)
    })

    it('stays open when a switch is flipped', async () => {
      saveExtraGlobeDataLayers(true)
      const onShowRegionsChange = vi.fn()
      render(
        <GlobeSettings
          isShowingRegions={false}
          onShowRegionsChange={onShowRegionsChange}
          isShowingPopulation={false}
          onShowPopulationChange={() => {}}
          isShowingReligions={false}
          onShowReligionsChange={() => {}}
          isShowingIhdi={false}
          onShowIhdiChange={() => {}}
          isShowingPopulationHeatmap={false}
          onShowPopulationHeatmapChange={() => {}}
          isShowingAreaHeatmap={false}
          onShowAreaHeatmapChange={() => {}}
          isRoundingHeatmaps={true}
          onRoundHeatmapsChange={() => {}}
        />,
      )

      await userEvent.click(screen.getByRole('button', { name: 'Globe settings' }))
      await userEvent.click(screen.getByRole('switch', { name: 'Regions' }))
      expect(onShowRegionsChange).toHaveBeenCalledWith(true)
      expect(screen.getByRole('dialog', { name: 'Extra Data Layers' })).toBeInTheDocument()
    })

    it('closes with Escape', async () => {
      saveExtraGlobeDataLayers(true)
      renderWithSwitchesOff()

      await userEvent.click(screen.getByRole('button', { name: 'Globe settings' }))
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('closes when the dimmed screen is tapped, but not the card', async () => {
      saveExtraGlobeDataLayers(true)
      renderWithSwitchesOff()

      await userEvent.click(screen.getByRole('button', { name: 'Globe settings' }))
      const popup = screen.getByRole('dialog', { name: 'Extra Data Layers' })
      await userEvent.click(popup)
      expect(popup).toBeInTheDocument()
      await userEvent.click(popup.parentElement!)
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('closes with back', async () => {
      saveExtraGlobeDataLayers(true)
      renderWithSwitchesOff()

      await userEvent.click(screen.getByRole('button', { name: 'Globe settings' }))
      history.back()
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })
  })

  it('opens a panel, not a popup, with extra data layers off in Settings', async () => {
    renderWithSwitchesOff()

    await userEvent.click(screen.getByRole('button', { name: 'Globe settings' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Globe settings' })).toBeInTheDocument()
  })
})
