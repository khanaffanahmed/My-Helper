// Shared helpers for API responses, input validation and per-user CRUD.

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const json = (data, status = 200, headers = {}) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

export const notFound = () => new HttpError(404, 'Not found.');

export async function readBody(request) {
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) {
    throw new HttpError(415, 'Send the data as JSON.');
  }
  const raw = await request.text();
  if (raw.length > 10_000) throw new HttpError(413, 'That is too much data.');
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'Invalid JSON.');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Invalid JSON.');
  return body;
}

export const text = (label, max, { required = false } = {}) => (value) => {
  const result = value ?? '';
  if (typeof result !== 'string') throw new HttpError(400, `${label} must be text.`);
  const trimmed = result.trim();
  if (required && !trimmed) throw new HttpError(400, `${label} is required.`);
  if (trimmed.length > max) throw new HttpError(400, `${label} must be ${max} characters or fewer.`);
  return trimmed;
};

export const date = (label, { required = false } = {}) => (value) => {
  if (value === undefined || value === null || value === '') {
    if (required) throw new HttpError(400, `${label} is required.`);
    return null;
  }
  const valid =
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().startsWith(value);
  if (!valid) throw new HttpError(400, `${label} must be a real date.`);
  return value;
};

export const time = (label) => (value) => {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw new HttpError(400, `${label} is required.`);
  }
  return value;
};

export const flag = (value) => (value ? 1 : 0);

/**
 * List, create, read, update and delete rows of one table.
 * Every statement is limited to the signed-in user.
 * `table`, `fields` and `orderBy` come from our own code, never from the request.
 */
export function crud({ table, fields, orderBy }) {
  const columns = Object.keys(fields);
  const returning = `id, ${columns.join(', ')}`;

  return async function handle({ request, db, userId, path }) {
    const { method } = request;

    if (path.length === 0) {
      if (method === 'GET') {
        const { results } = await db
          .prepare(`SELECT ${returning} FROM ${table} WHERE user_id = ? ORDER BY ${orderBy}`)
          .bind(userId)
          .all();
        return json(results);
      }
      if (method === 'POST') {
        const body = await readBody(request);
        const values = columns.map((column) => fields[column](body[column]));
        const row = await db
          .prepare(
            `INSERT INTO ${table} (user_id, ${columns.join(', ')})
             VALUES (?, ${columns.map(() => '?').join(', ')}) RETURNING ${returning}`,
          )
          .bind(userId, ...values)
          .first();
        return json(row, 201);
      }
    }

    if (path.length === 1 && /^\d{1,15}$/.test(path[0])) {
      const id = Number(path[0]);
      let row;
      if (method === 'GET') {
        row = await db
          .prepare(`SELECT ${returning} FROM ${table} WHERE id = ? AND user_id = ?`)
          .bind(id, userId)
          .first();
      } else if (method === 'PATCH') {
        const body = await readBody(request);
        const changed = columns.filter((column) => Object.hasOwn(body, column));
        if (!changed.length) throw new HttpError(400, 'Nothing to change.');
        const values = changed.map((column) => fields[column](body[column]));
        row = await db
          .prepare(
            `UPDATE ${table} SET ${changed.map((column) => `${column} = ?`).join(', ')}
             WHERE id = ? AND user_id = ? RETURNING ${returning}`,
          )
          .bind(...values, id, userId)
          .first();
      } else if (method === 'DELETE') {
        row = await db
          .prepare(`DELETE FROM ${table} WHERE id = ? AND user_id = ? RETURNING id`)
          .bind(id, userId)
          .first();
      }
      if (row) return json(row);
    }

    throw notFound();
  };
}
