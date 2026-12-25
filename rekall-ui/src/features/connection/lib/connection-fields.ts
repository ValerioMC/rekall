import type { ConnectionKind } from '@/features/connection/model/connection'

export const SYSTEM_UNIT: Readonly<Record<ConnectionKind, string>> = {
  GITLAB: 'instance',
  GITHUB: 'server',
  KUBERNETES: 'cluster',
  JIRA: 'site',
  CONFLUENCE: 'site',
  GRAFANA: 'instance'
}

/** The URL a person types for a kind, or none when it comes from the credential (a kubeconfig). */
export interface UrlField {
  readonly title: string
  /** How an error names it. */
  readonly label: string
  readonly placeholder: string
}

export const URL_FIELD: Readonly<Record<ConnectionKind, UrlField | null>> = {
  GITLAB: { title: 'Instance URL', label: 'GitLab instance URL', placeholder: 'https://gitlab.example.com' },
  GITHUB: { title: 'Server URL', label: 'GitHub server URL', placeholder: 'https://github.com' },
  KUBERNETES: null,
  JIRA: { title: 'Site URL', label: 'Jira site URL', placeholder: 'https://example.atlassian.net' },
  CONFLUENCE: { title: 'Site URL', label: 'Confluence site URL', placeholder: 'https://example.atlassian.net/wiki' },
  GRAFANA: { title: 'Instance URL', label: 'Grafana instance URL', placeholder: 'https://grafana.example.com' }
}

/** Only a Jira or Confluence site or a Grafana instance is reached through a proxy typed in; a cluster's comes from its kubeconfig. */
export const PROXY_HINT: Readonly<Record<ConnectionKind, string | null>> = {
  GITLAB: null,
  GITHUB: null,
  KUBERNETES: null,
  JIRA: 'Check, the terminal helper and the issue import reach the site through it.',
  CONFLUENCE: 'Check, the terminal helper and the project import reach the site through it.',
  GRAFANA: 'Check and the terminal helper reach the instance through it.'
}

export const TITLE_EXAMPLE: Readonly<Record<ConnectionKind, string>> = {
  GITLAB: 'Platform GitLab',
  GITHUB: 'GitHub',
  KUBERNETES: 'Production cluster',
  JIRA: 'Team Jira',
  CONFLUENCE: 'Team wiki',
  GRAFANA: 'Operations Grafana'
}

/** Only a Grafana instance can be trusted for the self-signed certificate it serves. */
export const TAKES_SELF_SIGNED: Readonly<Record<ConnectionKind, boolean>> = {
  GITLAB: false,
  GITHUB: false,
  KUBERNETES: false,
  JIRA: false,
  CONFLUENCE: false,
  GRAFANA: true
}

/** How a kind's credential is asked for when a connection is created. */
export interface CredentialField {
  readonly title: string
  readonly hint: string | null
  /** Said when something was typed but not enough to send. */
  readonly incomplete: string
}

export const CREDENTIAL_FIELD: Readonly<Record<ConnectionKind, CredentialField>> = {
  GITLAB: {
    title: 'Personal access token',
    hint: null,
    incomplete: 'Type the token, or leave it empty to set it later.'
  },
  GITHUB: {
    title: 'Personal access token',
    hint: 'A fine-grained token with Issues and Pull requests read and write.',
    incomplete: 'Type the token, or leave it empty to set it later.'
  },
  KUBERNETES: {
    title: 'Kubeconfig',
    hint: 'The server and context come from it. A user that runs a command or a password is refused.',
    incomplete: 'Read the kubeconfig and choose a context, or leave it empty to set it later.'
  },
  JIRA: {
    title: 'Sign-in',
    hint: null,
    incomplete: 'Type the email and the API token, or the personal access token, or leave them empty to set them later.'
  },
  CONFLUENCE: {
    title: 'Sign-in',
    hint: null,
    incomplete: 'Type the email and the API token, or the personal access token, or leave them empty to set them later.'
  },
  GRAFANA: {
    title: 'Sign-in',
    hint: null,
    incomplete: 'Type the token, or the user and the password, or leave them empty to set them later.'
  }
}

