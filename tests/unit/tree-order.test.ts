import { describe, expect, it } from 'vitest';
import { sortNodesByLinearInvariant, swapLockedNodePosition } from '@/lib/tree-order';

describe('sortNodesByLinearInvariant', () => {
  it('mantém mastered -> active -> locked preservando a ordem relativa por grupo', () => {
    const sorted = sortNodesByLinearInvariant([
      { id: 'l2', status: 'locked' as const, position: 5 },
      { id: 'a2', status: 'active' as const, position: 4 },
      { id: 'm1', status: 'mastered' as const, position: 2 },
      { id: 'l1', status: 'locked' as const, position: 3 },
      { id: 'a1', status: 'active' as const, position: 1 },
    ]);

    expect(sorted.map((n) => n.id)).toEqual(['m1', 'a1', 'a2', 'l1', 'l2']);
  });
});

describe('swapLockedNodePosition', () => {
  const baseNodes = [
    { id: 'm1', status: 'mastered' as const, position: 1 },
    { id: 'a1', status: 'active' as const, position: 2 },
    { id: 'l1', status: 'locked' as const, position: 3 },
    { id: 'l2', status: 'locked' as const, position: 4 },
    { id: 'l3', status: 'locked' as const, position: 5 },
  ];

  it('troca nós locked adjacentes mantendo mastered e active intactos', () => {
    const movedDown = swapLockedNodePosition(baseNodes, 'l1', 'down');
    expect(movedDown?.map((n) => n.id)).toEqual(['m1', 'a1', 'l2', 'l1', 'l3']);

    const movedUp = swapLockedNodePosition(baseNodes, 'l3', 'up');
    expect(movedUp?.map((n) => n.id)).toEqual(['m1', 'a1', 'l1', 'l3', 'l2']);
  });

  it('bloqueia mover nós active, mastered ou ultrapassar limites da fila locked', () => {
    expect(swapLockedNodePosition(baseNodes, 'm1', 'down')).toBeNull();
    expect(swapLockedNodePosition(baseNodes, 'a1', 'down')).toBeNull();
    expect(swapLockedNodePosition(baseNodes, 'l1', 'up')).toBeNull();
    expect(swapLockedNodePosition(baseNodes, 'l3', 'down')).toBeNull();
    expect(swapLockedNodePosition(baseNodes, 'missing', 'up')).toBeNull();
  });
});
