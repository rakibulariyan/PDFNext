---
name: PDFFlow Precision
colors:
  surface: '#f9f9ff'
  surface-dim: '#d3daef'
  surface-bright: '#f9f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f1f3ff'
  surface-container: '#e9edff'
  surface-container-high: '#e1e8fd'
  surface-container-highest: '#dce2f7'
  on-surface: '#141b2b'
  on-surface-variant: '#434655'
  inverse-surface: '#293040'
  inverse-on-surface: '#edf0ff'
  outline: '#737686'
  outline-variant: '#c3c6d7'
  surface-tint: '#0053db'
  primary: '#004ac6'
  on-primary: '#ffffff'
  primary-container: '#2563eb'
  on-primary-container: '#eeefff'
  inverse-primary: '#b4c5ff'
  secondary: '#495c95'
  on-secondary: '#ffffff'
  secondary-container: '#acbfff'
  on-secondary-container: '#394c84'
  tertiary: '#943700'
  on-tertiary: '#ffffff'
  tertiary-container: '#bc4800'
  on-tertiary-container: '#ffede6'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#dbe1ff'
  primary-fixed-dim: '#b4c5ff'
  on-primary-fixed: '#00174b'
  on-primary-fixed-variant: '#003ea8'
  secondary-fixed: '#dbe1ff'
  secondary-fixed-dim: '#b4c5ff'
  on-secondary-fixed: '#00174b'
  on-secondary-fixed-variant: '#31447b'
  tertiary-fixed: '#ffdbcd'
  tertiary-fixed-dim: '#ffb596'
  on-tertiary-fixed: '#360f00'
  on-tertiary-fixed-variant: '#7d2d00'
  background: '#f9f9ff'
  on-background: '#141b2b'
  surface-variant: '#dce2f7'
typography:
  display-lg:
    fontFamily: Inter
    fontSize: 40px
    fontWeight: '700'
    lineHeight: 48px
    letterSpacing: -0.025em
  display-lg-mobile:
    fontFamily: Inter
    fontSize: 28px
    fontWeight: '700'
    lineHeight: 36px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Inter
    fontSize: 32px
    fontWeight: '600'
    lineHeight: 40px
    letterSpacing: -0.02em
  headline-lg-mobile:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.015em
  headline-md:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.015em
  headline-sm:
    fontFamily: Inter
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
    letterSpacing: -0.01em
  title-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 24px
    letterSpacing: -0.005em
  body-lg:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
    letterSpacing: 0em
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
    letterSpacing: 0em
  body-sm:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
    letterSpacing: 0em
  label-lg:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '500'
    lineHeight: 20px
    letterSpacing: 0em
  label-md:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.01em
  label-sm:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.02em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1.5rem
  margin: 2rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
---

## Brand & Style

This design system establishes a high-precision, trustworthy, and utilitarian visual language for a privacy-first B2B document productivity platform. Targeting professionals, legal teams, and enterprise workflows, the interface evokes calm authority, speed, and security.

The aesthetic draws from **Minimalism** and **Corporate / Modern** design movements, prioritizing clarity, crisp structural alignment, and functional density. Generic gradients, glassmorphism, and decorative clutter are strictly eliminated in favor of high-contrast typography, subtle 1px hairline borders, and purposeful whitespace. Every interaction should feel immediate, predictable, and engineered with Swiss-grid precision.

## Colors

The palette is anchored in a **light** color mode designed for extended document-handling sessions without visual fatigue.

- **Primary (`#2563EB`)**: A professional cobalt blue reserved for primary actions, active states, focus rings, and key interactive indicators.
- **Neutral (`#111827`)**: Deep navy-charcoal for primary headings, high-emphasis text, and primary icon strokes.
- **Surfaces & Borders**: The application canvas uses a soft neutral white (`#FAFBFC`) to create subtle separation from pure white (`#FFFFFF`) elevated cards, toolbars, and modals. Secondary body text uses `#4B5563`, while structural 1px borders use `#E5E7EB`.
- **Semantic States**: Use crisp, high-contrast semantic tones—emerald (`#10B981`) for completed conversions, amber (`#F59E0B`) for processing warnings, and crimson (`#EF4444`) for destructive actions or validation errors—paired with 10% opacity tinted backgrounds.

## Typography

