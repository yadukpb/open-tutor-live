# Product plan

## Objective

Make a 10-minute fractions lesson feel like working with a patient tutor: natural conversation, interactive examples, visible explanations, and opportunities to demonstrate understanding. The engineering portfolio objective is to prove real-time voice, synchronization, and failure recovery—not to claim educational efficacy without a study.

## Initial users and scope

Start with consenting adult testers role-playing a beginner learner. Content is elementary fractions; this is not a public child-facing service at MVP. A child-facing pilot requires a separate privacy, consent, retention, and safeguarding design before collecting data.

English first. Begin with mouse/touch-manipulated diagrams and typed fraction input. Freehand drawing can be captured and displayed, but interpretation of unconstrained handwriting is deferred. Malayalam or another second language follows only after speech quality and lip-sync are evaluated.

## Primary journey

1. Choose a fractions lesson, test the microphone, and enter by voice or text.
2. Answer a brief diagnostic question; state explicitly what the tutor is checking.
3. Tutor presents one problem with a concrete diagram and asks the learner to explain.
4. Learner speaks, types, or manipulates a fraction bar.
5. Mathematical checks determine correctness; the teaching policy chooses a hint, another representation, or the next question.
6. Tutor responds with synchronized speech, expression, and relevant board changes.
7. Learner can interrupt, ask for a different example, or request more thinking time.
8. End with a summary of demonstrated skills, uncertainty, and a suggested next exercise.

## Curriculum v0

- Part–whole interpretation: numerator, denominator, equal partitions.
- Equivalence: scaling numerator and denominator by the same nonzero integer.
- Comparison: same denominator, same numerator, then equivalent-denominator comparisons.
- Known misconceptions: comparing denominators as whole numbers; unequal partition sizes; changing only the numerator during equivalence.

Content bank: at least 30 manually reviewed items with exact answers, skill tags, misconception options, 3-step hint ladders, and valid alternate representations. Reserve unseen variants for evaluation.

## Teaching policy

Keep answers exact using rational arithmetic. The LLM phrases explanations and asks questions; it does not override grading or invent mastery. Track skill evidence and hints used. An initial rule-based policy is the baseline; Bayesian Knowledge Tracing is optional only after justified parameter selection and comparison against that baseline.

Do not reveal the final answer on the first mistake. Offer one targeted question, then a simpler representation, then a worked example if requested. Give an independent near-transfer question before claiming that a skill has been demonstrated. A simulated-student score is not evidence of real learning.

## MVP acceptance

- A learner completes a 10-minute session across at least three skill-tagged items.
- Voice and text can both drive the same lesson state.
- Invalid or stale board commands cannot corrupt the canonical scene.
- Interrupted utterances cannot finish speaking later or apply stale board highlights.
- Correctness checks include exact fraction equivalence and reject invalid denominators.
- Avatar loss or unavailable WebGL never prevents audio/text tutoring.
- Reload/reconnect restores the last confirmed exercise; no replay of old audio.
- Exportable test report includes config, hardware/network, costs, failures, and latency distributions.

## Deferred

Photorealistic diffusion video, teacher voice/face cloning, student facial emotion scoring, unlimited curriculum generation, native mobile apps, SIP calling, a marketplace, fine-tuning, and multi-agent teaching teams. These are separate projects, not MVP prerequisites.
