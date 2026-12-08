export type Answer = "left" | "equal" | "right";
export type Fraction = readonly [number, number];
export type Representation = "bars" | "circles";
export interface Problem {
  id: string;
  skill: string;
  left: Fraction;
  right: Fraction;
  hints: readonly string[];
  explanation: string;
}
export const problems: readonly Problem[] = [
  {
    id: "compare-01",
    skill: "Compare different denominators",
    left: [2, 3],
    right: [3, 4],
    hints: [
      "Both wholes are the same size. Which shaded part takes up more of its whole?",
      "Try splitting both wholes into twelve equal parts. Two thirds becomes eight twelfths.",
      "Three quarters is nine twelfths. Compare eight twelfths with nine twelfths.",
    ],
    explanation:
      "Three quarters is larger. Two thirds is 8/12, while three quarters is 9/12. Nine equal parts is more than eight.",
  },
  {
    id: "compare-02",
    skill: "Same denominator",
    left: [3, 5],
    right: [2, 5],
    hints: [
      "The pieces are the same size because the denominators match.",
      "Count the shaded pieces on each side.",
      "Three equal pieces is more than two equal pieces.",
    ],
    explanation:
      "Three fifths is larger than two fifths. With the same denominator, compare the numerators.",
  },
  {
    id: "compare-03",
    skill: "Equivalent fractions",
    left: [1, 2],
    right: [2, 4],
    hints: [
      "A fraction can have a different name but cover the same amount.",
      "Imagine splitting each half into two equal pieces.",
      "One half covers exactly the same area as two quarters.",
    ],
    explanation:
      "They are equal. Multiplying both the numerator and denominator of one half by two gives two quarters.",
  },
  {
    id: "compare-04",
    skill: "Same numerator",
    left: [2, 6],
    right: [2, 3],
    hints: [
      "Both sides have two shaded pieces. Are those pieces equally large?",
      "Dividing a whole into more pieces makes each piece smaller.",
      "Two sixths is one third. Compare one third with two thirds.",
    ],
    explanation:
      "Two thirds is larger. When numerators match, fewer equal divisions means each piece is larger.",
  },
  {
    id: "compare-05",
    skill: "Independent check",
    left: [4, 6],
    right: [3, 6],
    hints: [
      "Look for a strategy you have already used.",
      "Both denominators are six, so all the pieces have the same size.",
      "Compare four shaded sixths with three shaded sixths.",
    ],
    explanation:
      "Four sixths is larger than three sixths. You compared equal-sized pieces to decide.",
  },
];
export function validateFraction(f: Fraction): void {
  if (
    !Array.isArray(f) ||
    f.length !== 2 ||
    !Number.isInteger(f[0]) ||
    !Number.isInteger(f[1]) ||
    f[1] < 1 ||
    f[1] > 12 ||
    f[0] < 0 ||
    f[0] > f[1]
  )
    throw new Error("Invalid fraction");
}
export function compare(left: Fraction, right: Fraction): Answer {
  validateFraction(left);
  validateFraction(right);
  const delta = left[0] * right[1] - right[0] * left[1];
  return delta === 0 ? "equal" : delta > 0 ? "left" : "right";
}
for (const problem of problems) {
  compare(problem.left, problem.right);
}
export interface Attempt {
  problemId: string;
  answer: Answer;
  correct: boolean;
  hintsSeen: number;
}
export interface Lesson {
  version: 1;
  index: number;
  attempts: Attempt[];
  hints: number[];
  solved: string[];
  ended: boolean;
}
export const newLesson = (): Lesson => ({
  version: 1,
  index: 0,
  attempts: [],
  hints: problems.map(() => 0),
  solved: [],
  ended: false,
});
export function submit(
  lesson: Lesson,
  answer: Answer,
): { lesson: Lesson; message: string; correct: boolean } {
  const problem = problems[lesson.index];
  if (lesson.ended || lesson.solved.includes(problem.id))
    return {
      lesson,
      message: "This question is complete. Continue when you are ready.",
      correct: true,
    };
  const correct = compare(problem.left, problem.right) === answer;
  const attempt: Attempt = {
    problemId: problem.id,
    answer,
    correct,
    hintsSeen: lesson.hints[lesson.index],
  };
  const attempts = [...lesson.attempts, attempt];
  if (correct)
    return {
      lesson: { ...lesson, attempts, solved: [...lesson.solved, problem.id] },
      message: `That’s right! ${problem.explanation}`,
      correct,
    };
  const count = lesson.hints[lesson.index];
  return {
    lesson: {
      ...lesson,
      attempts,
      hints: lesson.hints.map((n, i) =>
        i === lesson.index ? Math.min(3, n + 1) : n,
      ),
    },
    message: `Let’s take another look. ${problem.hints[Math.min(count, 2)]}`,
    correct,
  };
}
export function hint(lesson: Lesson): { lesson: Lesson; message: string } {
  const count = lesson.hints[lesson.index];
  return {
    lesson: {
      ...lesson,
      hints: lesson.hints.map((n, i) =>
        i === lesson.index ? Math.min(3, n + 1) : n,
      ),
    },
    message: problems[lesson.index].hints[Math.min(count, 2)],
  };
}
export function next(lesson: Lesson): Lesson {
  if (lesson.ended || !lesson.solved.includes(problems[lesson.index].id))
    return lesson;
  return lesson.index === problems.length - 1
    ? { ...lesson, ended: true }
    : { ...lesson, index: lesson.index + 1 };
}
export function parseAnswer(text: string): Answer | undefined {
  const normalized = text
    .toLowerCase()
    .replace(/[.!?,]/g, "")
    .trim();
  if (
    /^(equal|same|they are equal|both|they're equal|both are equal|=)$/.test(
      normalized,
    )
  )
    return "equal";
  if (
    /^(left|the left|left one|the left one|first|the first one|a)$/.test(
      normalized,
    )
  )
    return "left";
  if (
    /^(right|the right|right one|the right one|second|the second one|b)$/.test(
      normalized,
    )
  )
    return "right";
  return undefined;
}
export const STORAGE_KEY = "open-tutor-live:lesson:v1";
export function restore(raw: string): Lesson | null {
  try {
    const l = JSON.parse(raw) as Lesson;
    if (
      l.version !== 1 ||
      !Number.isInteger(l.index) ||
      l.index < 0 ||
      l.index >= problems.length ||
      typeof l.ended !== "boolean" ||
      !Array.isArray(l.solved) ||
      !Array.isArray(l.attempts) ||
      !Array.isArray(l.hints)
    )
      return null;
    if (
      l.attempts.length > 500 ||
      l.hints.length !== problems.length ||
      !l.hints.every((n) => Number.isInteger(n) && n >= 0 && n <= 3)
    )
      return null;
    if (
      new Set(l.solved).size !== l.solved.length ||
      !l.solved.every((id, i) => id === problems[i]?.id) ||
      l.solved.length < l.index ||
      l.solved.length > l.index + 1
    )
      return null;
    if (
      !l.attempts.every((a) => {
        const p = problems.find((p) => p.id === a.problemId);
        return (
          p &&
          ["left", "equal", "right"].includes(a.answer) &&
          a.correct === (a.answer === compare(p.left, p.right)) &&
          Number.isInteger(a.hintsSeen) &&
          a.hintsSeen >= 0 &&
          a.hintsSeen <= 3
        );
      })
    )
      return null;
    if (
      !l.solved.every(
        (id) =>
          l.attempts.filter((a) => a.problemId === id && a.correct).length ===
          1,
      )
    )
      return null;
    if (l.attempts.some((a) => a.correct && !l.solved.includes(a.problemId)))
      return null;
    if (
      l.attempts.some(
        (a) => problems.findIndex((p) => p.id === a.problemId) > l.index,
      )
    )
      return null;
    return {
      version: 1,
      index: l.index,
      ended: l.ended,
      hints: l.hints,
      solved: l.solved,
      attempts: l.attempts,
    };
  } catch {
    return null;
  }
}
export interface PresentationEvent {
  generation: number;
  sequence: number;
  sceneVersion: number;
}
/** Per-generation event gate: late, repeated, and stale-scene events never reach a renderer. */
export class GenerationGate {
  generation = 0;
  private sequence = -1;
  interrupt(): number {
    this.sequence = -1;
    return ++this.generation;
  }
  accept(event: PresentationEvent, sceneVersion: number): boolean {
    if (
      !Number.isSafeInteger(event.sequence) ||
      event.sequence < 0 ||
      event.generation !== this.generation ||
      event.sequence <= this.sequence ||
      event.sceneVersion !== sceneVersion
    )
      return false;
    this.sequence = event.sequence;
    return true;
  }
}
