/**
 * Hearts' tutorial, through the SDK's own runner.
 *
 * Conformance plays the line each step's `expect` points at. A step that
 * accepts a class of move has other lines, and the runner's opponent answers
 * each differently, so this plays every one of them: a later step must still
 * be playable whichever accepted move came before it.
 */
import { describe, expect, it } from 'vitest';
import { startTutorial, submitStep, withDefaults, type TutorialSession } from '@nowplay/sdk';
import heartsCartridge from './cartridge';
import { HEARTS_TUTORIAL } from './tutorial';
import type { HeartsState } from './engine/types';

const cartridge = withDefaults(heartsCartridge);

/** The trick on the table at each step, over every line `walk` has played. */
const tables: Set<string>[] = [];

/** Every line through the steps, by every move each step accepts: how many reached the end, and where any stuck. */
function walk(session: TutorialSession, path: string[] = []): { finished: number; stuck: string[] } {
  if (session.finished) return { finished: 1, stuck: [] };
  // The step's sentence names the cards on the table, so every line has to meet the same ones.
  const table = JSON.stringify((session.state as { trick: unknown }).trick);
  (tables[session.stepIndex] ??= new Set()).add(table);
  const legal = cartridge.rules.legalActions(session.state as HeartsState);
  const accepted = legal.flatMap((move) => {
    const r = submitStep(cartridge, session, move);
    return r.accepted ? [{ move, next: r.session }] : [];
  });
  if (accepted.length === 0) return { finished: 0, stuck: [`step ${session.stepIndex + 1} after ${path.join(', ')}`] };
  return accepted.reduce(
    (sum, { move, next }) => {
      const sub = walk(next, [...path, JSON.stringify(move)]);
      return { finished: sum.finished + sub.finished, stuck: [...sum.stuck, ...sub.stuck] };
    },
    { finished: 0, stuck: [] as string[] },
  );
}

describe('the hearts tutorial', () => {
  it('is a single hand, so its showcase games are a hand each', () => {
    expect(HEARTS_TUTORIAL.rules).toBe('single_hand');
  });

  it('can be finished by every line its steps accept', () => {
    const { finished, stuck } = walk(startTutorial(cartridge));
    expect(stuck).toEqual([]);
    expect(finished).toBeGreaterThan(1);
    expect(tables.map((t) => [...t])).toEqual([
      ['[]'],
      ['[{"p":2,"c":"2C"},{"p":3,"c":"KC"}]'],
      ['[{"p":3,"c":"AD"}]'],
      ['[{"p":3,"c":"KD"}]'],
      ['[{"p":3,"c":"JS"}]'],
      ['[{"p":1,"c":"8H"},{"p":2,"c":"QH"},{"p":3,"c":"TH"}]'],
    ]);
  });

  it('refuses a move outside the lesson with the step\'s own words', () => {
    const session = startTutorial(cartridge);
    const asked = HEARTS_TUTORIAL.steps[0].expect!;
    const wrong = cartridge.rules.legalActions(session.state as HeartsState).find((m) => !cartridge.sameAction(m, asked))!;
    const r = submitStep(cartridge, session, wrong);
    expect(r.accepted).toBe(false);
    expect(r.rejection).toBe(HEARTS_TUTORIAL.steps[0].rejection);
  });
});
