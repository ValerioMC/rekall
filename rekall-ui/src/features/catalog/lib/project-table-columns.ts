/** The grid shared by a projects table's head and rows; narrower panes drop columns without clipping tracks. `--anchor-track` is the width the longest anchor needs, or a flexible company column. */
export const ALL_PROJECTS_COLUMNS =
  'ledger-columns [--ledger-template:minmax(170px,2fr)_var(--anchor-track)_52px_72px_46px_46px_minmax(72px,1fr)_64px_52px_84px_28px] @max-[1060px]:[--ledger-template:minmax(140px,2fr)_var(--anchor-track)_52px_72px_46px_minmax(54px,1fr)_62px_78px_28px] @max-[820px]:[--ledger-template:minmax(120px,1.6fr)_52px_72px_minmax(52px,1fr)_76px_28px]'

export const COMPANY_PROJECTS_COLUMNS =
  'ledger-columns [--ledger-template:minmax(170px,2fr)_var(--anchor-track)_52px_72px_46px_46px_minmax(72px,1fr)_64px_52px_84px] @max-[1060px]:[--ledger-template:minmax(140px,2fr)_var(--anchor-track)_52px_72px_46px_minmax(56px,1fr)_62px_78px] @max-[820px]:[--ledger-template:minmax(120px,1.6fr)_52px_72px_minmax(56px,1fr)_78px]'

const FLEXIBLE_COMPANY_TRACK = 'minmax(120px,1.1fr)'
const ANCHOR_CHARACTER_PIXELS = 6.8
const ANCHOR_CHIP_PADDING_PIXELS = 30
const SHORTEST_ANCHOR_TRACK_PIXELS = 120
const LONGEST_ANCHOR_TRACK_PIXELS = 260

/** The second track: wide enough for the longest anchor to read whole, or the company name's flexible track. */
export function anchorTrack(anchors: readonly string[], showsAnchor: boolean): string {
  if (!showsAnchor) return FLEXIBLE_COMPANY_TRACK
  const longest = anchors.reduce((most, anchor) => Math.max(most, anchor.length), 0)
  const wanted = Math.ceil(longest * ANCHOR_CHARACTER_PIXELS + ANCHOR_CHIP_PADDING_PIXELS)
  return `${Math.min(LONGEST_ANCHOR_TRACK_PIXELS, Math.max(SHORTEST_ANCHOR_TRACK_PIXELS, wanted))}px`
}
