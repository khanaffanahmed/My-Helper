import { crud, date, text, time } from '../../../src/lib.js';

export default crud({
  table: 'appointments',
  fields: {
    title: text('Title', 120, { required: true }),
    date: date('Date', { required: true }),
    time: time('Time'),
    location: text('Location', 200),
    notes: text('Notes', 1000),
  },
  orderBy: 'date, time, id',
});
