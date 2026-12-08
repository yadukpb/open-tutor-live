# Learning studio UI and accessibility

## Composition
Desktop: compact rail with lesson navigation; a broad workspace header; an interactive board in the primary column; a smaller tutor card and lesson outline in the secondary column. A bottom input composer is persistent within the workspace, without covering content. Background cool slate-white; primary deep teal; warm coral for the learner's comparison highlights. Rounded controls, generous spacing, no marketing landing page inside the app.

## Views
Learning room opens with a useful first problem, not an empty chat. Sidebar outlines reviewed concepts and marks actual completion only. Tutor card states whether it is ready, speaking, or listening. Transcript can be opened to review user and tutor messages. Summary replaces the exercise after completion or an explicit end action. End session preserves the current summary; restart explicitly clears attempts.

## Whiteboard interactions
Two equal-sized wholes show the candidate fractions. Learner selects left/equal/right with semantic buttons. Representation toggle switches bars/circles without changing the math. Hint button reveals a bounded hint ladder. Correct response unlocks a next-problem action. Wrong response preserves controls and explains a misconception. Do not use a fake freehand pen: drawing is deferred unless strokes are implemented.

## Input and voice
Text input recognizes answer intent plus help/repeat/representation commands; unknown text receives a truthful fallback instead of fabricated AI reasoning. Browser microphone button describes its service and availability. First activation requires disclosure confirmation. Show voice-output enable/disable separately from microphone capture. A visible stop-speaking action is keyboard operable. Never show a live connection or fabricated latency when no hosted provider is connected.

## Accessibility
16px body text, visible focus, non-color state cues, reduced-motion support, semantic headings and landmarks. Diagrams have numeric text equivalents. Buttons expose pressed states. Transcript is a log and feedback uses polite announcements without repeatedly reading the whole conversation. Keyboard users can choose fractions, submit text, get hints, switch views, and finish. No automatic microphone on page load.

## Responsive and error matrix
At 768px and below collapse the rail, put the board before the tutor, and keep controls in normal flow. Validate 320/390/768/1024/1440px plus 200% zoom. Handle long captions and large text without clipping. Empty transcript, recognition unavailable, permission denied, avatar failure, storage failure, session ended, and restore prompt have explicit copy.

## Visual QA
Capture desktop/mobile and completed/wrong-answer states, inspect screenshots, check overflow and focus behavior. App-level interaction tests do not establish accessible screen-reader behavior; perform manual checks before public release.
