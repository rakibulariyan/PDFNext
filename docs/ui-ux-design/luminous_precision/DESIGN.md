---
name: Luminous Precision
colors:
  surface: '#faf8ff'
  surface-dim: '#d2d9f4'
  surface-bright: '#faf8ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f2f3ff'
  surface-container: '#eaedff'
  surface-container-high: '#e2e7ff'
  surface-container-highest: '#dae2fd'
  on-surface: '#131b2e'
  on-surface-variant: '#434655'
  inverse-surface: '#283044'
  inverse-on-surface: '#eef0ff'
  outline: '#737686'
  outline-variant: '#c3c6d7'
  surface-tint: '#0053db'
  primary: '#004ac6'
  on-primary: '#ffffff'
  primary-container: '#2563eb'
  on-primary-container: '#eeefff'
  inverse-primary: '#b4c5ff'
  secondary: '#4b41e1'
  on-secondary: '#ffffff'
  secondary-container: '#645efb'
  on-secondary-container: '#fffbff'
  tertiary: '#005a89'
  on-tertiary: '#ffffff'
  tertiary-container: '#0073ae'
  on-tertiary-container: '#e7f2ff'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#dbe1ff'
  primary-fixed-dim: '#b4c5ff'
  on-primary-fixed: '#00174b'
  on-primary-fixed-variant: '#003ea8'
  secondary-fixed: '#e2dfff'
  secondary-fixed-dim: '#c3c0ff'
  on-secondary-fixed: '#0f0069'
  on-secondary-fixed-variant: '#3323cc'
  tertiary-fixed: '#cce5ff'
  tertiary-fixed-dim: '#93ccff'
  on-tertiary-fixed: '#001d31'
  on-tertiary-fixed-variant: '#004b73'
  background: '#faf8ff'
  on-background: '#131b2e'
  surface-variant: '#dae2fd'
typography:
  display:
    fontFamily: Geist
    fontSize: 3.5rem
    fontWeight: '600'
    lineHeight: '1.1'
    letterSpacing: -0.035em
  headline-lg:
    fontFamily: Geist
    fontSize: 2.5rem
    fontWeight: '600'
    lineHeight: '1.15'
    letterSpacing: -0.025em
  headline-lg-mobile:
    fontFamily: Geist
    fontSize: 1.875rem
    fontWeight: '600'
    lineHeight: '1.2'
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Geist
    fontSize: 1.75rem
    fontWeight: '600'
    lineHeight: '1.25'
    letterSpacing: -0.02em
  headline-sm:
    fontFamily: Geist
    fontSize: 1.25rem
    fontWeight: '500'
    lineHeight: '1.3'
    letterSpacing: -0.015em
  body-lg:
    fontFamily: Geist
    fontSize: 1.125rem
    fontWeight: '400'
    lineHeight: '1.5'
    letterSpacing: -0.01em
  body-md:
    fontFamily: Geist
    fontSize: 0.9375rem
    fontWeight: '400'
    lineHeight: '1.5'
    letterSpacing: -0.005em
  body-sm:
    fontFamily: Geist
    fontSize: 0.8125rem
    fontWeight: '400'
    lineHeight: '1.45'
    letterSpacing: 0em
  label-md:
    fontFamily: Geist
    fontSize: 0.875rem
    fontWeight: '500'
    lineHeight: '1.2'
    letterSpacing: -0.005em
  label-sm:
    fontFamily: Geist
    fontSize: 0.75rem
    fontWeight: '500'
    lineHeight: '1.2'
    letterSpacing: 0em
  telemetry-md:
    fontFamily: JetBrains Mono
    fontSize: 0.8125rem
    fontWeight: '500'
    lineHeight: '1.3'
    letterSpacing: -0.02em
  telemetry-sm:
    fontFamily: JetBrains Mono
    fontSize: 0.6875rem
    fontWeight: '500'
    lineHeight: '1.2'
    letterSpacing: 0.02em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  gutter-md: 1.5rem
  gutter-lg: 2rem
  margin: 1rem
  margin-md: 2rem
  margin-lg: 3rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 0.75rem
  space-lg: 1.25rem
  space-xl: 2rem
