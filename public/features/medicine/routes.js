import { crud, date, text } from '../../../src/lib.js';

export default crud({
  table: 'medicines',
  fields: {
    name: text('Name', 100, { required: true }),
    quantity: text('Quantity', 30),
    expiry_date: date('Expiry date', { required: true }),
    notes: text('Notes', 1000),
  },
  orderBy: 'expiry_date, name, id',
});
