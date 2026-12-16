---
name: "UBO Platform — RegTech Design System"
description: "Enterprise multi-tenant B2B RegTech SaaS design system for continuous Ultimate Beneficial Ownership verification, multi-hop graph intelligence, and regulatory compliance."
---

## Overview

UBO is a B2B multi-tenant RegTech SaaS platform built for banks, fintechs, and law firms to unmask complex international shell company structures and maintain continuous compliance with global transparency mandates (FATF Rec. 24/25, EU AMLD6, US FinCEN CTA, UK PSC).

The visual language is **Corporate / Modern** with **Technical Precision**: high-clarity data hierarchy, crisp structural borders, disciplined whitespace, and strict semantic color discipline. Light Mode serves as the crisp daytime institutional workspace (`#F8FAFC` slate canvas with `#FFFFFF` elevated cards), while Dark Mode provides a low-glare investigative command surface (`#0B0F19` deep obsidian canvas with `#111827` cards) engineered for extended analyst and legal review sessions.

## Colors

The palette pairs an authoritative **Institutional Teal** primary (`#0F766E` light / `#14B8A6` dark) with **Trust Indigo** (`#4F46E5` light / `#818CF8` dark) for cryptographic attestation, regulatory badges, and trust structures. Semantic risk colors are strictly reserved for compliance states (Low, Medium, High, Critical) and never used decoratively.

- **Primary:** Institutional Teal — conveys forensic clarity, verification confidence, and primary actions.
- **Surfaces:** Cool Slate neutrals in Light Mode (`#F8FAFC` background, `#FFFFFF` cards, `#E2E8F0` borders) and Deep Obsidian in Dark Mode (`#0B0F19` background, `#111827` cards, `#1E293B` borders).
- **Risk & Trust Semantics:** Color-blind-safe status tokens always paired with explicit text labels and icons.

```yaml
colors:
  light:
    primary: "#0F766E"
    on-primary: "#FFFFFF"
    primary-container: "#CCFBF1"
    on-primary-container: "#0F766E"
    surface: "#F8FAFC"
    on-surface: "#0F172A"
    surface-container: "#FFFFFF"
    surface-container-low: "#F1F5F9"
    on-surface-variant: "#475569"
    outline: "#E2E8F0"
    outline-strong: "#CBD5E1"
    trust: "#4F46E5"
    on-trust: "#FFFFFF"
    trust-container: "#EEF2FF"
    on-trust-container: "#3730A3"
    risk-low: "#10B981"
    risk-low-bg: "#ECFDF5"
    risk-low-text: "#065F46"
    risk-medium: "#F59E0B"
    risk-medium-bg: "#FFFBEB"
    risk-medium-text: "#92400E"
    risk-high: "#EA580C"
    risk-high-bg: "#FFF7ED"
    risk-high-text: "#9A3412"
    risk-critical: "#DC2626"
    risk-critical-bg: "#FEF2F2"
    risk-critical-text: "#991B1B"
  dark:
    primary: "#14B8A6"
    on-primary: "#0B0F19"
    primary-container: "#134E4A"
    on-primary-container: "#99F6E4"
    surface: "#0B0F19"
    on-surface: "#F8FAFC"
    surface-container: "#111827"
    surface-container-low: "#161F33"
    on-surface-variant: "#94A3B8"
    outline: "#1E293B"
    outline-strong: "#334155"
    trust: "#818CF8"
    on-trust: "#0B0F19"
    trust-container: "#1E1B4B"
    on-trust-container: "#C7D2FE"
    risk-low: "#34D399"
    risk-low-bg: "#064E3B"
    risk-low-text: "#A7F3D0"
    risk-medium: "#FBBF24"
    risk-medium-bg: "#451A03"
    risk-medium-text: "#FDE68A"
    risk-high: "#FB923C"
    risk-high-bg: "#431407"
    risk-high-text: "#FED7AA"
    risk-critical: "#EF4444"
    risk-critical-bg: "#450A0A"
    risk-critical-text: "#FECACA"
```

## Typography

UBO uses **Inter** for UI headings, navigation, and body copy, paired with **JetBrains Mono** for cryptographic hashes (SHA-256), entity IDs, LEI codes, ownership percentages, and SLA metrics. All numeric metrics and tabular data enforce `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "Inter"
    fontSize: 48px
    fontWeight: 700
    lineHeight: 56px
    letterSpacing: -0.025em
  display-lg-mobile:
    fontFamily: "Inter"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 40px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: "Inter"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 40px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: "Inter"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.015em
  headline-sm:
    fontFamily: "Inter"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.01em
  body-lg:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0em
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0em
  body-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0em
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0em
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.02em
  label-sm:
    fontFamily: "Inter"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.04em
  mono-md:
    fontFamily: "JetBrains Mono"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0em
  mono-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0em
```

## Layout & Spacing

All Suite 1 screens target a **1440px Desktop Web App** widescreen SaaS layout with a centered `1280px` max-width content container (`80px` horizontal breathing room at `1440px`), 12-column CSS Grid, and a strict `4px`/`8px` spatial rhythm.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section-sm: 48px
  section-lg: 72px
  page-x: 40px
```

## Elevation & Depth

UBO relies on **Crisp Hairline Outlines & Tonal Layering** rather than heavy drop shadows. Cards sit cleanly on `#FFFFFF` (Light) or `#111827` (Dark) with `1px` borders (`#E2E8F0` / `#1E293B`), reserving subtle elevation only for sticky navigation bars and interactive graph inspector popovers.

## Shapes

Sharp, disciplined corner radii reinforce institutional trustworthiness: `6px` for buttons and form inputs, `8px` for cards and documentation panels, `12px` for hero interactive graph containers, and `9999px` for status pills and regulatory badges.

```yaml
rounded:
  sm: 4px
  DEFAULT: 6px
  md: 8px
  lg: 12px
  xl: 16px
  full: 9999px
```

## Motion & Micro-interaction

Interactions are crisp, immediate, and restrained. Hover states, theme transitions, and table/TOC active indicators respond within `150ms`. Nothing loops or pulses unless representing an active live Kafka telemetry stream.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone:** Authoritative, precise, regulator-ready. Avoid marketing fluff ("Seamlessly", "Reimagine"); state measurable engineering and compliance facts (`10-hop Neo4j traversal`, `< 800ms p95`, `99.95% uptime SLA`, `AES-256-GCM`).
- **Terminology:** Use canonical PRD terms: *Ultimate Beneficial Owner (UBO)*, *Enhanced Due Diligence (EDD)*, *Money Laundering Reporting Officer (MLRO)*, *Senior Managing Official (SMO)*, *Maker-Checker 4-Eyes*, *Legal Hold*.
- **Actions:** Verb-first, outcome-specific CTAs: *Book Demo*, *Request Enterprise Sandbox*, *Client Portal Sign In*, *Verify Entity Chain*.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
