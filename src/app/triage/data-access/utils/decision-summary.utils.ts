import type { Action, ActionType, Decision } from '../types/triage.types';
import { groupByAction } from './action-grouping.utils';
import { senderDisplayName, senderKey } from './sender-grouping.utils';

const PAST_TENSE: Record<ActionType, string> = {
  trash: 'trashed',
  archive: 'archived',
  label: 'moved',
  keep: 'kept',
};

/**
 * One line for the undo bar, e.g. "Trashed 23 messages from Medium" or
 * "142 messages from 31 senders: trashed 120, archived 22".
 */
export function summarizeDecisions(decisions: readonly Decision[]): string {
  const first = decisions[0];
  if (!first) return 'Nothing changed';

  const senderCount = new Set(decisions.map((d) => senderKey(d.message.sender))).size;
  const from =
    senderCount === 1
      ? ` from ${senderDisplayName(first.message.sender)}`
      : ` from ${senderCount} senders`;

  const byAction = groupByAction(decisions, (d) => d.action);
  if (byAction.length === 1) {
    return (
      capitalize(`${PAST_TENSE[first.action.type]} ${messages(decisions.length)}${from}`) +
      destination(first.action)
    );
  }

  const parts = byAction.map(
    ({ action, entries }) => `${PAST_TENSE[action.type]} ${entries.length}${destination(action)}`,
  );
  return `${capitalize(messages(decisions.length))}${from}: ${parts.join(', ')}`;
}

function destination(action: Action): string {
  return action.type === 'label' ? ` to ${action.label.name}` : '';
}

function messages(count: number): string {
  return `${count} message${count === 1 ? '' : 's'}`;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
