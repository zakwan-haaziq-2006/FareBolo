# Mobile Motion Splash — Screen 1 Design

A focused, production-grade mobile prototype of **Screen 1: Motion Splash** for the Melvisharam auto-rickshaw ride-bidding marketplace. It presents the provided auto-rickshaw logo mark alone on a warm golden-amber canvas with a crisp 1.8-second settle-and-pop-in motion sequence, an always-visible thumb-zone **Skip** button, and seamless mobile full-screen / desktop phone-frame presentation.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> All four visual and framing decisions below are locked from your answers. Only Screen 1 (Motion Splash) will be built in this milestone — Screen 2 (Welcome / Language) and downstream onboarding screens are intentionally deferred until you approve moving past the splash layout.

- **Confirmed — Pure Logo Mark Only**: Zero brand wordmark, tagline, subtitle, or location text appears below the logo on the splash screen. The only text inside the phone screen is the spec-required **Skip** control (and, after the splash auto-advances or is skipped, a minimal handoff prompt offering **Replay Splash** so you can review the intro repeatedly).
- **Confirmed — Warm Amber Yellow Canvas**: Full-bleed golden-amber canvas (`#E5A938` with subtle radial warmth toward `#F2BC4D`) paired with deep navy (`#111C2D`) foreground controls pulled directly from the logo silhouette for outdoor daylight legibility (~8.5:1 WCAG AAA contrast).
- **Confirmed — Auto Settle + Checkmark Pop-In**: Choreographed compositor-only motion sequence lasting **1.8 seconds** (within the 1.5–2.0s spec limit), honoring `prefers-reduced-motion`.
- **Confirmed — Responsive Presentation Framing**: Edge-to-edge `100dvh` full-screen on mobile viewports (`< 640px`), and centered inside a clean smartphone bezel preview on desktop screens (`>= 640px`) with quiet external replay/motion preview controls positioned outside the screen area.

---

## 1. Overview & Core Concept

- **What It Does**: Delivers the opening first-impression screen (Screen 1) of the customer mobile app — establishing immediate local identity using your custom auto-rickshaw and verified-checkmark emblem while remaining fast, lightweight, and friendly to low-end Android devices.
- **Target Audience / Persona**: Everyday commuters in Melvisharam, Tamil Nadu launching the app outdoors on budget Android smartphones in bright daylight conditions.
- **Key Value**: Instant visual recognition with zero cognitive clutter, strict adherence to the 1.5–2.0s cold-launch budget, accessible thumb-zone skip affordance, and repeatable motion inspection for design review.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Cold Launch / Splash Playback (0.0s – 1.8s)**:
   - The screen opens immediately onto the warm golden-amber canvas with the off-white rounded-square logo medallion optically centered slightly above midpoint (~46% height).
   - **Auto Settle (0.0s – 0.55s)**: The auto-rickshaw silhouette glides gently upward and settles into place with soft suspension damping.
   - **Checkmark Pop-In (0.50s – 0.98s)**: The golden speech-bubble checkmark pops in with a crisp elastic overshoot (`cubic-bezier(0.34, 1.56, 0.64, 1)`) paired with a subtle expanding confirmation ring ripple.
   - **Quiet Hold & Timing Hairline (1.0s – 1.8s)**: A minimal 2px navy hairline progress indicator glides smoothly in the bottom safe area until the 1.8-second mark.
2. **Always-Visible Skip**:
   - The **Skip** button (`>= 48px` tap hitbox in the bottom thumb zone) is immediately clickable from frame 0, bypassing the remaining animation immediately.
3. **Completion / Replay Handoff (Since Scope Is Screen 1 Only)**:
   - Once the 1.8s sequence completes (or **Skip** is tapped), the view transitions cleanly into a quiet, on-brand handoff screen confirming the splash ended, with a single **Replay Splash** button so you can re-watch the animation at any time.
4. **Reduced Motion Compliance**:
   - When the user's device enables `prefers-reduced-motion: reduce`, springs and pop-ins are suppressed in favor of a calm, instant opacity fade while preserving the full layout and **Skip** / **Replay** controls.

### Visual Identity & Theme

- **Aesthetic Direction**: Bold, daylight-legible utilitarian mobility identity — confident golden amber paired with sharp ink-navy geometry, zero visual noise, and tactile physical spring weight.
- **Color Palette & Mood (60-30-10 Discipline)**:
  - *Canvas (60%+)*: Warm golden-amber (`--color-splash-amber: #E5A938`, soft radial highlight `#F0BC4B`, subtle edge depth `#D89924`).
  - *Logo Emblem Surface (30%)*: Crisp cool off-white (`--color-emblem-surface: #F7F9FC`) matching the exact native background of your uploaded logo PNG so there are zero visible inner box edges, lifted gently with a deep-navy shadow.
  - *Foreground Ink & Action (10%)*: Deep ink navy (`--color-ink-navy: #111C2D`) sampled from the auto-rickshaw silhouette for the **Skip** control, timing hairline, and handoff button.
- **Typography & Hierarchy**:
  - Clean neo-grotesque pairing via `Plus Jakarta Sans` (for crisp single-line button labels and minimal desktop preview chrome) with tabular numerals (`tabular-nums`) for the optional external timer readout on desktop.
  - Strictly **zero text** beneath or above the logo inside the splash state.
- **Component Styling & Layout**:
  - Seamless rounded-square medallion (`rounded-[38px]`) housing the original `/assets/aistudio/image_214c626c.png` artwork untouched — preserving every line weight, the white checkmark contrast, and brand integrity.
  - Bottom thumb-zone **Skip** button (`min-h-[48px]`, `px-8`, generous bottom safe-area spacing) styled as a clean, understated button with tactile press feedback (`active:scale-[0.97]`).
  - Zero decorative status dots, zero ghost typography, zero pill clutter inside the phone viewport.

