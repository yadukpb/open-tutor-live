import { test } from "node:test";
import assert from "node:assert/strict";
import { TurnAssembler, type TurnScheduler } from "../apps/web/src/turnAssembler";

function fixture() {
  let now = 0;
  let next = 0;
  const timers = new Map<number, { at: number; callback: () => void }>();
  const clock: TurnScheduler = {
    set(callback, delay) { timers.set(++next, { at: now + delay, callback }); return next; },
    clear(id) { timers.delete(id as number); },
  };
  const advance = (ms: number) => {
    now += ms;
    for (const [id, task] of timers) if (task.at <= now) { timers.delete(id); task.callback(); }
  };
  const commits: string[] = [];
  return { turn: new TurnAssembler(text => commits.push(text), clock), advance, commits };
}

test("continuing speech holds a completed phrase until the next phrase ends", () => {
  const { turn, advance, commits } = fixture();
  turn.final("I would like to compare");
  advance(1000);
  turn.speechContinued();
  advance(5000);
  assert.deepEqual(commits, []);
  turn.final("one half and two thirds.");
  advance(1799);
  assert.deepEqual(commits, []);
  advance(1);
  assert.deepEqual(commits, ["I would like to compare one half and two thirds."]);
});

test("explicit commands are quick, but unfinished general speech does not take the command shortcut", () => {
  const { turn, advance, commits } = fixture();
  turn.final("give me a hint");
  advance(250);
  assert.deepEqual(commits, ["give me a hint"]);
  turn.final("give me a hint about why");
  advance(250);
  assert.equal(commits.length, 1);
  advance(1550);
  assert.equal(commits.length, 2);
});

test("stop/shutdown cancels both scheduled commits and buffered phrases", () => {
  const { turn, advance, commits } = fixture();
  turn.final("unfinished answer");
  turn.cancel();
  advance(10000);
  assert.deepEqual(commits, []);
  turn.final("right");
  advance(250);
  assert.deepEqual(commits, ["right"]);
});

test("trained completion can commit promptly, but a stale prediction cannot commit continued speech", async () => {
  const { turn, advance, commits } = fixture();
  let complete!: (value: boolean) => void;
  turn.configure({ predict: () => new Promise(resolve => { complete = resolve; }) });
  turn.final("This is a complete explanation.");
  advance(150);
  complete(true); await Promise.resolve();
  assert.deepEqual(commits, ["This is a complete explanation."]);
  turn.final("Another unfinished"); advance(150);
  turn.speechContinued(); complete(true); await Promise.resolve();
  assert.equal(commits.length, 1);
});

test("turn detector errors fall back conservatively instead of forcing immediate output", async () => {
  const { turn, advance, commits } = fixture();
  turn.configure({ predict: async () => { throw new Error("unavailable"); } });
  turn.final("A general answer."); advance(150); await Promise.resolve();
  advance(1799); assert.deepEqual(commits, []);
  advance(1); assert.deepEqual(commits, ["A general answer."]);
});
