---
name: Partidas Pro
description: The pelada's own sports section, printed at night, where green marks only what is live.
colors:
  lime: "#ccff00"
  lime-hover: "#dcff4d"
  lime-ink: "#0b0f00"
  ink: "#07090c"
  ink-2: "#0d1116"
  ink-3: "#151a21"
  paper: "#f2f2ee"
  paper-2: "#b9bdb6"
  paper-3: "#868b85"
  rule: "#262c33"
  rule-strong: "#3a414a"
typography:
  display:
    fontFamily: "Big Shoulders, Arial Narrow, sans-serif"
    fontSize: "clamp(3.4rem, 8.4vw, 6rem)"
    fontWeight: 900
    lineHeight: 0.9
    letterSpacing: "-0.01em"
  headline-lead:
    fontFamily: "Big Shoulders, Arial Narrow, sans-serif"
    fontSize: "clamp(2.8rem, 7vw, 5.5rem)"
    fontWeight: 900
    lineHeight: 0.9
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "Big Shoulders, Arial Narrow, sans-serif"
    fontSize: "clamp(2.4rem, 5.4vw, 4.25rem)"
    fontWeight: 900
    lineHeight: 0.9
    letterSpacing: "-0.01em"
  headline-sm:
    fontFamily: "Big Shoulders, Arial Narrow, sans-serif"
    fontSize: "clamp(2rem, 3.6vw, 3rem)"
    fontWeight: 900
    lineHeight: 0.9
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Big Shoulders, Arial Narrow, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 800
    lineHeight: 1
  dek:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "clamp(1.05rem, 1.6vw, 1.25rem)"
    fontWeight: 400
    lineHeight: 1.55
  body:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.65
  numeric:
    fontFamily: "Geist Mono, ui-monospace, monospace"
    fontSize: "0.9375rem"
    fontWeight: 400
    fontFeature: "tnum"
  label:
    fontFamily: "Geist Mono, ui-monospace, monospace"
    fontSize: "0.6875rem"
    fontWeight: 500
    letterSpacing: "0.06em"
rounded:
  button: "6px"
  box: "10px"
  mark: "13px"
  dot: "50%"
spacing:
  gutter: "24px"
  page-inset: "20px"
  box-pad: "16px"
  head-gap: "48px"
  section: "96px"
  section-mobile: "72px"
components:
  button-primary:
    backgroundColor: "{colors.lime}"
    textColor: "{colors.lime-ink}"
    rounded: "{rounded.button}"
    padding: "0 26px"
    height: "52px"
  button-primary-hover:
    backgroundColor: "{colors.lime-hover}"
    textColor: "{colors.lime-ink}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.paper}"
    rounded: "{rounded.button}"
    padding: "0 26px"
    height: "52px"
  button-small:
    rounded: "{rounded.button}"
    padding: "0 18px"
    height: "44px"
  live-match-box:
    backgroundColor: "{colors.ink-2}"
    textColor: "{colors.paper}"
    rounded: "{rounded.box}"
    padding: "{spacing.box-pad}"
  standings-table:
    textColor: "{colors.paper-2}"
    typography: "{typography.numeric}"
  sample-label:
    textColor: "{colors.paper-3}"
    typography: "{typography.label}"
  global-header:
    backgroundColor: "{colors.ink}"
    height: "56px"
  site-footer:
    backgroundColor: "{colors.ink}"
---

# Design System: Partidas Pro

## Overview

**Creative North Star: "The Monday Sports Section"**

The marketing surface reads as the morning-after edition of the pelada: a sports section the app itself writes, with result box, drawn teams, rotation rules, standings and top scorers. It is newsprint printed at night: graphite ground with an almost invisible halftone dot screen, horizontal rules instead of cards, columns locked to a 12-column table grid. Proof is always the product's own output, set as labeled sample data, never a phone mockup or testimonials.

Density is editorial: big condensed uppercase headlines in a single color, a Geist standfirst, and tabular mono numerals that behave like a printed results page. Structure comes from rules (a paper double rule over every table and list head, hairline rules between rows), not from containers. One element is allowed to be a raised object: the live match box, the "cover photo" of the edition. The site chrome (header and footer) sits on the same ink ground, so the edition runs edge to edge.

