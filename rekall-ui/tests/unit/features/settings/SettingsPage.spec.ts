import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { installStorage } from '../../support/memoryStorage'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { preferredProvider } from '@/common/config/session-launch'
import SettingsPage from '@/features/settings/components/SettingsPage.vue'
import { readVoiceLanguage } from '@/features/voice/lib/voice-storage'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'
import { useProjectTasksStore } from '@/features/project/store/projectTasks.store'
import { mountWithHeaderChrome } from '../../support/mountWithHeaderChrome'

vi.mock('@/composables/useConsoleLiveUpdates', () => ({ useConsoleLiveUpdates: () => undefined }))
vi.mock('@/components/console/ConsoleHeader.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/features/settings/components/DatabaseSection.vue', () => ({ default: { template: '<div data-testid="database-section" />' } }))
vi.mock('@/features/settings/components/VersionSection.vue', () => ({ default: { template: '<div data-testid="version-section" />' } }))
vi.mock('@/features/settings/components/ClaudeCodeSection.vue', () => ({ default: { template: '<div data-testid="claude-section" />' } }))
vi.mock('@/features/settings/components/CodexSection.vue', () => ({ default: { template: '<div data-testid="codex-settings" />' } }))
vi.mock('@/features/settings/components/GuardProtectionSection.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/features/picture/components/PictureCleanupPanel.vue', () => ({ default: { template: '<section data-testid="picture-cleanup" />' } }))
vi.mock('@/features/settings/components/BackupsSection.vue', () => ({ default: { template: '<div data-testid="backups-section" />' } }))
vi.mock('@/features/settings/components/LangfuseSection.vue', () => ({ default: { template: '<div data-testid="langfuse-section" />' } }))
vi.mock('@/features/settings/api/developerProfile.api', () => ({
  fetchDeveloperProfile: async () => ({ role: '', familiarWith: '', learning: '', preferences: '' })
}))

async function mountAt(path: string) {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/settings/:section?/:topic?', name: 'settings', component: { render: () => null } }, { path: '/:p(.*)*', component: { render: () => null } }] })
  await router.push(path)
  const page = mountWithHeaderChrome(SettingsPage, { global: { plugins: [router] } })
  await flushPromises()
  return page
}

