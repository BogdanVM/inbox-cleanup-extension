import { afterEach, describe, expect, it, vi } from 'vitest';
import { MailboxNotConnectedError } from '../errors/mailbox.errors';
import type { AccessTokenProvider } from '../types/access-token.types';
import { GmailApiError } from './gmail-api.client';
import { GmailMailbox } from './gmail-mailbox.adapter';

/** Records every wait instead of sleeping, and every quota take, so tests run instantly. */
function fakePacing() {
  const pacing = {
    slept: [] as number[],
    costs: [] as number[],
    exhausted: 0,
    sleep: async (ms: number) => {
      pacing.slept.push(ms);
    },
    limiter: {
      take: async (units: number) => {
        pacing.costs.push(units);
      },
      exhaust: () => {
        pacing.exhausted++;
      },
    },
  };
  return pacing;
}

const NO_WAIT = { sleep: async () => {} };

function fakeTokens(): AccessTokenProvider & { issued: string[]; invalidated: string[] } {
  let counter = 0;
  const issued: string[] = [];
  const invalidated: string[] = [];
  return {
    issued,
    invalidated,
    async getToken() {
      const token = `token-${++counter}`;
      issued.push(token);
      return token;
    },
    async invalidate(token) {
      invalidated.push(token);
    },
  };
}

interface Call {
  method: string;
  url: URL;
  token: string;
  body: unknown;
}

/** Routes fetch calls to `handler`, which returns [status, body?, headers?]. No body means "empty". */
function stubFetch(handler: (call: Call) => [number, unknown?, Record<string, string>?]) {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}) => {
    const headers = init.headers as Record<string, string>;
    const call: Call = {
      method: init.method ?? 'GET',
      url: new URL(input),
      token: headers.Authorization!.replace('Bearer ', ''),
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    };
    calls.push(call);
    const [status, body, responseHeaders] = handler(call);
    return new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: responseHeaders,
    });
  });
  return calls;
}

