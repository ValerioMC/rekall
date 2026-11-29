import { ApiError } from '@/api/client'
import type { Entry, EntryInput } from '@/features/knowledge/model/entry'
import type { ProjectSectionId } from '@/model/branded'

export type EntryField = 'name' | 'address'

export type EntryErrors = Partial<Record<EntryField | 'form', string>>

export function newEntryDraft(sectionId: ProjectSectionId): EntryInput {
  return { sectionId, name: '', address: '', environment: '', note: '', projectConnectionId: '' }
}

export function draftOf(entry: Entry): EntryInput {
  return {
    sectionId: entry.sectionId,
    name: entry.name,
    address: entry.address,
    environment: entry.environment,
    note: entry.note,
    projectConnectionId: entry.projectConnectionId ?? ''
  }
}

export function missingFields(draft: EntryInput): EntryErrors {
  return {
    ...(draft.name.trim() === '' ? { name: 'Name the entry.' } : {}),
    ...(draft.address.trim() === '' ? { address: 'Give a URL, a command or a path.' } : {})
  }
}

/** The server's refusal under the field it is about: a clash is the name's, the rest by what it names. */
export function refusalOf(failure: unknown): EntryErrors {
  const message = failure instanceof Error ? failure.message : String(failure)
  if (!(failure instanceof ApiError)) return { form: message }
  if (failure.status === 409 || /\bname\b/i.test(message)) return { name: message }
  return /\baddress\b/i.test(message) ? { address: message } : { form: message }
}
