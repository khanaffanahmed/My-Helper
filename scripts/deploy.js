// `npm run deploy`: deploys to whichever Cloudflare account is signed in. Safe to run again and again.
// It creates the database the first time, applies new migrations, sets PIN_PEPPER once, then deploys.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, ''));
const database = config.d1_databases[0].database_name;
// Workers Builds sets this to the name of the Worker being built, which may differ from the config.
const worker = process.env.WRANGLER_CI_OVERRIDE_NAME || config.name;

const run = (args, env = {}) =>
  execFileSync('npx', ['wrangler', ...args], { stdio: 'inherit', env: { ...process.env, ...env } });
const read = (...args) =>
  execFileSync('npx', ['wrangler', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

// Wrangler's own messages for these point people the wrong way, so say what to do.
const HINTS = [
  [/CLOUDFLARE_API_TOKEN|not authenticated|not logged in/i, 'You are not signed in to Cloudflare. Run: npx wrangler login --device'],
  [/Authentication error|not authorized/i, 'Cloudflare refused access. In a Cloudflare build, add Account → D1 → Edit to the build token.'],
  [/More than one account/i, 'Choose an account first: export CLOUDFLARE_ACCOUNT_ID=your-account-id'],
];

function hasPepper() {
  try {
    const secrets = JSON.parse(read('secret', 'list', '--name', worker, '--format', 'json'));
    return secrets.some((secret) => secret.name === 'PIN_PEPPER');
  } catch (error) {
    // A Worker that does not exist yet has no secrets. Any other failure must stop the deploy.
    if (`${error.stdout}${error.stderr}`.includes(`Worker "${worker}" not found`)) return false;
    throw error;
  }
}

function deployWithNewPepper() {
  const [{ results }] = JSON.parse(
    read('d1', 'execute', 'DB', '--remote', '--json', '--command', 'SELECT COUNT(*) AS total FROM users'),
  );
  // Replacing the pepper would stop every existing account from logging in.
  if (results[0].total > 0) {
    throw new Error('PIN_PEPPER is missing but accounts already exist. See "PIN_PEPPER" in README.md.');
  }
  const folder = mkdtempSync(join(tmpdir(), 'jarvis-'));
  try {
    const file = join(folder, 'secrets.env');
    writeFileSync(file, `PIN_PEPPER=${randomBytes(32).toString('hex')}\n`, { mode: 0o600 });
    run(['deploy', '--secrets-file', file]);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function main() {
  if (!JSON.parse(read('d1', 'list', '--json')).some((each) => each.name === database)) {
    console.log(`Creating the D1 database "${database}"...`);
    read('d1', 'create', database);
  }
  // CI=true applies migrations without stopping to ask.
  run(['d1', 'migrations', 'apply', 'DB', '--remote'], { CI: 'true' });
  if (hasPepper()) run(['deploy']);
  else deployWithNewPepper();
}

try {
  main();
} catch (error) {
  const output = error.stderr ? `${error.stdout}${error.stderr}` : error.message;
  console.error(output);
  const hint = HINTS.find(([pattern]) => pattern.test(output));
  if (hint) console.error(`\n>>> ${hint[1]}\n`);
  console.error('Deploy stopped. See "If something goes wrong" in README.md.');
  process.exit(1);
}