---

## Brand & Style

This design system embodies high-craft digital engineering, precision telemetry, and deliberate utility. Inspired by modern developer-first and financial powerhouses, the interface evokes focus, high fidelity, and effortless command. 

The aesthetic is ultra-sleek light mode minimalism intersected with technical structuralism:
- **Atmosphere:** Clean, clinical, yet warm and tactile. Surfaces feel like physical micro-milled ceramic sheets and frosted sapphire panels layered under clean daylight.
- **Personality:** Authoritative, razor-sharp, frictionless, and sophisticated.
- **Visual Tenets:** Hairline 1px borders, subtle luminous gradients, translucent backdrop filters, crisp mono-inspired telemetry chips, and deeply saturated typography designed for sustained technical workflows.

## Colors

The palette balances clean architectural light foundations with hyper-dense typography and vivid electric accents.

### Canvas & Surface Hierarchy
- **Base Canvas (`#F8FAFC`):** Alabaster base ground providing subtle distinction against pure white containers.
- **Raised Surface (`#FFFFFF`):** High-craft porcelain white for interactive cards, sheets, dialogs, and popovers.
- **Sunken / Inset (`#F1F5F9`):** Recessed containers, input wells, segmented controller tracks, and code execution blocks.

### Ink & Structure
- **Primary Ink (`#0F172A`):** Obsidian navy for primary titles, critical labels, and bold values.
- **Muted Ink (`#334155`):** Slate body copy and descriptive metadata.
- **Tertiary Ink (`#64748B`):** Supporting micro-copy, timestamps, and placeholders.
- **Micro-Border (`rgba(15, 23, 42, 0.08)`): Ubiquitous hairline containment lines preserving structure without optical noise.
- **Subtle Highlight Line (`rgba(255, 255, 255, 0.8)`): Inset top-edge specular highlight on cards and buttons.

### Accents & Telemetry
- **Electric Cobalt (`#2563EB`):** Primary interactions, focus indicators, active states, and dominant key metrics.
- **Indigo Spectral (`#4F46E5`):** Secondary accents, hover transitions, and badge anchors.
- **Luminous Cerulean (`#0284C7`):** Tertiary telemetry, live execution states, and data visualizations.

## Typography

The typographic hierarchy enforces extreme clarity and data density through Geist and JetBrains Mono. 

- **Geist** handles brand narratives, titles, and continuous reading. Negative tracking is applied on all headline sizes (`-0.035em` to `-0.015em`) to produce the distinctive tightly kerned, mechanical appearance characteristic of modern high-craft tooling.
- **JetBrains Mono** is reserved exclusively for numbers, code blocks, technical telemetry, keyboard shortcuts, status badges, and analytical values. This separation ensures cognitive clarity when switching between descriptive narrative and tabular execution data.

## Layout & Spacing

The layout is built on a 12-column responsive fluid grid governed by strict mathematical rhythm.

### Grid & Breakpoints
- **Mobile (< 768px):** 4-column layout with `margin: 1rem` and `gutter: 1rem`. Component density remains high to minimize vertical drift.
- **Tablet (768px - 1199px):** 8-column layout with `margin-md: 2rem` and `gutter-md: 1.5rem`. Toolbars and side rails collapse into compact floating command strips.
- **Desktop (≥ 1200px):** 12-column grid capped at a maximum container width of `1440px`, with `margin-lg: 3rem` and `gutter-lg: 2rem`. Multi-panel workspaces, telemetry streams, and inspector docks align along common internal vector lines.

### Vertical Rhythm & Density
Inner component density is compact and intentional. Padding follows a strict 4px/8px modular base scale (`space-xs` through `space-xl`). Micro-components (telemetry tags, segmented controls, input fields) preserve high vertical data density, keeping active information above the fold.

## Elevation & Depth

Visual hierarchy does not rely on heavy drop shadows. Depth is achieved via multi-layered surface illumination, razor-thin borders, and delicate ambient occlusions.

### Depth Rules
- **Base Layer:** Canvas `#F8FAFC` remains unbordered.
- **Surface Elevation 1 (Cards, Tables, Panels):** Pure `#FFFFFF` surface accompanied by a `1px solid rgba(15, 23, 42, 0.08)` border and a compound ambient shadow:
  - `box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 12px rgba(15, 23, 42, 0.03);`