describe('the Settings screen', () => {
  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    delete window.rekallDesktop
  })

  it('opens on General and lists every section in the tree, grouped', async () => {
    const page = await mountAt('/settings')

    expect(page.find('[data-testid="database-section"]').exists()).toBe(true)
    expect(page.findAll('[data-testid="settings-group"] > h2').map((group) => group.text())).toEqual(['Workspace', 'Work', 'Console', 'Reference'])
    expect(page.findAll('[data-testid^="settings-node-"]').map((link) => link.text())).toEqual([
      'General', 'Data and backup', 'Developer profile', 'Sessions and run queue', 'Review and notifications', 'Time and usage', 'Appearance', 'Keyboard', 'Help', 'About'
    ])
  })

  it('opens Help on the topic the address names, with the topics listed under Help in the tree', async () => {
    const page = await mountAt('/settings/help/steps')

    expect(page.get('[data-testid="help-panel"]').attributes('aria-label')).toBe('Steps')
    expect(page.get('[data-testid="settings-help-topic-steps"]').attributes('aria-current')).toBe('page')
    expect(page.get('[data-testid="settings-help-topic-markdown-references"]').attributes('href')).toBe('/settings/help/markdown-references')
  })

  it('lists the Help topics only while Help is open', async () => {
    const page = await mountAt('/settings/appearance')

    expect(page.find('[data-testid="settings-help-topics"]').exists()).toBe(false)
  })

  it('narrows the tree to the sections a search finds by name or by what they hold', async () => {
    const page = await mountAt('/settings')

    await page.get('[data-testid="tree-find"]').setValue('langfuse')

    expect(page.findAll('[data-testid^="settings-node-"]').map((link) => link.text())).toEqual(['Data and backup'])
    await page.get('[data-testid="tree-find"]').setValue('zzz')
    expect(page.text()).toContain('No setting matches “zzz”.')
    await page.get('[data-testid="settings-clear-search"]').trigger('click')
    expect(page.findAll('[data-testid^="settings-node-"]')).toHaveLength(10)
  })

  it('finds a section by a word it answers to, such as provider or notify', async () => {
    const page = await mountAt('/settings')

    await page.get('[data-testid="tree-find"]').setValue('provider')
    expect(page.findAll('[data-testid^="settings-node-"]').map((link) => link.text())).toEqual(['Sessions and run queue'])
    await page.get('[data-testid="tree-find"]').setValue('notify')
    expect(page.findAll('[data-testid^="settings-node-"]').map((link) => link.text())).toEqual(['Review and notifications'])
  })

  it('opens Developer profile under Work, found by profile or background', async () => {
    const page = await mountAt('/settings/profile')

    expect(page.find('[data-testid="developer-profile-section"]').exists()).toBe(true)
    expect(page.get('[data-testid="settings-node-profile"]').attributes('aria-current')).toBe('page')
    await page.get('[data-testid="tree-find"]').setValue('profile')
    expect(page.findAll('[data-testid^="settings-node-"]').map((link) => link.text())).toEqual(['Developer profile'])
    await page.get('[data-testid="tree-find"]').setValue('background')
    expect(page.findAll('[data-testid^="settings-node-"]').map((link) => link.text())).toContain('Developer profile')
  })

  it('omits dictation from the tree and falls back to General at the former address', async () => {
    const page = await mountAt('/settings/voice')

    expect(page.find('[data-testid="database-section"]').exists()).toBe(true)
    expect(page.find('[data-testid="settings-node-voice"]').exists()).toBe(false)
    for (const query of ['dictation', 'microphone']) {
      await page.get('[data-testid="tree-find"]').setValue(query)
      expect(page.find('[data-testid="settings-no-match"]').exists()).toBe(true)
    }
  })

  it('shows only Apple dictation language settings when the Mac supports dictation', async () => {
    window.rekallDesktop = {
      pickFolder: async () => null,
      startVoice: async () => {},
      stopVoice: async () => {}
    }
    const page = await mountAt('/settings/voice')

    expect(page.get('[data-testid="settings-node-voice"]').attributes('aria-current')).toBe('page')
    const language = page.get('#dictation-language')
    expect(page.findAll('main select')).toHaveLength(1)
    expect(language.findAll('option').map((option) => option.attributes('value'))).toEqual(['it-IT', 'en-US'])
    await language.setValue('it-IT')
    expect(readVoiceLanguage()).toBe('it-IT')
    await page.get('[data-testid="tree-find"]').setValue('microphone')
    expect(page.findAll('[data-testid^="settings-node-"]').map((link) => link.text())).toEqual(['Voice'])
  })

  it('opens the section the address names', async () => {
    const page = await mountAt('/settings/about')

    expect(page.find('[data-testid="version-section"]').exists()).toBe(true)
    expect(page.get('[data-testid="settings-node-about"]').attributes('aria-current')).toBe('page')
  })

  it('opens Data and backup with the unused images above the backups and Langfuse', async () => {
    const page = await mountAt('/settings/data')

    expect(page.findAll('[data-testid="settings-page"] [data-testid]:not([data-testid="pane-title"])').map((part) => part.attributes('data-testid'))).toEqual([
      'picture-cleanup', 'form-panel', 'backups-section', 'form-panel', 'langfuse-section'
    ])
    expect(page.findAll('main h2').map((title) => title.text())).toEqual(['Backups', 'Langfuse'])
  })

  it('opens Sessions with what both providers share above a column for each', async () => {
    const page = await mountAt('/settings/sessions')

    expect(page.find('main [data-testid="shared-session-settings"]').exists()).toBe(true)
    expect(page.findAll('[data-testid="provider-columns"] > div').map((column) => column.attributes('data-testid'))).toEqual([
      'claude-section', 'codex-settings'
    ])
  })

  it('saves the session provider for new sessions and keeps both columns open', async () => {
    const page = await mountAt('/settings/sessions')
    const choice = page.get('[data-testid="session-provider"]')
    expect(choice.get('[data-testid="segment-CLAUDE"]').attributes('aria-pressed')).toBe('true')

    await choice.get('[data-testid="segment-CODEX"]').trigger('click')

    expect(preferredProvider()).toBe('CODEX')
    expect(page.find('[data-testid="claude-section"]').exists()).toBe(true)
    expect(page.find('[data-testid="codex-settings"]').exists()).toBe(true)
  })

  it('changes behaviour from Appearance: the density Work reads, the motion on the document and local confirmation', async () => {
    const page = await mountAt('/settings/appearance')

    await page.get('[data-testid="segment-compact"]').trigger('click')
    expect(page.get('[data-testid="appearance-feedback"]').text()).toBe('Saved')

    await page.get('[data-testid="segment-reduced"]').trigger('click')
    await flushPromises()

    expect(useProjectTasksStore().density).toBe('compact')
    expect(usePreferencesStore().motion).toBe('reduced')
    expect(page.get('[data-testid="segment-reduced"]').attributes('aria-pressed')).toBe('true')
    expect(page.get('[data-testid="appearance-feedback"]').text()).toBe('Reduced motion on')
  })

  it('sets the send-back confirmation and the time goals in the preferences store, flagging clamped ranges locally', async () => {
    const preferences = usePreferencesStore()
    let page = await mountAt('/settings/review')
    expect(page.find('[data-testid="notify-claims"]').exists()).toBe(true)
    const switches = page.findAll('main [role="switch"]')
    await switches[0]!.trigger('click')
    expect(preferences.reviewConfirmSendBack).toBe(true)
    expect(page.get('[data-testid="review-feedback"]').text()).toBe('Saved')

    page = await mountAt('/settings/time')
    await page.get('#workday-goal').setValue('0')
    expect(preferences.workdayGoalHours).toBe(1)
    expect(page.get('[data-testid="workday-goal-note"]').text()).toContain('1 and 16')

    await page.get('#workday-goal').setValue('6')
    await page.get('#usage-warning').setValue('65')
    expect(preferences.workdayGoalHours).toBe(6)
    expect(preferences.usageWarningPercent).toBe(65)
    expect(page.find('[data-testid="workday-goal-note"]').exists()).toBe(false)
    expect(page.get('[data-testid="time-usage-feedback"]').text()).toBe('Saved')
  })
})
