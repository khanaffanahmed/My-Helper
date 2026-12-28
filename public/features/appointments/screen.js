// Month calendar with a dot on days that have appointments, and the list for the chosen day.
import { api } from '../../api.js';
import { button, editRecord, emptyState, formatDate, h, itemRow, toISO, today } from '../../ui.js';

let selected = null; // the chosen day, "YYYY-MM-DD"

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default {
  label: 'Calendar',
  title: 'Appointments',
  icon: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  reset: () => (selected = null),

  async render(context) {
    const appointments = await api('appointments');
    selected ??= today();

    const edit = (record) =>
      editRecord(context, {
        path: 'appointments',
        noun: 'appointment',
        record,
        fields: [
          { name: 'title', label: 'Title', maxlength: 120 },
          { name: 'date', label: 'Date', type: 'date', value: selected },
          { name: 'time', label: 'Time', type: 'time', value: '09:00' },
          { name: 'location', label: 'Location', maxlength: 200 },
          { name: 'notes', label: 'Notes', type: 'textarea', maxlength: 1000 },
        ],
        // Show the day the appointment was saved on.
        onSaved: (values) => (selected = values.date),
      });

    function draw() {
      const [year, month] = selected.split('-').map(Number);
      const now = today();
      const leadingBlanks = (new Date(year, month - 1, 1).getDay() + 6) % 7;
      const daysInMonth = new Date(year, month, 0).getDate();

      const changeMonth = (step) => () => {
        const first = toISO(new Date(year, month - 1 + step, 1));
        selected = first.slice(0, 7) === now.slice(0, 7) ? now : first;
        draw();
      };
      const arrow = (label, symbol, step) =>
        h('button', { type: 'button', class: 'button', 'aria-label': label, onclick: changeMonth(step), text: symbol });

      const days = Array.from({ length: daysInMonth }, (_, index) => {
        const iso = toISO(new Date(year, month - 1, index + 1));
        const count = appointments.filter((each) => each.date === iso).length;
        return h(
          'button',
          {
            type: 'button',
            class: iso === now ? 'day is-today' : 'day',
            'data-date': iso,
            'aria-pressed': String(iso === selected),
            'aria-label': formatDate(iso, { day: 'numeric', month: 'long' }) + (count ? `, ${count} appointment${count > 1 ? 's' : ''}` : ''),
            onclick: () => {
              selected = iso;
              draw();
            },
          },
          String(index + 1),
          count > 0 && h('span', { class: 'dot' }),
        );
      });

      const onDay = appointments.filter((each) => each.date === selected);

      context.view.replaceChildren(
        h(
          'div',
          { class: 'card calendar' },
          h(
            'div',
            { class: 'month' },
            arrow('Previous month', '‹', -1),
            h('h2', { text: formatDate(selected, { month: 'long', year: 'numeric' }) }),
            arrow('Next month', '›', 1),
          ),
          h(
            'div',
            { class: 'days' },
            WEEKDAYS.map((name) => h('span', { class: 'weekday', text: name })),
            Array.from({ length: leadingBlanks }, () => h('span')),
            days,
          ),
        ),
        h('h2', { class: 'selected-date', text: formatDate(selected) }),
        onDay.length
          ? h(
              'ul',
              {},
              onDay.map((each) =>
                itemRow({
                  title: each.title,
                  details: [each.location ? `${each.time} · ${each.location}` : each.time, each.notes],
                  onOpen: () => edit(each),
                }),
              ),
            )
          : emptyState('Nothing booked on this day.'),
      );
    }

    draw();
    context.actions.append(button('Add appointment', () => edit(), 'primary'));
  },
};
