import { ROOT_PATH_FIELD, SYSTEM_UNIT, TARGET_WORDS, URL_FIELD } from '@/features/connection/lib/connection-fields'
import type { ConnectionKind } from '@/features/connection/model/connection'

export interface ConnectionNeed {
  readonly term: string
  readonly value: string
  readonly mono?: boolean
}

const SIGN_IN: Readonly<Record<ConnectionKind, readonly ConnectionNeed[]>> = {
  KUBERNETES: [
    { term: 'Kubeconfig', value: 'Pasted, or read from its file' },
    { term: 'Context', value: 'One of those it holds, signed in with a token or a client certificate' }
  ],
  GITLAB: [{ term: 'Access token', value: 'A personal access token' }],
  GITHUB: [{ term: 'Access token', value: 'A fine-grained token with Issues and Pull requests read and write' }],
  JIRA: [{ term: 'Sign-in', value: 'An email and an API token on Cloud, a personal access token on Data Center' }],
  CONFLUENCE: [{ term: 'Sign-in', value: 'An email and an API token on Cloud, a personal access token on Data Center' }],
  GRAFANA: [
    { term: 'Sign-in', value: 'A service account token, or a user and password' },
    { term: 'Certificate', value: 'Self-signed ones can be accepted' }
  ]
}

export function needsOf(kind: ConnectionKind): ConnectionNeed[] {
  const url = URL_FIELD[kind]
  const root = ROOT_PATH_FIELD[kind]
  return [
    ...(url ? [{ term: 'Address', value: url.placeholder, mono: true }] : []),
    ...(root ? [{ term: root.title, value: 'Optional, when the token covers only a part' }] : []),
    ...SIGN_IN[kind]
  ]
}

export function invitationOf(kind: ConnectionKind): string {
  return `Add the ${SYSTEM_UNIT[kind]} once and share it with the companies that use it. Sessions then reach it by name, and a project can narrow it to one ${TARGET_WORDS[kind].unit}.`
}
