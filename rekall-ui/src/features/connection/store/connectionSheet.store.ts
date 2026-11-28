import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { Connection, ConnectionKind } from '@/features/connection/model/connection'
import type { CompanyId, ConnectionId } from '@/model/branded'

export interface ConnectionSheetRequest {
  /** The connection to edit; null starts a new one. */
  readonly connection: Connection | null
  readonly kind: ConnectionKind | null
  /** The companies a new connection starts shared with. */
  readonly companyIds: readonly CompanyId[]
}

/** What the connection sheet and the companies dialog are open on, so the tree and every pane open the same ones. */
export const useConnectionSheetStore = defineStore('connectionSheet', () => {
  const request = ref<ConnectionSheetRequest | null>(null)
  const companiesOf = ref<ConnectionId | null>(null)
  /** A connection just saved without a credential: its pane puts the focus where one is added. */
  const credentialWanted = ref<ConnectionId | null>(null)

  function create(kind: ConnectionKind | null = null, companyIds: readonly CompanyId[] = []): void {
    request.value = { connection: null, kind, companyIds }
  }

  function edit(connection: Connection): void {
    request.value = { connection, kind: null, companyIds: [] }
  }

  function close(): void {
    request.value = null
  }

  function editCompanies(id: ConnectionId): void {
    request.value = null
    companiesOf.value = id
  }

  function closeCompanies(): void {
    companiesOf.value = null
  }

  function askForCredential(id: ConnectionId): void {
    credentialWanted.value = id
  }

  function credentialAsked(): void {
    credentialWanted.value = null
  }

  return { request, companiesOf, credentialWanted, create, edit, close, editCompanies, closeCompanies, askForCredential, credentialAsked }
})
