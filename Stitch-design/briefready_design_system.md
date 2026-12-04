---
name: "BriefReady — Evidence-First Scope & Requirement System"
description: "A dark-first, high-precision B2B SaaS design system built on deep navy surfaces, restrained electric-blue accents, and semantic requirement-status tokens."
---

## Overview

BriefReady is an AI-powered project requirement analysis and scope management platform for software teams, agencies, freelancers, and project managers. The visual language is **Minimalist Corporate & Technical**: disciplined, calm, and high-trust—designed for sustained analytical work rather than conversational chat. Every visual decision reinforces the core principle: *No invented requirements. No hidden assumptions. Every decision has a clear status.*

The primary experience uses a **dark theme** anchored in deep navy and charcoal surfaces (`#11131B` to `#282A32`) to reduce eye strain during long requirement reviews, with a complete **light theme** alternative for bright environments and client-facing document exports.

## Colors

The palette pairs deep navy-charcoal neutrals with restrained electric-blue primary accents (`#2563EB` / `#B4C5FF`) and five strict semantic status families. Semantic colors carry requirement or decision state only—never decorative flair.

- **Primary:** Restrained electric blue for primary CTAs, active navigation indicators, and focus rings.
- **Confirmed (Green):** Explicitly stated in the original client request.
- **Unclear (Amber):** Mentioned in the request but ambiguous; requires clarification or review.
- **Conflict (Red):** Contradictory statements within the request or across stakeholders; also used for Blocker clarifications.
- **Missing (Neutral Grey):** Not mentioned in the original request; no source evidence exists.
- **AI Suggestion (Blue):** Model-proposed interpretations, clearly separated from confirmed client evidence.

```yaml
colors:
  light:
    primary: "#004AC6"
    on-primary: "#FFFFFF"
    primary-container: "#2563EB"
    on-primary-container: "#EEEFFF"
    secondary: "#495C95"
    on-secondary: "#FFFFFF"
    secondary-container: "#ACBFFF"
    on-secondary-container: "#394C84"
    tertiary: "#943700"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#BC4800"
    on-tertiary-container: "#FFEDE6"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FAF8FF"
    on-background: "#191B23"
    surface: "#FAF8FF"
    surface-dim: "#D9D9E5"
    surface-bright: "#FAF8FF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F3F3FE"
    surface-container: "#EDEDF9"
    surface-container-high: "#E7E7F3"
    surface-container-highest: "#E1E2ED"
    on-surface: "#191B23"
    surface-variant: "#DFE1F4"
    on-surface-variant: "#434655"
    outline: "#737686"
    outline-variant: "#C3C6D7"
    inverse-surface: "#2E3039"
    inverse-on-surface: "#F0F0FB"
    inverse-primary: "#B4C5FF"
    confirmed: "#15803D"
    on-confirmed: "#FFFFFF"
    confirmed-container: "#DCFCE7"
    on-confirmed-container: "#14532D"
    unclear: "#B45309"
    on-unclear: "#FFFFFF"
    unclear-container: "#FEF3C7"
    on-unclear-container: "#78350F"
    conflict: "#B91C1C"
    on-conflict: "#FFFFFF"
    conflict-container: "#FEE2E2"
    on-conflict-container: "#7F1D1D"
    missing: "#4B5563"
    on-missing: "#FFFFFF"
    missing-container: "#F3F4F6"
    on-missing-container: "#1F2937"
    ai-suggestion: "#1D4ED8"
    on-ai-suggestion: "#FFFFFF"
    ai-suggestion-container: "#DBEAFE"
    on-ai-suggestion-container: "#1E3A8A"
  dark:
    primary: "#B4C5FF"
    on-primary: "#002A78"
    primary-container: "#2563EB"
    on-primary-container: "#EEEFFF"
    secondary: "#B4C5FF"
    on-secondary: "#182D63"
    secondary-container: "#33467E"
    on-secondary-container: "#A4B6F5"
    tertiary: "#FFB596"
    on-tertiary: "#581E00"
    tertiary-container: "#BC4800"
    on-tertiary-container: "#FFEDE6"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#11131B"
    on-background: "#E1E2ED"
    surface: "#11131B"
    surface-dim: "#11131B"
    surface-bright: "#373942"
    surface-container-lowest: "#0C0E16"
    surface-container-low: "#191B23"
    surface-container: "#1D1F27"
    surface-container-high: "#282A32"
    surface-container-highest: "#32343D"
    on-surface: "#E1E2ED"
    surface-variant: "#434655"
    on-surface-variant: "#C3C6D7"
    outline: "#8D90A0"
    outline-variant: "#434655"
    inverse-surface: "#E1E2ED"
    inverse-on-surface: "#2E3039"
    inverse-primary: "#0053DB"
    confirmed: "#4ADE80"
    on-confirmed: "#052E16"
    confirmed-container: "#14532D"
    on-confirmed-container: "#BBF7D0"
    unclear: "#FBBF24"
    on-unclear: "#451A03"
    unclear-container: "#78350F"
    on-unclear-container: "#FEF3C7"
    conflict: "#F87171"
    on-conflict: "#450A0A"
    conflict-container: "#7F1D1D"
    on-conflict-container: "#FEE2E2"
    missing: "#9CA3AF"
    on-missing: "#111827"
    missing-container: "#374151"
    on-missing-container: "#E5E7EB"
    ai-suggestion: "#60A5FA"
    on-ai-suggestion: "#172554"
    ai-suggestion-container: "#1E3A8A"
    on-ai-suggestion-container: "#DBEAFE"
```

