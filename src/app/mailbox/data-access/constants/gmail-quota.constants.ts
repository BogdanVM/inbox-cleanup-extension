// Gmail API quota, from https://developers.google.com/workspace/gmail/api/reference/quota
// (checked 2026-12-21). Google allows 6,000 units per user per minute, and per-user limits
// can't be raised. The per-project limit (1,200,000 a minute) doesn't matter for one user.

/**
 * Winnow's own budget, kept under Google's 6,000: in any 60 seconds at most
 * 600 (a full bucket) + 4,800 (the refill) = 5,400 units go out. The rest is headroom
 * for retries and for Google counting its minute differently from us.
 */
export const GMAIL_QUOTA_BUDGET = { unitsPerMinute: 4_800, burstUnits: 600 } as const;

/** Quota units per call. */
export const GMAIL_QUOTA_COST = {
  getProfile: 1,
  labelsList: 1,
  messagesList: 5,
  /** Per page of changes since the last sync. */
  historyList: 2,
  /** With format=metadata or minimal. Full, raw or html would cost 60. */
  messagesGet: 20,
  /** For up to 1,000 messages. Also how Winnow trashes (messages.trash would cost 20 each). */
  messagesBatchModify: 50,
} as const;
