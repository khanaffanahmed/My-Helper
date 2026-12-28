// Small helpers shared by all screens. User data is only ever added as text, never as HTML.
import { api } from './api.js';

export function h(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (value === false || value === null || value === undefined) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

/** `shapes` is SVG markup written in our own code. */
export function icon(shapes) {
  const template = h('template');
  template.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${shapes}</svg>`;
  return template.content.firstChild;
}

// Dates are "YYYY-MM-DD" strings in the phone's own time zone, never UTC.
const pad = (number) => String(number).padStart(2, '0');
export const toISO = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const today = () => toISO(new Date());

export function fromISO(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function addDays(iso, days) {
  const date = fromISO(iso);
  date.setDate(date.getDate() + days);
  return toISO(date);
}

export const formatDate = (iso, options = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) =>
  fromISO(iso).toLocaleDateString(undefined, options);

export const tag = (label, tone) => h('span', { class: `tag tag-${tone}`, text: label });
export const emptyState = (message) => h('p', { class: 'card empty', text: message });
export const button = (label, onclick, style = '') =>
  h('button', {
    type: 'button',
    class: `button ${style}`,
    onclick: async () => {
      try {
        await onclick();
      } catch (error) {
        alert(error.message);
      }
    },
    text: label,
  });

/** One line of a list: optional tick box, then a large button that opens the item. */
export function itemRow({ title, details = [], tags = [], done = false, check, onOpen }) {
  const row = h('li', { class: done ? 'card row done' : 'card row' });
  if (check) {
    const box = h('input', { type: 'checkbox', 'aria-label': check.label });
    box.checked = check.checked;
    box.addEventListener('change', async () => {
      box.disabled = true;
      try {
        await check.onChange(box.checked);
      } catch (error) {
        box.checked = !box.checked;
        box.disabled = false;
        row.after(h('li', { class: 'card error', role: 'alert', text: error.message }));
      }
    });
    row.append(h('label', { class: 'check' }, box));
  }
  row.append(
    h(
      'button',
      { type: 'button', class: 'row-main', onclick: onOpen },
      h('span', { class: 'row-title', text: title }),
      details.filter(Boolean).map((detail) => h('span', { class: 'row-detail', text: detail })),
      tags.filter(Boolean),
    ),
  );
  return row;
}

let formCount = 0;

function input({ name, label, type = 'text', value = '', maxlength }) {
  const id = `field-${++formCount}-${name}`;
  let control;
  if (type === 'textarea') {
    control = h('textarea', { id, name, maxlength, rows: 3 });
  } else if (type === 'pin') {
    control = h('input', { id, name, type: 'password', inputmode: 'numeric', pattern: '[0-9]{4}', maxlength: 4, autocomplete: 'off' });
  } else {
    control = h('input', { id, name, type, maxlength, autocomplete: 'off' });
    if (name === 'username') control.setAttribute('autocapitalize', 'none');
  }
  control.value = value ?? '';
  return h('div', { class: 'field' }, h('label', { for: id, text: label }), control);
}

/** Replaces the screen with a form. Its buttons sit in the action bar, within thumb reach. */
export function showForm({ view, actions }, { title, intro, fields, submit = 'Save', danger, footer, onSubmit, onCancel, onDelete }) {
  const id = `form-${++formCount}`;
  const error = h('p', { class: 'error', role: 'alert', hidden: true });
  const form = h(
    'form',
    { id, class: 'card', novalidate: true },
    h('h2', { text: title }),
    intro && h('p', { class: 'intro', text: intro }),
    fields.map(input),
    footer,
  );
  const save = h('button', { type: 'submit', form: id, class: `button ${danger ? 'danger' : 'primary'}`, text: submit });

  async function run(action) {
    const buttons = actions.querySelectorAll('button');
    buttons.forEach((each) => (each.disabled = true));
    error.hidden = true;
    try {
      await action();
    } catch (failure) {
      error.textContent = failure.message;
      error.hidden = false;
    } finally {
      buttons.forEach((each) => (each.disabled = false));
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!save.disabled) run(() => onSubmit(Object.fromEntries(new FormData(form))));
  });

  view.replaceChildren(form);
  actions.replaceChildren(
    error,
    h(
      'div',
      { class: 'buttons' },
      onDelete && button('Delete', () => confirm('Delete this? This cannot be undone.') && run(onDelete), 'danger'),
      onCancel && button('Cancel', onCancel),
      save,
    ),
  );
}

/** The add / edit / delete form used by every feature. `path` is the feature's API path. */
export function editRecord(context, { path, noun, record, fields, onSaved }) {
  const send = async (url, method, body) => {
    await api(url, { method, body });
    if (body) onSaved?.(body);
    await context.rerender(); // keeps the buttons off until the new list is showing
  };
  showForm(context, {
    title: record ? `Edit ${noun}` : `Add ${noun}`,
    fields: fields.map((field) => ({ ...field, value: record ? record[field.name] : field.value })),
    onSubmit: (values) => send(record ? `${path}/${record.id}` : path, record ? 'PATCH' : 'POST', values),
    onDelete: record && (() => send(`${path}/${record.id}`, 'DELETE')),
    onCancel: context.rerender,
  });
}
