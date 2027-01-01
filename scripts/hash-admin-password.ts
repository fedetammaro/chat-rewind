// Usage: read -rs PW && printf '%s' "$PW" | npm run -s hash-admin-password
import { hashAdminPassword } from '../src/server/password.ts';

const chunks: Buffer[] = [];
for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
const password = Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');

if (password === '') {
  console.error('Empty password: pipe it on stdin.');
  process.exit(1);
}
console.log(await hashAdminPassword(password));
