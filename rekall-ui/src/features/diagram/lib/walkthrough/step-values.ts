/**
 * A session writes a step's input and output as `name=value; name=value`, so the console shows one
 * value per row and marks what changed since the step before. Text that is not written so stays
 * one row, read as before.
 */

export interface StepField {
  /** None for a value that is not a named field. */
  readonly name: string | null
  readonly value: string
}

const NAMED = /^([\w.-]+)\s*=\s*([\s\S]*)$/

export function fieldsOf(text: string | null): StepField[] {
  if (text === null || text.trim().length === 0) return []
  return topLevel(text, ';').flatMap((segment) => {
    const pieces = topLevel(segment, ',')
    const listed = pieces.length > 1 && pieces.every((piece) => NAMED.test(piece))
    return (listed ? pieces : [segment]).map(fieldOf)
  })
}

export function isStructured(fields: readonly StepField[]): boolean {
  return fields.some((field) => field.name !== null)
}

/** The named fields whose value differs from the same field before, with the value it had. */
export function changedSince(fields: readonly StepField[], before: readonly StepField[]): ReadonlyMap<string, string> {
  const earlier = new Map(before.flatMap((field) => (field.name === null ? [] : [[field.name, field.value] as const])))
  return new Map(
    fields.flatMap((field) => {
      const was = field.name === null ? undefined : earlier.get(field.name)
      return was !== undefined && was !== field.value ? [[field.name!, was] as const] : []
    })
  )
}

function fieldOf(piece: string): StepField {
  const named = NAMED.exec(piece)
  return named ? { name: named[1]!, value: named[2]!.trim() } : { name: null, value: piece }
}

/** Cut at `separator` where no bracket is open, so `ids=[1, 2]` stays one field. */
function topLevel(text: string, separator: string): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let index = 0; index < text.length; index++) {
    const character = text[index]!
    if ('([{'.includes(character)) depth++
    else if (')]}'.includes(character)) depth = Math.max(0, depth - 1)
    else if (character === separator && depth === 0) {
      parts.push(text.slice(start, index))
      start = index + 1
    }
  }
  parts.push(text.slice(start))
  return parts.map((part) => part.trim()).filter((part) => part.length > 0)
}
