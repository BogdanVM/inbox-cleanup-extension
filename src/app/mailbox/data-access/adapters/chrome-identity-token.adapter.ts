import { browser } from 'wxt/browser';
import { MailboxNotConnectedError } from '../errors/mailbox.errors';
import type { AccessTokenProvider } from '../types/access-token.types';

/** Chrome's built-in Google sign-in. Uses the account the Chrome profile is signed in with. */
export const chromeIdentityTokenProvider: AccessTokenProvider = {
  async getToken({ interactive }) {
    let token: string | undefined;
    try {
      ({ token } = await browser.identity.getAuthToken({ interactive }));
    } catch (error) {
      if (!interactive) throw new MailboxNotConnectedError();
      throw new MailboxNotConnectedError(error instanceof Error ? error.message : String(error));
    }
    if (!token) throw new MailboxNotConnectedError();
    return token;
  },

  async invalidate(token) {
    await browser.identity.removeCachedAuthToken({ token });
  },
};
