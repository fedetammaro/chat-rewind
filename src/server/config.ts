import { isAdminPasswordHash } from './password.ts';

export interface Config { port: number; dbPath: string; webRoot: string; adminPasswordHash: string }

/** Error messages name the variable only, never its value. */
export function readConfig(env: Record<string, string | undefined>): Config {
  const portText = env.PORT ?? '3000';
  const port = Number(portText);
  if (!/^\d+$/.test(portText) || port < 1 || port > 65535) throw new Error('PORT must be an integer between 1 and 65535');
  const adminPasswordHash = env.ADMIN_PASSWORD_HASH;
  if (adminPasswordHash === undefined || adminPasswordHash === '') throw new Error('ADMIN_PASSWORD_HASH is required');
  if (!isAdminPasswordHash(adminPasswordHash)) {
    throw new Error('ADMIN_PASSWORD_HASH is not a valid hash (generate it with npm run hash-admin-password)');
  }
  return { port, dbPath: env.DB_PATH ?? '/data/rewind.sqlite', webRoot: env.WEB_ROOT ?? 'dist/web', adminPasswordHash };
}
