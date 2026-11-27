// Generate a random MCP_AUTH_TOKEN and save it to .env (gitignored). Never prints the token.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';

const token = randomBytes(32).toString('base64url');
const file = new URL('../.env', import.meta.url);
const lines = existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter((l) => l && !l.startsWith('MCP_AUTH_TOKEN=')) : [];
writeFileSync(file, [...lines, `MCP_AUTH_TOKEN=${token}`].join('\n') + '\n');
chmodSync(file, 0o600);
console.log('Saved a new MCP_AUTH_TOKEN to .env (readable only by you).');
console.log('In Claude, add a request header to the connector:  Authorization: Bearer <the token from .env>');
