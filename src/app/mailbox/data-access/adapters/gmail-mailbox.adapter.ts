import { GMAIL_QUOTA_COST as COST } from '../constants/gmail-quota.constants';
import { SystemLabelId } from '../constants/system-labels.constants';
import type { AccessTokenProvider } from '../types/access-token.types';
import type {
  Account,
  Label,
  LabelChanges,
  ListProgress,
  Mailbox,
  Message,
  MessageId,
} from '../types/mailbox.types';
import { GmailApiClient, GmailApiError, type GmailApiClientOptions } from './gmail-api.client';
import {
  METADATA_HEADERS,
  toLabel,
  toMessage,
  type GmailLabel,
  type GmailMessage,
} from './gmail-api.mappers';

const PAGE_SIZE_MAX = 500;
const BATCH_MODIFY_MAX_IDS = 1000;
/** The quota budget sets the pace (about 4 reads a second); a few requests in flight keep up. */
const PARALLEL_REQUESTS = 4;

export class GmailMailbox implements Mailbox {
  private readonly client: GmailApiClient;

  constructor(
    private readonly tokens: AccessTokenProvider,
    clientOptions?: GmailApiClientOptions,
  ) {
    this.client = new GmailApiClient(tokens, clientOptions);
  }

  async connect(): Promise<void> {
    await this.tokens.getToken({ interactive: true });
  }

  async getAccount(): Promise<Account> {
    const profile = await this.client.get<{ emailAddress: string }>('/profile', COST.getProfile);
    return { email: profile.emailAddress };
  }

  async listLabels(): Promise<Label[]> {
    const response = await this.client.get<{ labels?: GmailLabel[] }>('/labels', COST.labelsList);
    return (response.labels ?? []).map(toLabel);
  }

  async listMessages(
    query: string,
    limit: number,
    onProgress?: (progress: ListProgress) => void,
  ): Promise<Message[]> {
    const ids = await this.listMessageIds(query, limit);
    let loaded = 0;
    onProgress?.({ loaded, total: ids.length });

    const messages = await mapInParallel(ids, PARALLEL_REQUESTS, async (id) => {
      const message = await this.getMessage(id);
      onProgress?.({ loaded: ++loaded, total: ids.length });
      return message;
    });
    return messages.filter((message): message is Message => message !== null);
  }

  // Trash is the TRASH label (Gmail's labels guide lists it as manually applicable). Setting it
  // with batchModify costs 50 units per 1,000 messages; messages.trash costs 20 per message.
  // INBOX is removed too, which is what Gmail's own Delete looks like from the inbox.
  async trash(ids: MessageId[]): Promise<void> {
    await this.modifyLabels(ids, { add: [SystemLabelId.Trash], remove: [SystemLabelId.Inbox] });
  }

  async untrash(ids: MessageId[]): Promise<void> {
    await this.modifyLabels(ids, { remove: [SystemLabelId.Trash] });
  }

  async modifyLabels(ids: MessageId[], { add = [], remove = [] }: LabelChanges): Promise<void> {
    if (add.length === 0 && remove.length === 0) return;
    for (let start = 0; start < ids.length; start += BATCH_MODIFY_MAX_IDS) {
      await this.client.post('/messages/batchModify', COST.messagesBatchModify, {
        ids: ids.slice(start, start + BATCH_MODIFY_MAX_IDS),
        addLabelIds: add,
        removeLabelIds: remove,
      });
    }
  }

  private async listMessageIds(query: string, limit: number): Promise<string[]> {
    const ids: string[] = [];
    let pageToken: string | undefined;

    while (ids.length < limit) {
      const params = new URLSearchParams({
        q: query,
        maxResults: String(Math.min(PAGE_SIZE_MAX, limit - ids.length)),
      });
      if (pageToken) params.set('pageToken', pageToken);

      const page = await this.client.get<{ messages?: { id: string }[]; nextPageToken?: string }>(
        '/messages',
        COST.messagesList,
        params,
      );
      ids.push(...(page.messages ?? []).map((m) => m.id));

      pageToken = page.nextPageToken;
      if (!pageToken) break;
    }
    return ids.slice(0, limit);
  }

  /** Returns null when the message was deleted between listing and fetching it. */
  private async getMessage(id: string): Promise<Message | null> {
    const params = new URLSearchParams({ format: 'metadata' });
    for (const name of METADATA_HEADERS) params.append('metadataHeaders', name);
    const raw = await skipDeleted(
      this.client.get<GmailMessage>(`/messages/${id}`, COST.messagesGet, params),
    );
    return raw && toMessage(raw);
  }
}

/** A message deleted in the meantime (404) is nothing to act on: resolve to null. */
async function skipDeleted<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    if (error instanceof GmailApiError && error.status === 404) return null;
    throw error;
  }
}

/** Like Promise.all(items.map(fn)), but with at most `limit` calls in flight. Keeps input order. */
async function mapInParallel<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
