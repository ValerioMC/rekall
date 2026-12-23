const WORDS: Readonly<Record<string, string>> = {
  a: 'link',
  button: 'button',
  input: 'field',
  textarea: 'field',
  select: 'field',
  ul: 'list',
  ol: 'list',
  li: 'list item',
  p: 'paragraph',
  table: 'table',
  tr: 'row',
  img: 'picture',
  svg: 'picture',
  h1: 'heading',
  h2: 'heading',
  h3: 'heading',
  h4: 'heading',
  h5: 'heading',
  h6: 'heading'
}

/** What a person calls an element of this tag; an element made only for layout is a part of the page. */
export function elementWord(tag: string): string {
  return WORDS[tag] ?? 'part'
}
