import { describe, expect, it } from 'vitest';
import { decodeHtmlEntities, toMessage } from './gmail-api.mappers';

describe('decodeHtmlEntities', () => {
  it('decodes named, decimal and hex entities', () => {
    expect(
      decodeHtmlEntities('Tom &amp; Jerry&#39;s &quot;deal&quot; &lt;50% &#x2014; ok&gt;'),
    ).toBe('Tom & Jerry\'s "deal" <50% — ok>');
  });

  it('leaves unknown entities and plain ampersands alone', () => {
    expect(decodeHtmlEntities('R&D &bogus; a & b')).toBe('R&D &bogus; a & b');
  });
});

describe('toMessage', () => {
  it('maps Gmail metadata to a Message', () => {
    const message = toMessage({
      id: 'm1',
      threadId: 't1',
      labelIds: ['INBOX', 'UNREAD', 'CATEGORY_PROMOTIONS'],
      snippet: 'Don&#39;t miss out',
      internalDate: '1765530000000',
      payload: {
        headers: [
          { name: 'from', value: 'Shop <deals@shop.example>' },
          { name: 'SUBJECT', value: '50% off' },
          { name: 'List-Unsubscribe', value: '<https://shop.example/unsubscribe>' },
        ],
      },
    });

    expect(message).toEqual({
      id: 'm1',
      threadId: 't1',
      sender: { name: 'Shop', email: 'deals@shop.example', domain: 'shop.example' },
      subject: '50% off',
      snippet: "Don't miss out",
      receivedAt: new Date(1765530000000),
      labelIds: ['INBOX', 'UNREAD', 'CATEGORY_PROMOTIONS'],
      isUnread: true,
      isMailingList: true,
    });
  });

  it('tolerates missing optional fields', () => {
    const message = toMessage({ id: 'm2', threadId: 't2', internalDate: '0' });

    expect(message.subject).toBe('');
    expect(message.snippet).toBe('');
    expect(message.labelIds).toEqual([]);
    expect(message.isUnread).toBe(false);
    expect(message.isMailingList).toBe(false);
    expect(message.sender.email).toBe('');
  });
});
