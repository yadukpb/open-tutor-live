# Learning engine and curriculum

## Goal and boundaries
The first module teaches fraction comparison using equal-sized wholes. Never confuse a bigger shaded absolute area with a larger fraction when the wholes differ. The controller owns the problem, attempts, and grading. The language model eventually chooses phrasing within a validated response plan; it does not decide mathematical truth.

## Content contract
Each problem has a stable ID, skill, two reduced or unreduced rational numbers, a concise question, three ordered hints, exact explanation, and a supported misconception. Fractions must be nonnegative, at most one for the initial visuals, with positive integer denominators no greater than 12. Validate at module load. Add improper/negative fractions as a separate renderer/content change.

Use integer cross multiplication for comparison, with bounded safe integers; never compare rounded percentages. Equivalent fractions compare equal. Inputs outside domain are errors, not incorrect learner answers. Answers use left/right/equal or unambiguous spoken equivalents.

## Teaching transitions
Awaiting answer → valid attempt → feedback → explicit next question. A wrong attempt preserves the exercise and reveals the next hint; repeated incorrect attempts never silently advance. A correct attempt marks the exercise solved once; duplicate submits cannot add credit. Show the explanation, then let the learner explicitly continue. Hints reveal information progressively and their use is recorded. Completion describes problems solved, independent correct answers, mistakes, and hints; it does not assert validated mastery.

## Adaptation roadmap
Baseline: fixed reviewed sequence and misconception-specific hints. Next: independent near-transfer probes and prerequisite-based selection. Later: compare a parameterized BKT model with the baseline on held-out data. Do not fit BKT parameters from a handful of demo sessions or interpret synthetic student gains as educational evidence.

## Release content workflow
Author → exact-math validator → independent human review → versioned publication. Reserve unseen variants for tests. Add visual and spoken forms for numerator/denominator, alternative fraction-bar/circle representations, and common-mistake explanations. A 30-item reviewed content set remains a later milestone.

## Acceptance
Tests cover equivalent fractions, zero, invalid denominators, denominator misconception, repeated answers, hints, solved-state locking, progress, restart, and summary. Every displayed problem and explanation must agree with its canonical rational values.