const rawMessage = (id: string) => ({
  id,
  threadId: `t-${id}`,
  internalDate: '0',
  payload: { headers: [{ name: 'Subject', value: `Subject ${id}` }] },
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('GmailMailbox.listMessages', () => {
  it('pages through results up to the limit, keeps order and skips deleted messages', async () => {
    stubFetch(({ url }) => {
      if (url.pathname.endsWith('/messages')) {
        expect(url.searchParams.get('q')).toBe('in:inbox');
        return url.searchParams.get('pageToken') === 'p2'
          ? [200, { messages: [{ id: 'c' }, { id: 'd' }] }]
          : [200, { messages: [{ id: 'a' }, { id: 'b' }], nextPageToken: 'p2' }];
      }
      const id = url.pathname.split('/').pop()!;
      if (id === 'b') return [404, { error: 'not found' }];
      return [200, rawMessage(id)];
    });

    const messages = await new GmailMailbox(fakeTokens(), NO_WAIT).listMessages('in:inbox', 3);

    expect(messages.map((m) => m.subject)).toEqual(['Subject a', 'Subject c']);
  });

  it('asks only for the metadata headers it maps and reports progress', async () => {
    const calls = stubFetch(({ url }) =>
      url.pathname.endsWith('/messages')
        ? [200, { messages: [{ id: 'a' }, { id: 'b' }] }]
        : [200, rawMessage(url.pathname.split('/').pop()!)],
    );
    const progress: string[] = [];

    await new GmailMailbox(fakeTokens(), NO_WAIT).listMessages('in:inbox', 10, (p) =>
      progress.push(`${p.loaded}/${p.total}`),
    );

    const get = calls.find((c) => c.url.pathname.endsWith('/messages/a'))!;
    expect(get.url.searchParams.get('format')).toBe('metadata');
    expect(get.url.searchParams.getAll('metadataHeaders')).toEqual([
      'From',
      'Subject',
      'List-Unsubscribe',
    ]);
    expect(progress).toEqual(['0/2', '1/2', '2/2']);
  });
});

describe('GmailMailbox changes', () => {
  it('trashes by adding TRASH and removing INBOX in one call, and untrashes by removing TRASH', async () => {
    const calls = stubFetch(() => [204]);
    const mailbox = new GmailMailbox(fakeTokens(), NO_WAIT);

    await mailbox.trash(['a', 'b']);
    await mailbox.untrash(['a', 'b']);

    expect(calls.map((c) => [c.url.pathname.replace(/^.*\/users\/me/, ''), c.body])).toEqual([
      [
        '/messages/batchModify',
        { ids: ['a', 'b'], addLabelIds: ['TRASH'], removeLabelIds: ['INBOX'] },
      ],
      ['/messages/batchModify', { ids: ['a', 'b'], addLabelIds: [], removeLabelIds: ['TRASH'] }],
    ]);
  });

  it('sends nothing for an empty list', async () => {
    const calls = stubFetch(() => [204]);

    await new GmailMailbox(fakeTokens(), NO_WAIT).trash([]);

    expect(calls).toHaveLength(0);
  });

  it('modifies labels in chunks of 1000 and handles the empty response', async () => {
    const calls = stubFetch(() => [204]);
    const ids = Array.from({ length: 1001 }, (_, i) => `m${i}`);

    await new GmailMailbox(fakeTokens(), NO_WAIT).modifyLabels(ids, {
      add: ['Label_1'],
      remove: ['INBOX'],
    });

    expect(calls).toHaveLength(2);
    expect(calls[0]!.url.pathname).toMatch(/\/messages\/batchModify$/);
    expect(calls[0]!.body).toEqual({
      ids: ids.slice(0, 1000),
      addLabelIds: ['Label_1'],
      removeLabelIds: ['INBOX'],
    });
    expect((calls[1]!.body as { ids: string[] }).ids).toEqual(['m1000']);
  });

  it('skips the request when there is nothing to change', async () => {
    const calls = stubFetch(() => [204]);

    await new GmailMailbox(fakeTokens(), NO_WAIT).modifyLabels(['a'], {});

    expect(calls).toHaveLength(0);
  });
});

describe('GmailMailbox token handling', () => {
  it('refreshes a rejected token once and retries', async () => {
    const tokens = fakeTokens();
    stubFetch(({ token }) =>
      token === 'token-1' ? [401, { error: 'expired' }] : [200, { emailAddress: 'me@x.io' }],
    );

    const account = await new GmailMailbox(tokens, NO_WAIT).getAccount();

    expect(account.email).toBe('me@x.io');
    expect(tokens.invalidated).toEqual(['token-1']);
  });

  it('reports a missing grant as not connected', async () => {
    const tokens: AccessTokenProvider = {
      getToken: async () => {
        throw new MailboxNotConnectedError();
      },
      invalidate: async () => {},
    };

    await expect(new GmailMailbox(tokens).listLabels()).rejects.toBeInstanceOf(
      MailboxNotConnectedError,
    );
  });
});

describe('GmailMailbox quota pacing', () => {
  it('charges each call its Gmail quota cost before sending it', async () => {
    stubFetch(({ url, method }) => {
      if (method === 'POST') return [204];
      if (url.pathname.endsWith('/profile')) return [200, { emailAddress: 'me@x.io' }];
      if (url.pathname.endsWith('/labels')) return [200, { labels: [] }];
      if (url.pathname.endsWith('/messages')) return [200, { messages: [{ id: 'a' }] }];
      return [200, rawMessage('a')];
    });
    const pacing = fakePacing();
    const mailbox = new GmailMailbox(fakeTokens(), pacing);

    await mailbox.getAccount();
    await mailbox.listLabels();
    await mailbox.listMessages('in:inbox', 10);
    await mailbox.trash(['a']);
    await mailbox.untrash(['a']);
    await mailbox.modifyLabels(['a'], { remove: ['INBOX'] });

    // Trash and untrash go through batchModify: 50 units each, however many messages.
    expect(pacing.costs).toEqual([1, 1, 5, 20, 50, 50, 50]);
  });

  it('backs off 1 s, 2 s, 4 s… on rate limits and pauses all requests', async () => {
    let attempts = 0;
    stubFetch(() =>
      ++attempts <= 3
        ? [403, { error: { errors: [{ reason: 'userRateLimitExceeded' }] } }]
        : [200, { labels: [] }],
    );
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const pacing = fakePacing();

    await new GmailMailbox(fakeTokens(), pacing).listLabels();

    expect(pacing.slept).toEqual([1_000, 2_000, 4_000]);
    expect(pacing.exhausted).toBe(3);
  });

  it('caps a single wait at 32 s, but waits longer when Gmail asks for it', async () => {
    let attempts = 0;
    stubFetch(() =>
      ++attempts === 1
        ? [429, { error: 'busy' }, { 'Retry-After': '45' }]
        : [500, { error: 'oops' }],
    );
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const pacing = fakePacing();

    await new GmailMailbox(fakeTokens(), pacing).listLabels().catch(() => {});

    expect(pacing.slept).toEqual([45_000, 2_000, 4_000, 8_000, 16_000, 32_000]);
    expect(pacing.exhausted).toBe(1); // a 500 is a server error, not a rate limit
  });

  it('gives up after the last retry with a readable message', async () => {
    const calls = stubFetch(() => [429, { error: 'rateLimitExceeded' }]);

    const error = await new GmailMailbox(fakeTokens(), { ...fakePacing(), maxRetries: 2 })
      .listLabels()
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(GmailApiError);
    expect((error as Error).message).toBe(
      "Gmail's rate limit was reached (HTTP 429). Wait a minute, then try again.",
    );
    expect(calls).toHaveLength(3);
  });

  it('does not retry errors that waiting cannot fix', async () => {
    const calls = stubFetch(() => [400, { error: 'invalid query' }]);

    await expect(new GmailMailbox(fakeTokens(), fakePacing()).listLabels()).rejects.toThrow(
      'Gmail API error 400',
    );
    expect(calls).toHaveLength(1);
  });
});
