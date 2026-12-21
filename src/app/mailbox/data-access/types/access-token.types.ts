/** Seam for other browsers: Edge/Brave/Firefox would use launchWebAuthFlow instead. */
export interface AccessTokenProvider {
  /** `interactive: false` never shows UI and throws MailboxNotConnectedError when no grant exists. */
  getToken(options: { interactive: boolean }): Promise<string>;
  /** Drops a token the provider rejected, so the next getToken fetches a fresh one. */
  invalidate(token: string): Promise<void>;
}
