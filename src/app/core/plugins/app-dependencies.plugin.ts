// Composition root: the only place that picks concrete adapters.
// Going public or adding browsers/providers means swapping adapters here.
import type { Plugin } from 'vue';
import { chromeIdentityTokenProvider } from '@/app/mailbox/data-access/adapters/chrome-identity-token.adapter';
import { GmailMailbox } from '@/app/mailbox/data-access/adapters/gmail-mailbox.adapter';
import { MailboxDatabase } from '@/app/mailbox/data-access/adapters/mailbox.database';
import { DexieMessageCache } from '@/app/mailbox/data-access/adapters/message-cache.repository';
import { DexieDecisionLog } from '@/app/triage/data-access/adapters/decision-log.repository';
import { TriageDatabase } from '@/app/triage/data-access/adapters/triage.database';
import { DexieUndoLog } from '@/app/triage/data-access/adapters/undo-log.repository';
import { TriageService } from '@/app/triage/data-access/services/triage.service';
import { createTriageStore, TriageStoreKey } from '@/app/triage/data-access/store/triage.store';

export const appDependencies: Plugin = {
  install(app) {
    const mailbox = new GmailMailbox({
      tokens: chromeIdentityTokenProvider,
      cache: new DexieMessageCache(new MailboxDatabase()),
    });
    const database = new TriageDatabase();
    const triage = new TriageService({
      mailbox,
      undoLog: new DexieUndoLog(database),
      decisionLog: new DexieDecisionLog(database),
    });

    app.provide(TriageStoreKey, createTriageStore({ mailbox, triage }));
  },
};
