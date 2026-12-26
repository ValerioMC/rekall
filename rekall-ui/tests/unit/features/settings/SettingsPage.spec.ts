import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { installStorage } from '../../support/memoryStorage'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import FormPanel from '@/components/ui/FormPanel.vue'
import { preferredProvider } from '@/common/config/session-launch'
import SettingsPage from '@/features/settings/components/SettingsPage.vue'
import type { DeveloperProfile } from '@/features/settings/model/developer-profile'
import { readVoiceLanguage } from '@/features/voice/lib/voice-storage'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'
import { useProjectTasksStore } from '@/features/project/store/projectTasks.store'
import { mountWithHeaderChrome } from '../../support/mountWithHeaderChrome'
import { installSpeech, installVoice } from '../voice/support'

const NO_PROFILE: DeveloperProfile = { role: '', familiarWith: '', learning: '', preferences: '' }
const fetchDeveloperProfile = vi.fn<() => Promise<DeveloperProfile>>()

vi.mock('@/composables/useConsoleLiveUpdates', () => ({ useConsoleLiveUpdates: () => undefined }))
vi.mock('@/components/console/ConsoleHeader.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/features/settings/components/VersionSection.vue', () => ({ default: { template: '<div data-testid="version-section" />' } }))
vi.mock('@/features/settings/components/ClaudeCodeSection.vue', () => ({ default: { template: '<div data-testid="claude-section" />' } }))
vi.mock('@/features/settings/components/CodexSection.vue', () => ({ default: { template: '<div data-testid="codex-settings" />' } }))
vi.mock('@/features/settings/components/AntigravitySection.vue', () => ({ default: { template: '<div data-testid="antigravity-settings" />' } }))
vi.mock('@/features/picture/composables/usePictureCleanupStream', () => ({ usePictureCleanupStream: () => undefined }))
vi.mock('@/features/picture/api/picture-cleanup.api', () => ({ fetchPictureCleanup: async () => ({ state: 'IDLE' }) }))
vi.mock('@/features/settings/api/settings.api', () => ({
  fetchDatabaseStatus: async () => ({ status: 'READY', active: null, databases: [] })
}))
vi.mock('@/features/settings/api/backups.api', () => ({
  fetchBackupStatus: async () => ({ available: false, folder: null, intervalHours: 24, keep: 10, backups: [], lastFailure: null })
}))
vi.mock('@/features/settings/api/telemetry.api', () => ({
  fetchTelemetrySettings: async () => ({ enabled: false, host: '', publicKey: '', logContent: false, secretSaved: false })
}))
vi.mock('@/features/settings/api/guardProtection.api', () => ({
  fetchGuardProtection: async () => ({ state: 'INSTALLED', settingsFile: '/home/dev/settings.json', configured: true, problem: null })
}))
vi.mock('@/features/settings/api/developerProfile.api', () => ({ fetchDeveloperProfile: () => fetchDeveloperProfile() }))

async function mountAt(path: string) {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/settings/:section?/:topic?', name: 'settings', component: { render: () => null } }, { path: '/:p(.*)*', component: { render: () => null } }] })
  await router.push(path)
  const page = mountWithHeaderChrome(SettingsPage, { global: { plugins: [router] } })
  await flushPromises()
  return page
}

type Page = Awaited<ReturnType<typeof mountAt>>

function sectionsListed(page: Page): string[] {
  return page.findAll('[data-testid^="settings-node-"]').map((link) => link.text())
}

function openSection(page: Page): string {
  return page.get('[data-testid^="settings-node-"][aria-current="page"]').text()
}

async function sectionsFoundBy(page: Page, needle: string): Promise<string[]> {
  await page.get('[data-testid="tree-find"]').setValue(needle)
  return sectionsListed(page)
}

function headline(page: Page) {
  return page.get('main header')
}

