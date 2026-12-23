import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useTalkSession } from '@/features/talk/composables/useTalkSession'
import { useTalkStore } from '@/features/talk/store/talk.store'
import type { TerminalId } from '@/model/branded'
import { chatSession } from '../chat/support'
import { ON_KNOWLEDGE, ON_TASK, projectSession } from './support'

const TALK_ID = 'talk-1' as TerminalId

describe('the session of the open talk', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('never takes a restructure of the project for the knowledge talk', () => {
    const terminals = useTerminalStore()
    terminals.upsert(projectSession({ mode: 'CONSOLIDATE' }))
    useTalkStore().open(ON_KNOWLEDGE)
    const session = useTalkSession()
    expect(session.value).toBeNull()

    terminals.upsert(projectSession({ id: TALK_ID }))

    expect(session.value?.id).toBe(TALK_ID)
  })

  it('keeps a knowledge talk that ended, no longer live, until another subject is talked about', () => {
    const terminals = useTerminalStore()
    const talk = useTalkStore()
    terminals.upsert(projectSession({ id: TALK_ID }))
    terminals.upsert(chatSession({ mode: 'DISCUSS' }))
    talk.open(ON_KNOWLEDGE)
    const session = useTalkSession()

    terminals.terminals = terminals.terminals.filter(({ id }) => id !== TALK_ID)
    expect(session.value).toMatchObject({ id: TALK_ID, live: false })

    talk.open(ON_TASK)
    expect(session.value).toMatchObject({ id: 'chat-1', live: true })
  })
})