## Typography

**Inter** handles all interface text, navigation, headings, and prose briefs for crisp legibility at compact sizes. **JetBrains Mono** is reserved strictly for evidence quotations, requirement IDs (`REQ-014`), character offsets (`[chars 412–489]`), conflict identifiers (`CONF-02`), and technical metadata. Numeric metrics and timestamps use `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "Inter"
    fontSize: 36px
    fontWeight: 600
    lineHeight: 44px
    letterSpacing: -0.75px
  display-lg-mobile:
    fontFamily: "Inter"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 36px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Inter"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.4px
  headline-md:
    fontFamily: "Inter"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.2px
  headline-sm:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.1px
  body-lg:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 21px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Inter"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.2px
  mono-md:
    fontFamily: "JetBrains Mono"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
```

## Layout & Spacing

BriefReady is **desktop-first at 1440px** using a persistent 240px left sidebar, a 56px top context bar, and a fluid main workspace built on CSS Grid. A strict **4px/8px spacing scale** keeps dense analytical tables, split-panel evidence views, and document canvases aligned. Below `1024px`, the sidebar collapses into a toggleable drawer and split-panel views stack vertically.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

Depth is communicated through **tonal surface layering** (`surface-container-lowest` -> `surface-container-low` -> `surface-container` -> `surface-container-high`) paired with subtle `1px` `outline-variant` borders. Avoid heavy drop shadows, glassmorphism (`backdrop-blur`), neon glows, or decorative gradients. Modals and dropdowns may use a restrained ambient shadow (`0 8px 24px rgba(0, 0, 0, 0.35)`).

## Shapes

Containers, cards, inputs, and buttons favor clean **8px–12px** rounded corners to feel modern and approachable without losing technical precision. Status badges and pills use `full` (`9999px`) or `sm` (`6px`) depending on density.

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 10px
  lg: 12px
  xl: 16px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, functional, and understated. Hover and focus transitions resolve in `100ms`, while panels and drawers enter in `200ms`. No decorative or looping animations.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Precise, objective, analytical, and transparent. Never use hype ("Seamlessly", "Reimagine", "AI magic").
- **Capitalisation:** Sentence case for headings, buttons, labels, and menu items (`New analysis`, `Analyse request`, `Record client response`). Proper nouns and status badges use title case (`Confirmed`, `Unclear`, `Conflict`, `Missing`).
- **Terminology:** Always distinguish *Client evidence* (verbatim from the source request) from *AI suggestion* (model-proposed interpretation) and *Proposal* (user-accepted suggestion awaiting client sign-off).
- **Action labels:** Verb + object (`Analyse Request`, `Record Client Response`, `Accept as Proposal`, `Export Markdown`).
- **Missing & empty states:** Explicitly state what is absent (`No source evidence — not mentioned in the original request.`) and offer the single next action.
- **Numbers & dates:** Use `tabular-nums` for all counts, offsets, confidence percentages, and ISO/short dates (`Dec 4, 2026`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
