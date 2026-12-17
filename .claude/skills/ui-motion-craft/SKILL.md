---
name: ui-motion-craft
description: Design engineering guide for UI polish, micro-interactions, and motion audits synthesized from Make Interfaces Feel Better, design-motion-principles, and ibelick/skills. Use when the user asks to polish or review UI components, add or refine CSS/React/Motion transitions and animations, fix janky motion, improve visual hierarchy/typography/touch targets, remove "AI-generated" slop styling, or run a Create/Audit workflow on interface motion and feel.
---
# UI Motion Craft

A practical design engineering skill for static UI polish, purposeful motion design, and performance/accessibility verification.

## When to Use

- Polishing UI components that look slightly off or generic ("make this feel better", "去 AI 感")
- Adding, tuning, or refactoring CSS transitions, keyframes, or React/Motion animations
- Running a motion or UI audit on existing frontend code to find missing, excessive, or janky animations
- Checking typography, shadows, border radii, icon stroke weight, and touch target sizes

## Workflow

Determine whether the user needs **Create mode** (building or adding UI/motion) or **Audit mode** (reviewing and fixing existing code), then apply the relevant layers below.

### 1. Choose the Motion Lens (Create and Audit)

Do not apply one rigid animation style to every product. Balance these three perspectives based on the product context:

- **Emil Kowalski lens ("Does this need animation?")**: Favor restraint and speed (under 300ms, ideally ~180ms). Best for productivity tools, planners, dashboards, and high-frequency daily actions.
- **Jakub Krehel lens ("Is this refined enough to ship?")**: Favor subtle, tactile polish (200-500ms). Best for consumer apps and polished web interfaces.
- **Jhey Tompkins lens ("What playful twist fits here?")**: Favor expressive, memorable motion. Best for creative sites, portfolios, and whimsical interactions.

State the chosen lens balance briefly before writing code or audit findings.

### 2. Static UI Polish Checklist

Apply these concrete details to eliminate rough or "AI-slop" edges:

- **Concentric border radius**: Nested rounded elements follow `outerRadius = innerRadius + padding`.
- **Optical alignment**: Adjust asymmetric icons (such as play triangles or icon+text buttons) visually rather than relying strictly on geometric centering.
- **Layered shadows over hard borders**: Use subtle, multi-layer translucent `box-shadow` for elevation depth on cards and buttons; reserve borders for structural dividers, selected states, and focus rings.
- **Image framing**: Give images a faint `1px` translucent outline (around 10% opacity) so edges stay crisp on both light and dark backgrounds.
- **Typography micro-details**: Use `text-wrap: balance` on headings, `text-wrap: pretty` on body copy to prevent orphans, `tabular-nums` on dynamic/changing numbers to stop layout jitter, and `-webkit-font-smoothing: antialiased` on macOS roots.
- **Touch targets and icons**: Keep interactive targets at least `44x44px` on mobile and `40x40px` on dense desktop UIs. Match icon stroke weight to font weight (400 text pairs with ~`1.5px` stroke, 600 text pairs with ~`2px` stroke) and color icons with `currentColor`.

### 3. Motion & Micro-Interaction Rules

- **Interruptible transitions**: Use CSS `transition` for interactive state changes so users can interrupt and reverse them mid-flight. Reserve `keyframes` for one-shot orchestrated sequences.
- **Never use `transition: all`**: Explicitly list animated properties (such as `transform`, `opacity`, `scale`). Use `will-change` sparingly and only for GPU-composited properties when first-frame stutter actually appears.
- **Crisp press feedback**: Scale pressed buttons subtly to `scale(0.96)` (avoid going below `0.95`).
- **Icon swaps**: Combine `opacity (0 -> 1)`, `scale (0.25 -> 1)`, and `blur (4px -> 0px)`. With Motion springs, keep `bounce` at `0` for clean swaps.
- **Restrained exits**: Make exit animations faster and subtler than enter animations. Use `initial={false}` on `AnimatePresence` where appropriate to avoid jumpy initial page loads.
- **Accessibility by default**: Respect `prefers-reduced-motion: reduce` by removing non-essential movement while preserving state clarity.

### 4. Audit Mode Output Format

When reviewing existing code, produce a concise **Before / After** breakdown:

1. **Motion lens summary**: One sentence on the right balance for the product.
2. **Anti-AI-slop flags**: Call out gratuitous `hover:scale` everywhere, endless pulsing dots, or overused stagger entrances.
3. **Prioritized fixes**: Group by impact (Quick polish vs. Motion/Performance/A11y) citing the specific principle violated and giving copy-pasteable code diffs or patches.

## Gotchas

- Avoid adding animation just because it is possible. On high-frequency tools, the best animation is often barely noticed or removed entirely.
- Do not animate layout-thrashing properties (`width`, `height`, `top`, `left`) when `transform` or `opacity` can achieve the effect cleanly.
- Remember to verify keyboard focus states and reduced-motion behavior whenever editing interactive elements.