Lime is the brand color (a durable commitment in PRODUCT.md), and it is rationed to what is happening now or what to do next: the live indicator, the leading score, the primary call to action, selection and focus, and "PRO" in the wordmark. Everything else, including headlines, leaders and icons, is paper.

**Key Characteristics:**
- Night newsprint: ink #07090c ground with a 5px halftone dot screen at 3.5% paper opacity, carried into header and footer.
- Rules, not cards: a paper double rule (3px + 1px at a 6px offset) heads every table and list; 1px hairlines separate rows and sections.
- Condensed uppercase Big Shoulders headlines at 900, line-height 0.9, one color, four sizes.
- Every number is Geist Mono with tabular figures.
- Lime only on live state, the leading score, the primary action, selection/focus, and "PRO".
- One raised object per view: the live match box.

## Colors

A near-black graphite page, three steps of off-white "paper" for text hierarchy, two rule greys, and one acid lime.

### Primary
- **Live Lime** (lime): the brand color, on exactly five things: the primary button fill, the live dot and "AO VIVO" label, the leading score digit, the focus ring and text selection, and "PRO" in the logo lockup (plus the logo mark's ground).
- **Lime Flash** (lime-hover): primary button hover only.
- **Lime Ink** (lime-ink): text on lime fills (button label, selection text).

### Neutral
- **Night Graphite** (ink): page ground, global header ground (at 90% opacity with backdrop blur), footer ground; also the knockout ink inside the logo mark.
- **Box Graphite** (ink-2): the live match box surface.
- **Footer Graphite** (ink-3): the "next team up" strip at the foot of the match box.
- **Newsprint White** (paper): headlines, primary text, double rules, scorer dots, emphasized values, the goalkeeper position tag (at 700), and the leader row in standings and scorers (at 600).
- **Standfirst Grey** (paper-2): dek, body copy, secondary table cells, rule descriptions, the callout icon.
- **Agate Grey** (paper-3): labels, mono column heads, position tags, rank numbers, step counters, struck-through "before" text, fine print.
- **Hairline** (rule): row dividers, section dividers, internal box seams.
- **Strong Hairline** (rule-strong): ghost button border, match box border, table header underline.

### Named Rules
**The Live Green Rule.** Lime marks only live state, the leading score, the primary action, selection/focus, and "PRO" in the wordmark. Never headlines or headline accents, never the table leader or rank 1, never position tags, step counters, icons, section backgrounds or decorative fills. A leader is shown with paper weight, not color.

**The Paper Hierarchy Rule.** Text hierarchy is carried by three paper steps (paper, paper-2, paper-3), never by opacity on white.

## Typography

**Display Font:** Big Shoulders (fallback Arial Narrow), weights 600/800/900 loaded
**Body Font:** Geist (fallback system-ui)
**Label/Mono Font:** Geist Mono (fallback ui-monospace)

**Character:** A condensed tabloid sports face shouting the headline, a calm grotesque explaining it, and an agate-style mono carrying every figure.

### Hierarchy
- **Display** (900, clamp 3.4–6rem, 0.9, uppercase, balanced): the page headline; the closing headline runs clamp(3.6rem, 10vw, 6rem).
- **Headline Lead** (900, clamp 2.8–5.5rem, 0.9, uppercase): the lead story's section head (the draw), spanning 10/12 with its body below at 6/12.
- **Headline** (900, clamp 2.4–4.25rem, 0.9, uppercase): standard section heads, 7/12 beside a 5/12 body paragraph.
- **Headline Small** (900, clamp 2–3rem, 0.9, uppercase): minor sections (the index), set alone without a body paragraph.
- **Title** (800, 1.375–1.625rem, 1, uppercase): team names, table captions, index terms, rule names; 1.5rem for drawn-team heads.
- **Score** (900, 4.5rem; 3.5rem on mobile, tabular): the scoreline. Separator at 2rem/600 in agate.
- **Dek** (400, clamp 1.05–1.25rem, 1.55, max 34em, paper-2): the standfirst under the display headline.
- **Body** (400, 1rem, 1.65, max 62ch, paper-2).
- **Numeric** (Geist Mono, tabular-nums): every table value, clock, level, count.
- **Label** (Geist Mono 500, 0.6875–0.75rem, 0.06em tracking, uppercase, paper-3): folio, table column heads, sample-data notes, player counts.

### Named Rules
**The Tabular Figures Rule.** Any number a visitor might compare (score, clock, level, points, goals) is set in Geist Mono with `font-variant-numeric: tabular-nums`.

**The One-Ink Headline Rule.** Headlines are a single paper color at every level. Emphasis comes from size step (display, lead, standard, small), never from a second color on part of the line.

**The Fio Over Kicker Rule.** Section structure is rule + headline + body. Nothing small sits above a headline; the double rule does that job.

## Layout

A 1200px column (`min(1200px, 100% - 40px)`) on a 12-column grid with 24px gutters. The hero splits copy 7/12 and live box 5/12; standard section heads split headline 7/12 and body 5/12, aligned to the baseline end; the lead head runs the headline across 10/12 with body under it at 6/12; the season block splits standings 7/12 and scorers 4/12 starting at column 9. A mono folio (edition name left, today's long date right) sits above the double rule at the top of the page. A fixed 56px global header sits above everything; content is offset by its height plus the safe-area inset.

Sections are 96px tall-padded (72px under 680px) and separated by a 1px hairline; section heads keep 48px below. Below 960px every split collapses to full width (hero box drops under the copy with 48px gap; index goes 3 to 2 columns). Below 680px the drawn-teams row stacks, comparison and rule tables become stacked blocks (the double rule moves to the first block), the index goes single-column, the folio drops its subtitle and switches to a short date (abbreviated weekday, day, abbreviated month), and CTAs go full width. Below 640px the header shows the logo mark alone.

## Elevation & Depth

Flat by default. Depth comes from the halftone screen on the ground and from tonal steps (ink, ink-2, ink-3), not shadows. The single exception is the live match box, which lifts off the page as the edition's cover photo. The fixed header separates by translucency (ink at 90% with backdrop blur), not by shadow.

### Shadow Vocabulary
- **Cover Lift** (`box-shadow: 0 30px 60px -30px rgba(0,0,0,0.8), 0 2px 6px rgba(0,0,0,0.4)`): live match box only.

### Named Rules
**The One Raised Object Rule.** Per view, at most one element carries elevation and a radius above 6px: the live result box. Everything else lies flat on the page, divided by rules.

## Shapes

Mostly rectilinear: tables, rows and columns have no radius. Buttons are gently squared (6px). The live match box is the only softened container (10px). Circles appear only as status marks: the 8px blinking live dot and the 7px goal dot after a scorer's name. Rules come in two kinds. The double rule is a 3px paper rule with a 1px paper rule 6px below it (exposed as the `--dbl-top` background token, with content padded 7px below it); it heads the drawn-teams row, the rotation rules table, the standings and scorers column heads, the index, sits under the before/after column labels, and closes the folio. The hairline is 1px, used for everything else.

## Components

### Buttons
Tabloid labels on solid blocks: Big Shoulders 800, 1.25rem, uppercase, 0.02em tracking.
- **Shape:** gently squared (6px), 52px minimum height, 26px side padding, optional 18px stroked arrow icon after the label.
- **Primary:** lime fill, lime-ink label. One per view (hero and close).
- **Hover / Focus / Active:** hover lightens to lime-hover; active nudges down 1px; focus shows a 2px lime outline offset 3px. Transitions 180ms on `cubic-bezier(0.16, 1, 0.3, 1)`, removed under reduced motion.
- **Ghost:** transparent with paper label and a 1px strong-hairline border; hover raises the border to paper-2. Used for "Já tenho conta" and "Sortear de novo".
- **Small:** 44px high, 1.0625rem, 18px padding, for in-section actions.

### Live Match Box (signature)
The edition's cover photo. Box graphite, 1px strong-hairline border, 10px radius, Cover Lift shadow. Stacked bands divided by hairlines: a top bar (lime "AO VIVO · Nº JOGO" mono label with a blinking 8px dot at 1.6s, and a running tabular clock in paper), a scoreline (team names in title type flanking the score, leading digit lime), two roster columns (mono position tag in agate, goalkeeper tag in paper 700, name with paper goal dots, mono level), an average-level band in mono, and an ink-3 "Próximo:" strip naming the next team. Clock and blink stop under reduced motion. Always followed by a right-aligned agate sample label.

### Ruled Tables
Standings, scorers, the before/after comparison and the rotation rules share one construction: the double rule on top, 1px hairline under every row, no fills, no zebra. Standings heads are mono labels in agate sitting under the double rule with a strong-hairline underline; numeric columns right-align in tabular mono; the name column switches to Geist in paper; points in paper 600; the leader row goes paper 600 across (no lime). The comparison table places the double rule under its two mono column labels and strikes the "before" column through in agate at 42% width. The rules table sets the rule name in title type at 34% width.

### Drawn Teams
Three columns under the double rule, separated by hairlines; each with a title-type team name and mono count, player rows, and a hairline-topped mono footer with the average level. Re-drawing fades rows out and down 6px over 260ms, then swaps.

### Index and Steps
Index: a definition list in 3 columns under the double rule, each term in title type over a paper-2 description, hairline below. Steps: numbered list with agate mono counters and hairlines above the first and between items.

### Callout
A line of paper body text led by a 22px stroked icon in paper-2, max 70ch, under the rules table.

### Sample Label
Small mono uppercase agate note ("Exemplo · …") right-aligned under every block of demo data. Required wherever invented data appears.

### Navigation
The global header is fixed, 56px tall, on ink at 90% opacity with backdrop blur and a faint bottom border; the logo lockup at 28px on the left (mark only below 640px), sign-in and the primary signup action on the right. The footer sits on solid ink with a hairline top, the 26px lockup centered over a small copyright line.

### Logo
The mark is a monogram P on a lime square: the P's bowl is the pitch's center circle, cut by the halfway line, with the kick-off spot. Construction on a 64-unit grid: lime square with 13-unit corner radius; ink P path (stem 16→27 wide, bowl radius 14.5, from y 11 to 53); a lime halfway-line bar (x 10, y 24.2, 46 × 2.6) crossing the stem and bowl; lime circle r7 at (36, 25.5) over it; ink spot r2.4 at its center; the glyph group is shifted −1.25 units to optically center. The app icon (public/icon.svg) is the same glyph full-bleed on a square lime ground (no radius) for maskable use. The lockup sets "PARTIDAS" in paper and "PRO" in lime, Big Shoulders 800 uppercase at 0.74× the mark height, gap 0.32× mark height. Default mark 32px, lockup 30px, header 28px, footer 26px. No BETA badge or other tag beside it.

## Do's and Don'ts

### Do:
- **Do** separate content with rules: the paper double rule (3px + 1px at 6px) on top of every table or list head, 1px hairline (#262c33) between rows and sections.
- **Do** set every comparable number in Geist Mono with tabular figures.
- **Do** keep headlines uppercase Big Shoulders 900 at line-height 0.9 in one paper color, choosing the size step (display, lead, standard, small) by the story's weight.
- **Do** use the product's own output as proof and label every block of invented data with a sample label.
- **Do** spend lime only on live state, the leading score, the single primary action per view, selection/focus, and "PRO".
- **Do** mark a leader with paper weight (600), not color.
- **Do** draw icons as 2.2-stroke inline SVGs in currentColor, in paper or paper-2.

### Don't:
- **Don't** build repeated rounded cards or feature-card grids; the live match box is the only rounded, raised container.
- **Don't** put a kicker or eyebrow above a headline; rule + headline + body is the hierarchy.
- **Don't** set two-tone headlines or color part of a headline.
- **Don't** put lime on headlines, rank 1, position tags, step counters or icons.
- **Don't** use glow, multi-color gradients, or emoji; the 5px halftone dot screen is the only surface texture (single-color gradients are allowed only to draw rules).
- **Don't** use lime as a section background, decorative fill, or body-text color.
- **Don't** fake social proof, user counts, or prices.
- **Don't** place a BETA badge or any tag next to the logo.
