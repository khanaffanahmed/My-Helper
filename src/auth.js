// Accounts: register, log in, log out, change PIN, delete account.
import { HttpError, json, notFound, readBody } from './lib.js';

const COOKIE = '__Host-session';
const SESSION_SECONDS = 30 * 24 * 60 * 60;
const MAX_PIN_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;
// Per IP address. Successful log-ins are not counted.
const IP_LIMITS = {
  login: { max: 30, windowMs: 15 * 60 * 1000 },
  register: { max: 30, windowMs: 60 * 60 * 1000 },
};
const LOCKED_MESSAGE = 'Too many wrong PINs. This account is locked for 15 minutes.';

const encoder = new TextEncoder();
const toHex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex) => new Uint8Array(hex.match(/../g).map((pair) => parseInt(pair, 16)));
const randomHex = (bytes) => toHex(crypto.getRandomValues(new Uint8Array(bytes)));
const sha256 = async (value) => toHex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));

function pepperKey(env) {
  if (!env.PIN_PEPPER) throw new Error('PIN_PEPPER secret is not set');
  return crypto.subtle.importKey('raw', encoder.encode(env.PIN_PEPPER), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}

const hmac = async (env, value) => toHex(await crypto.subtle.sign('HMAC', await pepperKey(env), encoder.encode(value)));

const hashPin = (env, salt, pin) => hmac(env, `pin:${salt}:${pin}`);

// crypto.subtle.verify compares in constant time.
const pinMatches = async (env, user, pin) =>
  crypto.subtle.verify('HMAC', await pepperKey(env), fromHex(user.pin_hash), encoder.encode(`pin:${user.pin_salt}:${pin}`));

function readPin(value, label = 'PIN') {
  if (typeof value !== 'string' || !/^\d{4}$/.test(value)) throw new HttpError(400, `${label} must be 4 digits.`);
  return value;
}

function readNewPin(pin, confirm) {
  readPin(pin, 'New PIN');
  if (pin !== confirm) throw new HttpError(400, 'The two PINs do not match.');
  return pin;
}

function readUsername(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_]{3,20}$/.test(value)) {
    throw new HttpError(400, 'Username must be 3 to 20 letters, numbers or underscores.');
  }
  return value;
}

/** Records an attempt from this IP address and rejects it if there have been too many. */
async function limitIp(request, env, kind) {
  const { max, windowMs } = IP_LIMITS[kind];
  const ipHash = await hmac(env, `ip:${request.headers.get('CF-Connecting-IP') ?? 'unknown'}`);
  const now = Date.now();
  await env.DB.prepare('DELETE FROM ip_events WHERE at < ?').bind(now - 60 * 60 * 1000).run();
  const event = await env.DB.prepare('INSERT INTO ip_events (ip_hash, kind, at) VALUES (?, ?, ?) RETURNING id')
    .bind(ipHash, kind, now)
    .first();
  const { total } = await env.DB.prepare(
    'SELECT COUNT(*) AS total FROM ip_events WHERE ip_hash = ? AND kind = ? AND at > ?',
  )
    .bind(ipHash, kind, now - windowMs)
    .first();
  if (total > max) {
    await env.DB.prepare('DELETE FROM ip_events WHERE id = ?').bind(event.id).run();
    throw new HttpError(429, 'Too many attempts from this network. Please try again later.');
  }
  return event.id;
}