### Interactive Feedback & Motion

- **Compositor-Only Animation**: Strictly animates `transform` and `opacity` — zero layout thrashing (`width`/`height`/`top`/`left`), guaranteeing smooth 60fps playback on low-end Android hardware.
- **Routine Interaction Latency**: **Skip** and **Replay** tap states settle within `150ms` using `cubic-bezier(0.16, 1, 0.3, 1)`.
- **Desktop Review Chrome (Outside the Frame Only)**: Quiet, minimal controls beside/below the phone frame on desktop viewports allow you to **Replay**, **Skip**, or toggle **Reduced Motion Preview** and inspect the **1.8s** playback phase without contaminating the phone screen itself.

---

## 3. Key Product Decisions & Trade-Offs

- **Framing the Logo in an Off-White Rounded Squircle Medallion**:
  - *Chosen Approach*: Display the uploaded logo PNG inside a crisp `#F7F9FC` rounded-square medallion floating on the warm amber yellow canvas.
  - *Why*: Your attached PNG has an off-white background, a navy auto silhouette, and an amber speech bubble with a white checkmark. Applying it directly onto amber with blend modes would swallow both the amber bubble and the white checkmark. Matching the medallion surface to the logo's native off-white preserves crisp edge-to-edge clarity, mirrors a real Android/iOS app icon mark, and creates high figure-ground contrast on amber.
  - *Alternatives Considered*: Full-canvas tint/multiply blending (rejected — breaks the golden bubble and white checkmark legibility).
- **Two-Layer Synchronized Logo Reveal for "Auto Settle + Checkmark Pop-In"**:
  - *Chosen Approach*: Layer the exact same uploaded logo image into two precisely clipped compositor layers — Layer 1 renders the auto-rickshaw silhouette settling first; Layer 2 isolates the golden speech-bubble checkmark region to pop in slightly afterward with overshoot damping.
  - *Why*: Delivers true sequential "auto settle → checkmark pop-in" choreography directly from your exact logo artwork without redrawing, distorting, or replacing it with a synthetic vector.
- **Single-Screen Prototype Scope with Replay Handoff**:
  - *Chosen Approach*: Hold at a quiet, minimal handoff state after the 1.8s splash or skip action, with a clean **Replay Splash** trigger.
  - *Why*: Matches your request to design Screen 1 alone while ensuring **Skip** has a real working outcome and allowing you to test the animation repeatedly.

---

## 4. Technical Architecture & Data Strategy

### Architecture & Component Diagram

```text
┌──────────────────────────────────────────────────────────────────────┐
│                         Application Shell                            │
│  • Mobile (< 640px): Edge-to-edge 100dvh canvas (zero frame chrome)  │
│  • Desktop (>= 640px): Centered 390×844 phone preview + studio frame │
└───────────────────────────────┬──────────────────────────────────────┘
                                │
          ┌─────────────────────┴─────────────────────┐
          ▼                                           ▼
┌──────────────────────────────┐        ┌──────────────────────────────┐
│     Phone Viewport Screen    │        │  Desktop Review Controls     │
│  (Pure Screen 1 Experience)  │        │  (Outside Frame Only)        │
├──────────────────────────────┤        ├──────────────────────────────┤
│  state === "playing":        │        │  • Replay Splash button      │
│  ┌────────────────────────┐  │        │  • Skip / End state toggle   │
│  │  AnimatedLogoMedallion │  │        │  • Reduced Motion toggle     │
│  │  • Base auto layer     │  │        │  • Elapsed phase indicator   │
│  │  • Masked bubble layer │  │        └──────────────────────────────┘
│  │  • Subtle halo ring    │  │
│  └────────────────────────┘  │
│  • Zero text below logo      │
│  • Bottom thumb-zone Skip    │
│  • 2px timing progress bar   │
│                              │
│  state === "completed":      │
│  • Quiet handoff transition  │
│  • Replay Splash button      │
└──────────────────────────────┘
```

### Data Model & State

Purely client-side ephemeral UI state — no database, API calls, or authentication required for this standalone splash layout:
- `phase`: `'playing' | 'completed'` — tracks whether the splash intro is actively running or has ended (via timer or **Skip**).
- `exitReason`: `'timer' | 'skipped' | null` — records how the splash ended for the subtle handoff confirmation.
- `runKey`: numeric counter incremented on **Replay** to cleanly restart CSS keyframe animations from frame 0.
- `reducedMotion`: boolean initialized from the browser's `prefers-reduced-motion: reduce` media query, with an optional preview override on desktop.

### Interactive Component & State Mapping

- **Auto Timer Lifecycle**: A `1800ms` timer starts whenever `phase === 'playing'` (restarting cleanly on `runKey` changes and clearing on unmount or **Skip**).
- **Skip Button (`onClick`)**: Cancels the active timer immediately, transitions `phase` to `'completed'` with `exitReason = 'skipped'` in under `180ms`.
- **Replay Button (`onClick`)**: Increments `runKey`, resets `exitReason` to `null`, and switches `phase` back to `'playing'` to replay the full 1.8-second sequence from the beginning.
- **Reduced Motion Toggle (Desktop Review Control)**: Lets you verify the calm static-fade fallback directly inside the phone frame without changing OS accessibility settings.
- **Image Asset Resilience**: Uses the local `/assets/aistudio/image_214c626c.png` asset directly with `alt` text and a clean navy-and-amber CSS fallback so the medallion never displays a broken frame.
