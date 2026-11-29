import { describe, expect, it } from 'vitest'
import { folderName, relativeToRoot } from '@/features/project/lib/component-folder'

describe('the name a component starts with', () => {
  it('is the last segment of the folder', () => {
    expect(folderName('/Users/you/Projects/rekall/rekall-ui')).toBe('rekall-ui')
  })

  it('ignores a trailing separator and the padding around the path', () => {
    expect(folderName('  /work/billing/  ')).toBe('billing')
  })

  it('reads a Windows path the same way', () => {
    expect(folderName('C:\\work\\billing')).toBe('billing')
  })

  it('is empty while nothing is typed, and the whole path for the root', () => {
    expect(folderName('')).toBe('')
    expect(folderName('/')).toBe('/')
  })
})

describe('a folder below the project folder', () => {
  it('is the part after the root, whatever separators either side uses', () => {
    expect(relativeToRoot('/work/shop/billing/ledger', '/work/shop/')).toBe('billing/ledger')
    expect(relativeToRoot('C:\\work\\shop\\api', 'C:\\work\\shop')).toBe('api')
  })

  it('is the root itself as a dot, and nothing for a folder elsewhere or a sibling sharing the prefix', () => {
    expect(relativeToRoot('/work/shop/', '/work/shop')).toBe('.')
    expect(relativeToRoot('/elsewhere/api', '/work/shop')).toBeNull()
    expect(relativeToRoot('/work/shopfront', '/work/shop')).toBeNull()
  })
})
