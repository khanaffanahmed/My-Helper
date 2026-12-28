import { crud, date, flag, json, text } from '../../../src/lib.js';

const handle = crud({
  table: 'grocery_items',
  fields: {
    name: text('Item', 100, { required: true }),
    quantity: text('Quantity', 30),
    needed_date: date('Date needed', { required: true }),
    bought: flag,
  },
  orderBy: 'bought, needed_date, id',
});

export default async function grocery(context) {
  const { request, db, userId, path } = context;
  // DELETE /api/grocery/bought clears everything ticked off.
  if (request.method === 'DELETE' && path.join('/') === 'bought') {
    await db.prepare('DELETE FROM grocery_items WHERE user_id = ? AND bought = 1').bind(userId).run();
    return json({ ok: true });
  }
  return handle(context);
}
