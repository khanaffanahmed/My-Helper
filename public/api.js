// Calls to our own API. Responses are never cached.

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const OFFLINE_MESSAGE = 'You are offline. Connect to the internet to see and save your chores.';

let signedOutHandler = () => {};
export const onSignedOut = (handler) => (signedOutHandler = handler);

export async function api(path, { method = 'GET', body } = {}) {
  let response;
  try {
    response = await fetch(`/api/${path}`, {
      method,
      cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, OFFLINE_MESSAGE);
  }
  const data = await response.json().catch(() => ({}));
  if (response.ok) return data;

  // A 401 anywhere except the log-in form means the session has ended.
  if (response.status === 401 && path !== 'account/login') signedOutHandler(data.error);
  throw new ApiError(response.status, data.error || 'Something went wrong. Please try again.');
}
