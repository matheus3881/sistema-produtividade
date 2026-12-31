export type TreeNodeStatus = 'mastered' | 'active' | 'locked';

export interface OrderableNode {
  id: string;
  status: TreeNodeStatus;
  position: number;
}

const STATUS_RANK: Record<TreeNodeStatus, number> = {
  mastered: 0,
  active: 1,
  locked: 2,
};

/**
 * Ordena nós preservando a invariante linear `mastered -> active -> locked`
 * e a ordem relativa de `position` dentro de cada grupo.
 */
export function sortNodesByLinearInvariant<T extends OrderableNode>(nodes: T[]): T[] {
  return [...nodes].sort((a, b) => {
    const rankDiff = STATUS_RANK[a.status] - STATUS_RANK[b.status];
    if (rankDiff !== 0) return rankDiff;
    return a.position - b.position;
  });
}

/**
 * Troca a posição de um nó `locked` com seu vizinho `locked` adjacente,
 * mantendo intacta a ordem de nós `mastered` e `active`.
 * Retorna `null` se o nó não existir, não for `locked` ou já estiver no limite.
 */
export function swapLockedNodePosition<T extends OrderableNode>(
  nodes: T[],
  nodeId: string,
  direction: 'up' | 'down',
): T[] | null {
  const ordered = sortNodesByLinearInvariant(nodes);
  const index = ordered.findIndex((node) => node.id === nodeId);
  if (index === -1) return null;

  const target = ordered[index];
  if (target.status !== 'locked') return null;

  const neighborIndex = direction === 'up' ? index - 1 : index + 1;
  if (neighborIndex < 0 || neighborIndex >= ordered.length) return null;

  const neighbor = ordered[neighborIndex];
  if (neighbor.status !== 'locked') return null;

  const next = [...ordered];
  next[index] = neighbor;
  next[neighborIndex] = target;
  return next;
}
