import { describe, expect, it } from 'vitest';
import { validateLevel } from '@/utils/validateLevel';

function level(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: '1-1',
    world: 1,
    name: 'Test Level',
    playerStart: { x: 1, y: 1 },
    legend: { '#': 'solid', '^': 'spike' },
    map: ['#####', '#...#', '#...#', '#####'],
    objects: [{ type: 'goal', x: 3, y: 2 }],
    ...overrides,
  };
}

const NL = '\n';

describe('validateLevel', () => {
  it('accepts a well-formed level', () => {
    const { errors, warnings } = validateLevel(level(), 'ok.json');
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
  });

  it('rejects ragged rows', () => {
    const { errors } = validateLevel(level({ map: ['#####', '#...'] }));
    expect(errors.join('\n')).toContain('all rows must match');
  });

  it('rejects characters missing from the legend', () => {
    const { errors } = validateLevel(level({ map: ['#####', '#..X#', '#####', '#####'] }));
    expect(errors.join('\n')).toContain('"X"');
  });

  it('rejects a spawn inside a solid tile', () => {
    const { errors } = validateLevel(level({ playerStart: { x: 0, y: 0 } }));
    expect(errors.join('\n')).toContain('inside a solid tile');
  });

  it('rejects a level with no goal', () => {
    const { errors } = validateLevel(level({ objects: [] }));
    expect(errors.join('\n')).toContain('no `goal`');
  });

  it('rejects an unknown tile kind', () => {
    const { errors } = validateLevel(level({ legend: { '#': 'lava' } }));
    expect(errors.join('\n')).toContain('unknown tile kind');
  });

  it('warns about objects outside the map', () => {
    const { errors, warnings } = validateLevel(
      level({
        objects: [
          { type: 'goal', x: 3, y: 2 },
          { type: 'coin', x: 99, y: 2 },
        ],
      }),
    );
    expect(errors).toEqual([]);
    expect(warnings.join('\n')).toContain('outside the map');
  });

  it('rejects non-object input without throwing', () => {
    const { errors } = validateLevel(null);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects an empty map', () => {
    const { errors } = validateLevel(level({ map: [] }));
    expect(errors.join('\n')).toContain('non-empty');
  });

  it('accepts phase tiles in the legend', () => {
    const { errors } = validateLevel(
      level({ legend: { '#': 'solid', A: 'phaseA', B: 'phaseB' }, map: ['#####', '#.AB#', '#...#', '#####'] }),
    );
    expect(errors).toEqual([]);
  });

  it('rejects a spawn inside a phase A tile (levels start in phase A)', () => {
    const { errors } = validateLevel(
      level({ legend: { '#': 'solid', A: 'phaseA' }, map: ['#####', '#A..#', '#...#', '#####'] }),
    );
    expect(errors.join(NL)).toContain('phase A');
  });

  it('allows a spawn inside a phase B tile (it starts as a ghost)', () => {
    const { errors } = validateLevel(
      level({ legend: { '#': 'solid', B: 'phaseB' }, map: ['#####', '#B..#', '#...#', '#####'] }),
    );
    expect(errors).toEqual([]);
  });

  it('rejects a checkpoint placed inside a wall', () => {
    const { errors } = validateLevel(
      level({
        objects: [
          { type: 'goal', x: 3, y: 2 },
          { type: 'checkpoint', x: 0, y: 0 },
        ],
      }),
    );
    expect(errors.join(NL)).toContain('checkpoint');
  });
});
