import type { Action, ReviewItem, Suggestion } from '../types/triage.types';

export interface ActionGroup<T> {
  action: Action;
  entries: T[];
}

/** Two actions are the same when their type matches and, for `label`, the label too. */
export function actionKey(action: Action): string {
  return action.type === 'label' ? `label:${action.label.id}` : action.type;
}

/** Groups entries by action. Largest group first. */
export function groupByAction<T>(
  entries: readonly T[],
  actionOf: (entry: T) => Action,
): ActionGroup<T>[] {
  const groups = new Map<string, ActionGroup<T>>();
  for (const entry of entries) {
    const action = actionOf(entry);
    const key = actionKey(action);
    const group = groups.get(key);
    if (group) group.entries.push(entry);
    else groups.set(key, { action, entries: [entry] });
  }
  return [...groups.values()].sort((a, b) => b.entries.length - a.entries.length);
}

export type SuggestedItem = ReviewItem & { suggestion: Suggestion };

export function hasSuggestion(item: ReviewItem): item is SuggestedItem {
  return item.suggestion !== undefined;
}

/** E.g. [{ action: trash, count: 20 }, { action: archive, count: 3 }]. */
export function countSuggestedActions(
  items: readonly ReviewItem[],
): { action: Action; count: number }[] {
  return groupByAction(items.filter(hasSuggestion), (item) => item.suggestion.action).map(
    ({ action, entries }) => ({ action, count: entries.length }),
  );
}
