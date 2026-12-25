---
name: Rekall
description: A dark ledger for driving Claude Code sessions: amber for what you do next, cyan for what you copy, status colours only for the state of a record.
colors:
  canvas: "#0d1017"
  surface: "#151922"
  surface-raised: "#1d2330"
  surface-hover: "#262d3c"
  border: "#2a3243"
  border-strong: "#3b4558"
  border-field: "#5e6a82"
  text: "#f2f5f9"
  text-muted: "#a3acba"
  text-subtle: "#8c96a6"
  accent: "#eaa43c"
  accent-strong: "#ffd88e"
  accent-deep: "#a8651a"
  accent-ink: "#2b1804"
  anchor: "#55c9ea"
  anchor-strong: "#a9ecfa"
  session: "#8a90ff"
  session-strong: "#b4b9ff"
  safe: "#3ddc97"
  warn: "#f3c04a"
  danger: "#fb7185"
  filed: "#8fa89d"
  epic: "#a99bff"
typography:
  display:
    fontFamily: "Fira Sans, ui-sans-serif, sans-serif"
    fontSize: "26px"
    fontWeight: 500
  heading:
    fontFamily: "Fira Sans, ui-sans-serif, sans-serif"
    fontSize: "19px"
    fontWeight: 500
  title:
    fontFamily: "Fira Sans, ui-sans-serif, sans-serif"
    fontSize: "15px"
    fontWeight: 600
  body:
    fontFamily: "Fira Sans, ui-sans-serif, sans-serif"
    fontSize: "13.5px"
    fontWeight: 400
  small:
    fontFamily: "Fira Sans, ui-sans-serif, sans-serif"
    fontSize: "12.5px"
    fontWeight: 400
  caption:
    fontFamily: "Fira Sans, ui-sans-serif, sans-serif"
    fontSize: "11.5px"
    fontWeight: 500
  anchor:
    fontFamily: "Fira Code Variable, ui-monospace, monospace"
    fontSize: "11.5px"
    fontWeight: 400
rounded:
  key: "3px"
  control: "5px"
  card: "8px"
  full: "9999px"
spacing:
  row: "36px"
  control: "32px"
  header: "48px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.control}"
    height: "32px"
    padding: "0 14px"
  button-secondary:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    height: "32px"
    padding: "0 14px"
  status-pill-review:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.full}"
    height: "22px"
    padding: "0 8px"
  anchor-chip:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.anchor}"
    rounded: "{rounded.key}"
  field:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    height: "32px"
  header-capsule:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-muted}"
    rounded: "{rounded.card}"
    height: "36px"
---

# Design System: Rekall

<!-- impeccable:design-map -->
Name: Rekall
Colors: primary: accent #eaa43c; secondary: anchor #55c9ea; tertiary: safe #3ddc97; neutral: canvas #0d1017; primary: accent-strong #ffd88e; primary: accent-deep #a8651a; primary: accent-ink #2b1804 (+16 more in the sidecar)
Fonts: Fira Sans (display, heading, title, body, small, caption); Fira Code Variable (anchor)
Type sizes: display 26px, heading 19px, title 15px, body 13.5px, small 12.5px, caption 11.5px, anchor 11.5px
Spacing: row 36px, control 32px, header 48px
Radius: key 3px, control 5px, card 8px, full 9999px
North Star: "The Night Ledger"
Rules:
- The One Amber Rule. On any screen exactly one thing is asking to be done, and it is the amber one.
- The Cyan Is Copyable Rule. Cyan means an anchor you can paste after `/rk`.
- The State Is Not Style Rule. Green, yellow and red describe a record.
- The Alarm Is Not A Count Rule. Red marks a record that failed or a risk that exists whatever you do, never a sum of things that wait and never a chip repeated down a list.
- The Eight Steps Rule. The scale has eight sizes and none between them; a bracketed pixel size is a bug and `design-tokens.spec.ts` fails on it.
- The Subtle Floor Rule. Text never goes below Subtle in contrast, and an opacity modifier is never used to quieten it.
- (+4 more)
Elevation:
- Raised: 0 1px 0 rgb(255 255 255 / 0.05), 0 6px 18px -6px rgb(0 0 0 / 0.6)
- Key: 0 1px 0 rgb(255 255 255 / 0.05), 0 1px 2px rgb(0 0 0 / 0.5)
- Well: inset 0 2px 4px rgb(0 0 0 / 0.5), 0 1px 0 rgb(255 255 255 / 0.035)
- Lift: 0 1px 2px rgb(0 0 0 / 0.55), 0 10px 22px -8px rgb(0 0 0 / 0.65)
- Modal: 0 40px 80px -24px rgb(0 0 0 / 0.9)
- Glow: 0 0 28px -6px
Don't:
- Don't introduce a palette, a typeface or a new token family; a redesign changes structure and hierarchy, never the world.
- Don't use amber, cyan or the status colours for decoration, series colours or selection that is not "here".
- Don't add a light theme or a mobile layout; both are out of scope.
- Don't put a bracketed font size, a bracketed radius, a numeric `duration-*`, a literal `cubic-bezier`, `transition-all` or a `prefers-reduced-motion` query in a component; the tokens spec fails on them.
- Don't let Claude's work read as accepted: only the console marks a step done, and the UI must make the claimed state legible as waiting.
Components (25): Buttons, Status Pill, Anchor Chip, Sub-navigation, Menu, Tree, Principle Map, Figure Strip, Projects Table, Project Sections Ledger, System Bar and Connections, Fields, Toast messages, Dialog Close Key, Project Export, Header Capsule, Provider Keycap, Run queue, Header Microphone, Dock, Talk Panel, Primary Button, Secondary Button, Field, Plan Tube
Full: .impeccable/design-full.md (read a section when you need its detail)