/** What the detail pane calls the address a connection points at. */
export const ADDRESS_TERM: Readonly<Record<ConnectionKind, string>> = {
  GITLAB: 'Instance',
  GITHUB: 'Server',
  KUBERNETES: 'Server',
  JIRA: 'Site',
  CONFLUENCE: 'Site',
  GRAFANA: 'Instance'
}

/** What a project narrows a connection of each kind to. */
export interface TargetField {
  /** What the input is, before the connection's title in its accessible name. */
  readonly name: string
  readonly placeholder: string
}

export const TARGET_FIELD: Readonly<Record<ConnectionKind, TargetField>> = {
  GITLAB: { name: 'GitLab project path', placeholder: 'group/project' },
  GITHUB: { name: 'GitHub repository', placeholder: 'owner/repository' },
  KUBERNETES: { name: 'Namespace', placeholder: 'namespace' },
  JIRA: { name: 'Jira project key', placeholder: 'project key, such as ENG' },
  CONFLUENCE: { name: 'Confluence space key', placeholder: 'space key, such as ENG' },
  GRAFANA: { name: 'Grafana folder UID', placeholder: 'folder UID' }
}

export interface TargetWords {
  readonly column: string
  readonly unit: string
  readonly units: string
  readonly add: string
}

export const TARGET_WORDS: Readonly<Record<ConnectionKind, TargetWords>> = {
  GITLAB: { column: 'Group or project', unit: 'path', units: 'paths', add: 'Path' },
  GITHUB: { column: 'Repository', unit: 'repository', units: 'repositories', add: 'Repository' },
  KUBERNETES: { column: 'Namespace', unit: 'namespace', units: 'namespaces', add: 'Namespace' },
  JIRA: { column: 'Project key', unit: 'project key', units: 'project keys', add: 'Project key' },
  CONFLUENCE: { column: 'Space key', unit: 'space', units: 'spaces', add: 'Space' },
  GRAFANA: { column: 'Folder UID', unit: 'folder', units: 'folders', add: 'Folder' }
}

export const BINDING_COLUMNS = 'grid-cols-[minmax(140px,220px)_minmax(0,1fr)_auto]'

export function wholeScope(kind: ConnectionKind, rootPath: string | null): string {
  if (rootPath) return `Everything under ${rootPath}`
  switch (kind) {
    case 'KUBERNETES':
      return 'Every namespace'
    case 'JIRA':
      return 'Every project'
    case 'CONFLUENCE':
      return 'Every space'
    case 'GRAFANA':
      return 'Every folder'
    case 'GITHUB':
      return 'The whole server'
    case 'GITLAB':
      return 'The whole instance'
  }
}

export const CREDENTIAL_TERM: Readonly<Record<ConnectionKind, string>> = {
  GITLAB: 'Access token',
  GITHUB: 'Access token',
  KUBERNETES: 'Kubeconfig',
  JIRA: 'Sign-in',
  CONFLUENCE: 'Sign-in',
  GRAFANA: 'Sign-in'
}

/** What a GitLab or GitHub credential is limited to, asked for as the root path. */
export interface RootPathField {
  readonly title: string
  readonly placeholder: string
  readonly example: string
}

export const ROOT_PATH_FIELD: Readonly<Record<ConnectionKind, RootPathField | null>> = {
  GITLAB: {
    title: 'Root path',
    placeholder: 'platform/backend',
    example: 'A token for the group platform/backend covers every project under it.'
  },
  GITHUB: {
    title: 'Account or organisation',
    placeholder: 'vmcforge',
    example: 'A token for the account vmcforge covers every repository of that owner.'
  },
  KUBERNETES: null,
  JIRA: null,
  CONFLUENCE: null,
  GRAFANA: null
}