`Inter` is used exclusively across headlines, body copy, and UI labels to maintain a cohesive, systematic, and utilitarian hierarchy. Tight negative letter-spacing on display and headline levels (`-0.025em` to `-0.01em`) creates a dense, editorial-grade presence, while tabular numerals (`font-variant-numeric: tabular-nums`) should be enabled for file sizes, page counts, and processing timers.

On mobile viewports, `display-lg` and `headline-lg` step down to `display-lg-mobile` (28px) and `headline-lg-mobile` (24px) to preserve comfortable reading widths and prevent awkward line wrapping.

## Layout & Spacing

The layout follows a **12-column fluid grid** anchored to an **8px (`0.5rem`) base spacing rhythm**. All component padding, stack gaps, and section margins align to multiples of 8px (with `0.25rem` / 4px reserved for tight inline icon-to-label pairing).

- **Desktop (`>= 1024px`)**: 12-column grid with `1.5rem` (24px) gutters and `2rem` (32px) outer margins, constrained to a `1280px` maximum content width for tool workspaces.
- **Tablet (`768px - 1023px`)**: 8-column grid with `1.5rem` gutters and `1.5rem` outer margins. Multi-pane toolbars collapse into stacked drawers.
- **Mobile (`< 768px`)**: 4-column grid with `1rem` (16px) gutters and `1rem` outer margins. Side-by-side comparison views reflow vertically.

## Elevation & Depth

Hierarchy is conveyed through a combination of **low-contrast outlines** and **crisp ambient shadows**—never heavy drop shadows or translucent blurs.

- **Base Canvas (`#FAFBFC`)**: Sits at elevation 0.
- **Elevated Surfaces (`#FFFFFF`)**: Cards, dropzones, and tool panels sit on pure white with a `1px solid #E5E7EB` hairline border and a subtle ambient shadow (`0 1px 2px 0 rgba(17, 24, 39, 0.05)`).
- **Floating Overlays**: Dropdowns, popovers, and modals use a slightly stronger crisp shadow (`0 4px 12px -2px rgba(17, 24, 39, 0.08), 0 0 0 1px #E5E7EB`) to separate cleanly from dense document previews.

## Shapes

The shape language uses controlled, predictable corner radii (`8px`–`12px`) to balance modern approachability with technical precision.

- **Standard Controls (`0.5rem` / 8px)**: Buttons, text inputs, select menus, and small badges use `0.5rem` roundedness.
- **Containers & Cards (`0.75rem` / 12px)**: Document dropzones, tool cards, and modal dialogs use `0.75rem` roundedness.
- **Pills & Tags**: Status indicators and filter chips may use full pill radii (`9999px`) only when distinguishing metadata from rectangular action buttons.

## Components

- **Buttons**: Primary buttons use `#2563EB` fill with `#FFFFFF` text, `0.5rem` radius, and `label-lg` typography; hover states darken to `#1D4ED8`. Secondary buttons use `#FFFFFF` fill, `1px solid #E5E7EB` border, and `#111827` text.
- **Chips**: Compact metadata tags (e.g., file format, encryption status) use `#FAFBFC` backgrounds with `1px solid #E5E7EB` borders and `label-md` text.
- **Lists**: File queue rows use `1px solid #E5E7EB` bottom dividers, `0.75rem` vertical padding, and clear left-to-right alignment: file icon, truncated filename (`title-md`), file size (`body-sm` tabular), and trailing action icons.
- **Checkboxes & Radio Buttons**: `16px` (`1rem`) controls with `1px solid #D1D5DB` borders, transitioning to `#2563EB` fill with a crisp white checkmark or inner dot when selected.
- **Input Fields**: `40px` height, `#FFFFFF` background, `1px solid #E5E7EB` border, and `0.5rem` radius. Focus states apply a `2px` `#2563EB` ring at 20% opacity alongside a `#2563EB` border.
- **Cards**: `#FFFFFF` surface, `1px solid #E5E7EB` border, `0.75rem` radius, and `1.5rem` (`space-lg`) internal padding.
- **PDF Dropzone**: A signature component featuring a dashed `1.5px` `#D1D5DB` border on `#FFFFFF` surface, `0.75rem` radius, and generous `2rem` (`space-xl`) padding; transitions to a `#2563EB` border and `#EFF6FF` tint on drag-over.