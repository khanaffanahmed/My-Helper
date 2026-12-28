import { crud, date, flag, text } from '../../../src/lib.js';

export default crud({
  table: 'tasks',
  fields: {
    title: text('Title', 200, { required: true }),
    due_date: date('Due date'),
    done: flag,
  },
  orderBy: 'done, due_date IS NULL, due_date, id',
});
