# UI specification

This is a design plan, not an implemented interface.

## Direction

A calm learning studio: graphite text, cool near-white surfaces, deep teal primary actions, warm coral for current emphasis. Large diagrams, restrained chrome, readable 16px+ body copy, clear focus states. An expressive original character that feels attentive without pretending to be a real teacher. No dashboard clutter, fake progress, or emotion meters.

## Desktop learning room

```text
┌ Open Tutor Live ─ Fractions / Comparing parts ─ Connection ─ End ┐
│                                                               │
│  Tutor / expressive avatar       Shared whiteboard              │
│                                 Which is larger: 2/3 or 3/4?   │
│  Listening…                     [fraction bars / number line]   │
│                                                               │
│  Current spoken caption         [interactive answer controls]   │
│                                                               │
├ Mute ─ Hold to talk ─ Type instead ─ Repeat ─ Give me a hint ───┤
└ Lesson steps / transcript disclosure / optional diagnostics ────┘
```

Board takes roughly two-thirds of available width. Avatar is a companion, not the dominant content. Caption is close to its corresponding visual and remains selectable. Developer traces live in an opt-in drawer, not the learner's main controls.

## Screens

1. Lesson start: concise learning goal, expected duration, mic check, optional captions, voice/text choice. No signup required for local demos.
2. Learning room: avatar, board, captions, answer tools, persistent mute/end controls.
3. Session summary: problems attempted, examples of demonstrated understanding, hints used, unresolved skills. Do not label a probabilistic mastery estimate as a test score.
4. Developer lab: scenario selection, recorded timeline, provider configuration, actual latency distributions, costs, and failures.

## Interaction detail

- Mute state is explicit in text and accessible name; do not rely on color.
- Keyboard/pointer hold-to-talk mode complements open microphone; release/blur stops capture.
- “Repeat” replays/rephrases the last confirmed explanation without resubmitting an answer.
- “Give me time” pauses tutoring without marking the learner incorrect.
- “Show another way” changes representation while preserving the current mathematical objective.
- Learner board edits must remain usable while the tutor speaks; conflicting scene changes wait for confirmation.
- Microphone permissions only on user action. Explain unavailable devices inline.
- Reconnect banner includes status and manual retry; avoid an endless spinner.
- Show a transcript fallback when audio cannot autoplay.

## Responsive behavior

At narrow widths, board comes first with a compact tutor tile. Keep caption and microphone control reachable without covering exercise controls. Drawer replaces a permanent transcript column. Test 320, 390, 768, 1024, and 1440 CSS pixel widths; allow text zoom. Provide text equivalents for fraction diagrams and keyboard-operable partitions.

## Avatar behavior

Animate locally at a stable target frame rate; reduce rendering cost on slow devices. Lip-sync uses playout-aligned visemes when available; a clearly documented energy-driven fallback is acceptable for the prototype but not a claim of phoneme accuracy. Expression transitions are bounded and separate from mouth articulation. On interruption, immediately stop the mouth's old speech animation. Respect reduced motion and offer avatar off.

## UI acceptance

No horizontal overflow at target widths. No controls hidden behind virtual keyboards. Visible focus order and screen-reader names. Captions and text input provide a complete alternative to speech. Permission denied, offline, slow provider, interrupted, reconnecting, completed, and avatar-failure states have concrete designs before release.
