import { describe, expect, it } from 'vitest';
import { parseSender } from './sender-parsing.utils';

describe('parseSender', () => {
  it.each([
    [
      '"Jane Doe" <Jane@Example.com>',
      { name: 'Jane Doe', email: 'jane@example.com', domain: 'example.com' },
    ],
    [
      'Jane <jane@mail.example.co.uk>',
      { name: 'Jane', email: 'jane@mail.example.co.uk', domain: 'mail.example.co.uk' },
    ],
    ['"Doe, Jane \\"JD\\"" <j@x.io>', { name: 'Doe, Jane "JD"', email: 'j@x.io', domain: 'x.io' }],
    ['jane@example.com', { name: '', email: 'jane@example.com', domain: 'example.com' }],
    ['<jane@example.com>', { name: '', email: 'jane@example.com', domain: 'example.com' }],
    ['jane@example.com (Jane Doe)', { name: '', email: 'jane@example.com', domain: 'example.com' }],
    ['Mail Delivery Subsystem', { name: 'Mail Delivery Subsystem', email: '', domain: '' }],
    ['', { name: '', email: '', domain: '' }],
  ])('parses %j', (from, expected) => {
    expect(parseSender(from)).toEqual(expected);
  });
});
