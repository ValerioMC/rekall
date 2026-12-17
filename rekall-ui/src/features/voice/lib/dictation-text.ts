export type DictationJoinMode = 'space' | 'paragraph'

/**
 * Joins dictated text onto preexisting field content without altering the prefix:
 * single space for titles/composer, blank line for Markdown descriptions.
 */
export function composeDictatedText(
  prefix: string,
  dictated: string,
  joinMode: DictationJoinMode
): string {
  const clean = dictated.trim()
  if (!clean) return prefix
  if (!prefix || prefix.trim().length === 0) return clean

  if (joinMode === 'paragraph') {
    if (prefix.endsWith('\n\n')) return `${prefix}${clean}`
    if (prefix.endsWith('\n')) return `${prefix}\n${clean}`
    return `${prefix}\n\n${clean}`
  }

  if (/\s$/.test(prefix)) return `${prefix}${clean}`
  return `${prefix} ${clean}`
}

export function joinTranscriptChunks(chunks: readonly string[]): string {
  return chunks
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .join(' ')
}
