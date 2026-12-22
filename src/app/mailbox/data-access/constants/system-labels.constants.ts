/**
 * System label IDs Winnow relies on. They are Gmail's; another provider's adapter
 * would map its folders and flags onto these same IDs.
 */
export const SystemLabelId = {
  Inbox: 'INBOX',
  Unread: 'UNREAD',
  Trash: 'TRASH',
  Promotions: 'CATEGORY_PROMOTIONS',
  Social: 'CATEGORY_SOCIAL',
} as const;
