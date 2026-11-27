import type { LineageTarget, SelectionTarget } from '../../../app/Navigation';

type Screen = SelectionTarget['screen'];
type FilterOf<S extends Screen> = Extract<SelectionTarget, { screen: S }>['filter'];

/** The lineage target for the rows behind a footer total: the screen, the filter it had on, and which figure. */
export function selectionTarget<S extends Screen>(screen: S, filter: FilterOf<S>, measure?: SelectionTarget['measure']): LineageTarget {
  return { kind: 'selection', id: JSON.stringify([screen, measure ?? null, filter]), screen, filter, measure } as SelectionTarget;
}