const cookie = (value, maxAge) => `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;

async function startSession(env, user, status = 200) {
  const token = randomHex(32);
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
    env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(
      await sha256(token),
      user.id,
      now + SESSION_SECONDS * 1000,
    ),
  ]);
  return json({ user: { username: user.username } }, status, { 'Set-Cookie': cookie(token, SESSION_SECONDS) });
}

export async function getSession(request, env) {
  const token = request.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-session=([0-9a-f]{64})/)?.[1];
  if (!token) return null;
  return env.DB.prepare(
    `SELECT sessions.token_hash AS tokenHash, users.id AS userId, users.username
     FROM sessions JOIN users ON users.id = sessions.user_id
     WHERE sessions.token_hash = ? AND sessions.expires_at > ?`,
  )
    .bind(await sha256(token), Date.now())
    .first();
}

export async function requireSession(request, env) {
  const session = await getSession(request, env);
  if (!session) throw new HttpError(401, 'Please log in.');
  return session;
}

/**
 * Re-checks the PIN of a signed-in user (change PIN, delete account).
 * Five wrong tries sign this session out and lock the account.
 */
async function confirmPin(env, session, pin) {
  readPin(pin, 'Current PIN');
  const user = await env.DB.prepare('SELECT pin_salt, pin_hash FROM users WHERE id = ?').bind(session.userId).first();
  // Count the attempt before checking it, so parallel requests cannot get extra guesses.
  const attempt = await env.DB.prepare(
    'UPDATE sessions SET pin_failures = pin_failures + 1 WHERE token_hash = ? RETURNING pin_failures',
  )
    .bind(session.tokenHash)
    .first();
  if (!user || !attempt) throw new HttpError(401, 'Please log in.');

  const allowed = attempt.pin_failures <= MAX_PIN_FAILURES;
  if (allowed && (await pinMatches(env, user, pin))) {
    await env.DB.prepare('UPDATE sessions SET pin_failures = 0 WHERE token_hash = ?').bind(session.tokenHash).run();
    return;
  }
  if (attempt.pin_failures >= MAX_PIN_FAILURES) {
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET locked_until = ? WHERE id = ?').bind(Date.now() + LOCK_MS, session.userId),
      env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(session.tokenHash),
    ]);
    throw new HttpError(401, `${LOCKED_MESSAGE} You have been logged out.`);
  }
  throw new HttpError(403, 'Wrong current PIN.');
}

async function register(request, env) {
  const body = await readBody(request);
  const username = readUsername(body.username);
  const pin = readNewPin(body.pin, body.pinConfirm);
  await limitIp(request, env, 'register');

  const salt = randomHex(16);
  const user = await env.DB.prepare(
    `INSERT INTO users (username, pin_salt, pin_hash, created_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (username) DO NOTHING RETURNING id, username`,
  )
    .bind(username, salt, await hashPin(env, salt, pin), Date.now())
    .first();
  if (!user) throw new HttpError(409, 'That username is already taken.');
  return startSession(env, user, 201);
}

async function login(request, env) {
  const body = await readBody(request);
  const username = readUsername(body.username);
  const pin = readPin(body.pin);
  const eventId = await limitIp(request, env, 'login');
  const wrong = new HttpError(401, 'Wrong username or PIN.');

  const user = await env.DB.prepare('SELECT id, username, pin_salt, pin_hash FROM users WHERE username = ?')
    .bind(username)
    .first();
  if (!user) throw wrong;

  // Reserve one of the five attempts before checking the PIN. A lock that has expired starts a new count.
  const now = Date.now();
  const attempt = await env.DB.prepare(
    `UPDATE users SET
       failed_attempts = CASE WHEN locked_until > 0 THEN 1 ELSE failed_attempts + 1 END,
       locked_until = CASE WHEN locked_until = 0 AND failed_attempts + 1 >= ? THEN ? ELSE 0 END
     WHERE id = ? AND locked_until <= ?
     RETURNING locked_until`,
  )
    .bind(MAX_PIN_FAILURES, now + LOCK_MS, user.id, now)
    .first();
  if (!attempt) throw new HttpError(423, LOCKED_MESSAGE);

  if (!(await pinMatches(env, user, pin))) {
    if (attempt.locked_until) throw new HttpError(423, LOCKED_MESSAGE);
    throw wrong;
  }
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET failed_attempts = 0, locked_until = 0 WHERE id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM ip_events WHERE id = ?').bind(eventId),
  ]);
  return startSession(env, user);
}

async function logout(request, env) {
  const session = await getSession(request, env);
  if (session) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(session.tokenHash).run();
  return json({ user: null }, 200, { 'Set-Cookie': cookie('', 0) });
}

async function changePin(request, env) {
  const session = await requireSession(request, env);
  const body = await readBody(request);
  const newPin = readNewPin(body.newPin, body.newPinConfirm);
  await confirmPin(env, session, body.currentPin);

  const salt = randomHex(16);
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET pin_salt = ?, pin_hash = ?, failed_attempts = 0, locked_until = 0 WHERE id = ?').bind(
      salt,
      await hashPin(env, salt, newPin),
      session.userId,
    ),
    // Sign out every other device.
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').bind(session.userId, session.tokenHash),
  ]);
  return json({ ok: true });
}

async function deleteAccount(request, env) {
  const session = await requireSession(request, env);
  const body = await readBody(request);
  await confirmPin(env, session, body.pin);
  // Every feature table references users with ON DELETE CASCADE.
  await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(session.userId).run();
  return json({ user: null }, 200, { 'Set-Cookie': cookie('', 0) });
}

export async function handleAccount(request, env, path) {
  const route = `${request.method} ${path.join('/')}`;
  switch (route) {
    case 'GET ': {
      const session = await getSession(request, env);
      return json({ user: session ? { username: session.username } : null });
    }
    case 'DELETE ':
      return deleteAccount(request, env);
    case 'POST register':
      return register(request, env);
    case 'POST login':
      return login(request, env);
    case 'POST logout':
      return logout(request, env);
    case 'POST pin':
      return changePin(request, env);
    default:
      throw notFound();
  }
}