describe('the Settings screen', () => {
  beforeEach(() => {
    installStorage()
    setActivePinia(createPinia())
    fetchDeveloperProfile.mockReset().mockResolvedValue(NO_PROFILE)
  })

  afterEach(() => {
    delete window.rekallDesktop
  })

  it('opens on Providers and models and lists every section in the tree, grouped', async () => {
    const page = await mountAt('/settings')

    expect(openSection(page)).toBe('Providers and models')
    expect(
      page.findAll('[data-testid="settings-group"]').map((group) => [
        group.get('h2').text(),
        group.findAll('[data-testid^="settings-node-"]').map((link) => link.text())
      ])
    ).toEqual([
      ['Sessions', ['Providers and models', 'Developer profile', 'Protections', 'Langfuse traces']],
      ['Console', ['Appearance', 'Review and notifications', 'Time and usage', 'Keyboard']],
      ['Data', ['Database', 'Backups', 'Unused images']],
      ['Reference', ['Help', 'About']]
    ])
  })

  it.each([
    ['dictates', installVoice],
    ['speaks', installSpeech]
  ])('lists Talk and dictation after the providers when the Mac %s', async (_what, install) => {
    install()
    const page = await mountAt('/settings')

    expect(sectionsListed(page).slice(0, 3)).toEqual(['Providers and models', 'Talk and dictation', 'Developer profile'])
  })

  it.each([
    ['general', 'Database'],
    ['data', 'Backups'],
    ['voice', 'Talk and dictation']
  ])('still answers at the former address %s, with %s', async (address, section) => {
    installVoice()
    const page = await mountAt(`/settings/${address}`)

    expect(openSection(page)).toBe(section)
    expect(page.get('[data-testid="pane-title"]').text()).toBe(section)
  })

  it.each(['nowhere', 'talk', 'voice'])('opens the first section at %s, which this machine does not have', async (address) => {
    const page = await mountAt(`/settings/${address}`)

    expect(openSection(page)).toBe('Providers and models')
    expect(sectionsListed(page)).not.toContain('Talk and dictation')
  })

  it.each([
    ['sessions', 'Which assistant runs your sessions, with which model and permissions.'],
    ['talk', 'Speak to a session and hear it answer. Dictation types what you say into any field.'],
    ['profile', 'What a session knows about you when it explains something.'],
    ['protections', 'What Rekall stops a session from doing on its own.'],
    ['traces', 'A record of every Claude Code prompt, sent to a Langfuse you run.'],
    ['appearance', 'How the console looks on this machine.'],
    ['review', 'What asks you to confirm, and what tells you that work is ready.'],
    ['time', 'The goal and the limit that the time report and the usage meters are drawn against.'],
    ['keyboard', 'Shortcuts are bare keys, and ignored while a field has focus.'],
    ['database', 'The folder that holds every company, project, task and note.'],
    ['backups', 'Copies of the database to go back to, here or on another machine.'],
    ['images', 'Free the space of pictures that no text shows any more.']
  ])('says under the title of %s what it is for', async (address, line) => {
    installVoice()
    const page = await mountAt(`/settings/${address}`)

    expect(headline(page).text()).toContain(line)
  })

  it.each([
    ['help', 'Help'],
    ['about', 'About']
  ])('leaves %s with its title alone', async (address, title) => {
    const page = await mountAt(`/settings/${address}`)

    expect(headline(page).text()).toBe(title)
  })

  it.each([
    ['profile', 'Developer profile'],
    ['protections', 'Protections'],
    ['traces', 'Langfuse traces'],
    ['appearance', 'Appearance'],
    ['time', 'Time and usage'],
    ['keyboard', 'Keyboard'],
    ['database', 'Databases'],
    ['backups', 'Backups'],
    ['images', 'Unused images']
  ])('gives %s one panel that names itself without repeating the title', async (address, label) => {
    const page = await mountAt(`/settings/${address}`)

    const panels = page.findAllComponents(FormPanel)
    expect(panels).toHaveLength(1)
    expect(panels[0]!.props('title')).toBeUndefined()
    expect(page.find(`main section[aria-label="${label}"]`).exists()).toBe(true)
    expect(page.findAll('main h2').map((title) => title.text())).not.toContain(page.get('[data-testid="pane-title"]').text())
  })

  it('opens Providers and models with what the providers share above a panel for each', async () => {
    const page = await mountAt('/settings/sessions')

    expect(page.find('main [data-testid="shared-session-settings"]').exists()).toBe(true)
    expect(page.findAll('[data-testid="provider-columns"] > div').map((column) => column.attributes('data-testid'))).toEqual([
      'claude-section', 'codex-settings', 'antigravity-settings'
    ])
    expect(page.find('[data-testid="guard-section"]').exists()).toBe(false)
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

  it('opens the section the address names', async () => {
    const page = await mountAt('/settings/about')

    expect(page.find('[data-testid="version-section"]').exists()).toBe(true)
    expect(openSection(page)).toBe('About')
  })

  it.each([
    ['provider', 'Providers and models'],
    ['protections', 'Protections'],
    ['guard', 'Protections'],
    ['langfuse', 'Langfuse traces'],
    ['traces', 'Langfuse traces'],
    ['telemetry', 'Langfuse traces'],
    ['voice', 'Talk and dictation'],
    ['microphone', 'Talk and dictation'],
    ['dictation', 'Talk and dictation'],
    ['talk', 'Talk and dictation'],
    ['pause', 'Talk and dictation'],
    ['aloud', 'Talk and dictation'],
    ['speed', 'Talk and dictation'],
    ['profile', 'Developer profile'],
    ['notify', 'Review and notifications'],
    ['sqlite', 'Database'],
    ['restore', 'Backups'],
    ['pictures', 'Unused images']
  ])('finds by %s only the section that holds it', async (needle, section) => {
    installVoice()
    const page = await mountAt('/settings')

    expect(await sectionsFoundBy(page, needle)).toEqual([section])
  })

  it('says when no section answers a search, and shows them all again', async () => {
    const page = await mountAt('/settings')

    expect(await sectionsFoundBy(page, 'zzz')).toEqual([])
    expect(page.text()).toContain('No setting matches “zzz”.')
    await page.get('[data-testid="settings-clear-search"]').trigger('click')
    expect(sectionsListed(page)).toHaveLength(13)
  })

  it('finds nothing for dictation where the Mac neither dictates nor speaks', async () => {
    const page = await mountAt('/settings')

    expect(await sectionsFoundBy(page, 'dictation')).toEqual([])
    expect(await sectionsFoundBy(page, 'microphone')).toEqual([])
  })

  it('keeps the dictation language chosen in Talk and dictation', async () => {
    installVoice()
    const page = await mountAt('/settings/talk')

    const language = page.get('#dictation-language')
    expect(language.findAll('option').map((option) => option.attributes('value'))).toEqual(['it-IT', 'en-US'])
    await language.setValue('it-IT')

    expect(readVoiceLanguage()).toBe('it-IT')
  })

  it.each([
    [NO_PROFILE, 'Not set'],
    [{ ...NO_PROFILE, role: 'Backend architect' }, 'Read by sessions']
  ])('says beside the title of Developer profile whether sessions read it', async (saved, state) => {
    fetchDeveloperProfile.mockResolvedValue(saved)
    const page = await mountAt('/settings/profile')

    expect(headline(page).get('[data-testid="developer-profile-status"]').text()).toBe(state)
  })

  it('keeps the state of the profile off every other page', async () => {
    const page = await mountAt('/settings/profile')

    await page.get('[data-testid="settings-node-keyboard"]').trigger('click')
    await flushPromises()

    expect(openSection(page)).toBe('Keyboard')
    expect(page.find('[data-testid="developer-profile-status"]').exists()).toBe(false)
  })

  it('says Saved in the headline, where a screen reader hears it', async () => {
    const page = await mountAt('/settings/review')
    const feedback = headline(page).get('[data-testid="setting-feedback"]')
    expect(feedback.attributes('role')).toBe('status')
    expect(feedback.text()).toBe('')

    await page.get('main [role="switch"]').trigger('click')

    expect(feedback.text()).toBe('Saved')
    expect(page.findAll('main [role="status"]').filter((status) => status.text() === 'Saved')).toHaveLength(1)
  })

  it('drops what it said about one section when another opens', async () => {
    const page = await mountAt('/settings/review')
    await page.get('main [role="switch"]').trigger('click')

    await page.get('[data-testid="settings-node-time"]').trigger('click')
    await flushPromises()

    expect(openSection(page)).toBe('Time and usage')
    expect(page.get('[data-testid="setting-feedback"]').text()).toBe('')
  })

  it('says in red that a choice was not saved', async () => {
    installVoice()
    installStorage({
      setItem: () => {
        throw new Error('full')
      }
    })
    const page = await mountAt('/settings/talk')

    const language = page.get<HTMLSelectElement>('#dictation-language')
    await language.setValue('it-IT')

    expect(page.get('[data-testid="setting-feedback"] .text-danger').text()).toBe('Could not save your choice')
    expect(language.element.value).toBe('en-US')
  })

  it('saves the session provider for new sessions and keeps every provider open', async () => {
    const page = await mountAt('/settings/sessions')
    const choice = page.get('[data-testid="session-provider"]')
    expect(choice.get('[data-testid="segment-CLAUDE"]').attributes('aria-pressed')).toBe('true')

    await choice.get('[data-testid="segment-CODEX"]').trigger('click')

    expect(preferredProvider()).toBe('CODEX')
    expect(page.find('[data-testid="claude-section"]').exists()).toBe(true)
    expect(page.find('[data-testid="codex-settings"]').exists()).toBe(true)
  })

  it('changes behaviour from Appearance: the density Work reads and the motion on the document', async () => {
    const page = await mountAt('/settings/appearance')

    await page.get('[data-testid="segment-compact"]').trigger('click')
    expect(page.get('[data-testid="setting-feedback"]').text()).toBe('Saved')

    await page.get('[data-testid="segment-reduced"]').trigger('click')
    await flushPromises()

    expect(useProjectTasksStore().density).toBe('compact')
    expect(usePreferencesStore().motion).toBe('reduced')
    expect(page.get('[data-testid="segment-reduced"]').attributes('aria-pressed')).toBe('true')
    expect(page.get('[data-testid="setting-feedback"]').text()).toBe('Reduced motion on')
  })

  it('sets the send-back confirmation beside the notifications', async () => {
    const page = await mountAt('/settings/review')
    expect(page.find('[data-testid="notify-claims"]').exists()).toBe(true)

    await page.get('main [role="switch"]').trigger('click')

    expect(usePreferencesStore().reviewConfirmSendBack).toBe(true)
  })

  it('sets the time goals, and says beside the field when a value was out of range', async () => {
    const preferences = usePreferencesStore()
    const page = await mountAt('/settings/time')

    await page.get('#workday-goal').setValue('0')
    expect(preferences.workdayGoalHours).toBe(1)
    expect(page.get('[data-testid="workday-goal-note"]').text()).toContain('1 and 16')

    await page.get('#workday-goal').setValue('6')
    await page.get('#usage-warning').setValue('65')
    expect(preferences.workdayGoalHours).toBe(6)
    expect(preferences.usageWarningPercent).toBe(65)
    expect(page.find('[data-testid="workday-goal-note"]').exists()).toBe(false)
    expect(page.get('[data-testid="setting-feedback"]').text()).toBe('Saved')
  })
})
