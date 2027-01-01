import { serve } from '@hono/node-server';
import { Server } from 'node:http';
import { createApp } from './app.ts';
import { readConfig } from './config.ts';
import { openStore } from './store.ts';

let config;
try {
  config = readConfig(process.env);
} catch (err) {
  console.error(`Invalid configuration: ${(err as Error).message}`);
  process.exit(1);
}

const store = openStore(config.dbPath, Date.now);
const app = createApp({ store, now: Date.now, adminPasswordHash: config.adminPasswordHash, webRoot: config.webRoot, lang: config.lang });
const server = serve({ fetch: app.fetch, port: config.port }, (info) => console.log(`listening on ${info.port}`));

const SHUTDOWN_GRACE_MS = 3000; // well under Docker's 10 s stop timeout

function shutdown(): void {
  server.close(() => {
    store.close();
    process.exit(0);
  });
  // close() waits for requests in flight; a stuck one (e.g. headers never finished) would hold it for a minute.
  setTimeout(() => { if (server instanceof Server) server.closeAllConnections(); }, SHUTDOWN_GRACE_MS).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
