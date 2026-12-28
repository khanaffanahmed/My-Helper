// Creates .dev.vars with a random local PIN_PEPPER if it does not exist yet.
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';

if (!existsSync('.dev.vars')) {
  writeFileSync('.dev.vars', `PIN_PEPPER=${randomBytes(32).toString('hex')}\n`, { mode: 0o600 });
}
