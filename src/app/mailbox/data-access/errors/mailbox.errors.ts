/** Access hasn't been granted yet, or was revoked. Call `Mailbox.connect()`. */
export class MailboxNotConnectedError extends Error {
  constructor(message = 'Mailbox is not connected.') {
    super(message);
    this.name = 'MailboxNotConnectedError';
  }
}
