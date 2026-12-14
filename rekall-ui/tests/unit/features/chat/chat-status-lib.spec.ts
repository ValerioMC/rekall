import { describe, expect, it } from 'vitest'
import { chatStatus, composerState } from '@/features/chat/lib/chat-status'
import { describePermission } from '@/features/chat/lib/describe-permission'
import { matchingCommands } from '@/features/chat/lib/slash-commands'
import { emptyTimeline, startTurn } from '@/features/chat/lib/timeline'
import { chatSession } from './support'

describe('chatStatus', () => {
  const connected = { connected: true, reconnecting: false }

  it('ranks an answer owed to the person above everything else', () => {
    const waiting = { ...emptyTimeline(), turn: 'waiting' as const, pending: { requestId: 'r', toolUseId: 'u', name: 'Bash', input: { tool: 'other', name: 'x', text: '' } as const } }

    expect(chatStatus({ timeline: waiting, session: chatSession(), connected: false, reconnecting: true })).toBe('waiting')
    expect(chatStatus({ timeline: emptyTimeline(), session: chatSession({ awaitingPermission: true }), ...connected })).toBe('waiting')
  })

  it('reads ended, reconnecting, connecting, working and idle in that order', () => {
    expect(chatStatus({ timeline: { ...emptyTimeline(), ended: true }, session: chatSession(), ...connected })).toBe('ended')
    expect(chatStatus({ timeline: emptyTimeline(), session: chatSession({ live: false }), ...connected })).toBe('ended')
    expect(chatStatus({ timeline: emptyTimeline(), session: chatSession(), connected: false, reconnecting: true })).toBe('reconnecting')
    expect(chatStatus({ timeline: emptyTimeline(), session: chatSession(), connected: false, reconnecting: false })).toBe('connecting')
    expect(chatStatus({ timeline: { ...emptyTimeline(), turn: 'working' }, session: chatSession(), ...connected })).toBe('working')
    expect(chatStatus({ timeline: emptyTimeline(), session: chatSession(), ...connected })).toBe('idle')
  })

  it('pauses the composer while waiting and leaves the other states as they are', () => {
    expect(composerState('waiting')).toBe('paused')
    expect(composerState('working')).toBe('working')
  })
})

describe('startTurn', () => {
  it('turns a quiet, open chat to working and leaves every other state as it is', () => {
    const pending = { requestId: 'r', toolUseId: 'u', name: 'Bash', input: { tool: 'other', name: 'x', text: '' } as const }
    const working = { ...emptyTimeline(), turn: 'working' as const }
    const waiting = { ...emptyTimeline(), turn: 'waiting' as const, pending }
    const ended = { ...emptyTimeline(), ended: true }

    expect(startTurn(emptyTimeline()).turn).toBe('working')
    expect(startTurn(working)).toBe(working)
    expect(startTurn(waiting)).toBe(waiting)
    expect(startTurn(ended)).toBe(ended)
  })
})

describe('describePermission', () => {
  it('names what is asked in plain words', () => {
    expect(describePermission({ tool: 'bash', command: 'ls', description: null })).toBe('Claude wants to run a shell command')
    expect(describePermission({ tool: 'edit', filePath: 'a.rs', oldString: '', newString: '', replaceAll: false })).toBe('Claude wants to edit a.rs')
    expect(describePermission({ tool: 'write', filePath: 'a.rs', content: 'one\ntwo\n' })).toBe('Claude wants to write a.rs (2 lines)')
    expect(describePermission({ tool: 'read', filePath: 'a.rs' })).toBe('Claude wants to read a.rs')
    expect(describePermission({ tool: 'search', name: 'Grep', pattern: 'todo', path: 'src' })).toBe('Claude wants to search for todo in src')
    expect(describePermission({ tool: 'search', name: 'Grep', pattern: 'todo', path: null })).toBe('Claude wants to search for todo')
    expect(describePermission({ tool: 'other', name: 'WebFetch', text: '' })).toBe('Claude wants to use WebFetch')
  })
})

describe('matchingCommands', () => {
  it('offers commands only for a leading slash with no space yet', () => {
    expect(matchingCommands('hello')).toEqual([])
    expect(matchingCommands('/model opus')).toEqual([])
    expect(matchingCommands('/c').map((command) => command.name)).toEqual(['/context', '/compact'])
  })
})
