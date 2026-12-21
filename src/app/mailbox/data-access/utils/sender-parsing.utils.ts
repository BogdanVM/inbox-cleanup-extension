import type { Sender } from '../types/mailbox.types';

/** Parses a From header: `"Jane Doe" <jane@example.com>`, `Jane <j@x.io>` or `jane@example.com`. */
export function parseSender(from: string): Sender {
  const trimmed = from.trim();
  const bracketed = /^(.*?)\s*<([^<>]*)>\s*$/.exec(trimmed);

  const rawName = bracketed ? bracketed[1]! : '';
  const rawEmail = bracketed
    ? bracketed[2]!
    : (trimmed.split(/\s+/).find((token) => token.includes('@')) ?? '');
  const email = rawEmail.trim().toLowerCase();

  return {
    name: unquote(rawName.trim()) || (email ? '' : trimmed),
    email,
    domain: email.includes('@') ? email.slice(email.lastIndexOf('@') + 1) : '',
  };
}

function unquote(name: string): string {
  if (name.length >= 2 && name.startsWith('"') && name.endsWith('"')) {
    return name.slice(1, -1).replace(/\\(.)/g, '$1');
  }
  return name;
}
