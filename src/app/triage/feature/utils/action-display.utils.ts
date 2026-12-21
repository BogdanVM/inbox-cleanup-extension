import type { Action } from '../../data-access/types/triage.types';

export function actionLabel(action: Action): string {
  switch (action.type) {
    case 'trash':
      return 'Trash';
    case 'archive':
      return 'Archive';
    case 'label':
      return `Move to ${action.label.name}`;
    case 'keep':
      return 'Keep';
  }
}

/** E.g. "Trash (20) · Archive (3)". */
export function formatActionCounts(counts: readonly { action: Action; count: number }[]): string {
  return counts.map(({ action, count }) => `${actionLabel(action)} (${count})`).join(' · ');
}