- **Surface Elevation 2 (Dropdowns, Command Menus, Modals):** Translucent porcelain sheet (`rgba(255, 255, 255, 0.88)`) paired with `backdrop-filter: blur(16px) saturate(180%)`, a crisp micro-border `1px solid rgba(15, 23, 42, 0.1)`, and floating depth:
  - `box-shadow: 0 10px 30px -4px rgba(15, 23, 42, 0.08), 0 4px 8px -2px rgba(15, 23, 42, 0.04);`
- **Inner Specular Stroke:** Critical callout buttons and primary cards feature an internal top-inset hairline (`box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6)`), evoking beveled, laser-cut glass.

## Shapes

The design system employs **Rounded (Level 2)** geometry:
- Standard elements (buttons, inputs, tooltips, list items) use `0.5rem` (8px).
- Intermediate cards, flyout menus, and command palettes use `rounded-lg` (`1rem` / 16px).
- Modal dialogues, preview canvases, and prominent hero feature boards use `rounded-xl` (`1.5rem` / 24px).
- Status dots, icon containers within telemetry chips, and full-pill filters transition to complete circular radii (`9999px`) to visually signal pill-state encapsulation.

## Components

### Buttons
- **Primary:** Background gradient from `#2563EB` to `#1D4ED8`. Text `#FFFFFF` (`label-md`). Box shadow: `0 1px 2px rgba(37, 99, 235, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.2)`. Border: `1px solid rgba(29, 78, 216, 0.8)`. Hover increases brightness by 4%.
- **Secondary / Ghost:** Background `#FFFFFF`. Text `#0F172A`. Border: `1px solid rgba(15, 23, 42, 0.08)`. Box shadow: `0 1px 2px rgba(15, 23, 42, 0.04)`. Hover background: `#F8FAFC`.
- **Destructive:** Soft red tint background (`#FEF2F2`), border `rgba(239, 68, 68, 0.2)`, text `#DC2626`.

### Inputs & Text Areas
- Background `#FFFFFF` or sunken `#F8FAFC`. Height `36px` for high-density operation.
- Border: `1px solid rgba(15, 23, 42, 0.12)`.
- Typography: Geist `body-md` (`#0F172A`), placeholder `#94A3B8`.
- Focus State: Border transitions to `#2563EB`, backed by a crisp focus ring: `box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.15)`.

### Telemetry Chips & Micro-Badges
- Built using `telemetry-sm` (`JetBrains Mono`). Height `22px`, internal padding `space-xs space-sm`.
- Container uses high-translucency backdrops (`rgba(241, 245, 249, 0.8)`) with micro-borders (`1px solid rgba(15, 23, 42, 0.08)`).
- Status variant: Incorporates a 6px glowing indicator dot (e.g., `#10B981` with `box-shadow: 0 0 6px #10B981`).

### Cards & Panels
- Background `#FFFFFF` with `rounded-lg` (16px) curvature.
- Header zones contain hairline division borders (`border-bottom: 1px solid rgba(15, 23, 42, 0.06)`).
- Actionable cards exhibit a micro-lift on hover: shadow smoothly shifts from Elevation 1 to Elevation 2 with a `-1px` transform transition over 150ms.

### Checkboxes & Radios
- Size `16px x 16px` with `0.25rem` radius for checkboxes and full circular for radios.
- Unchecked: `#FFFFFF` fill with `1px solid rgba(15, 23, 42, 0.2)`.
- Checked: Electric cobalt (`#2563EB`) fill with white checkmark icon (`stroke-width: 2.5`), accompanied by a soft colored outer glow.

### Command Menu (Palette)
- Centered overlay modal inspired by Raycast: max width `640px`, backdrop blur `20px`, surface `rgba(255, 255, 255, 0.95)`.
- Search field with embedded inline shortcuts (`kbd` tags using `JetBrains Mono` with micro-borders and soft shadows).
- Fast list items with smooth selection highlight (`background: #F1F5F9`, rounded `6px`).