import { api } from '../../api.js';

export default {
  title: 'Groceries to buy',
  empty: 'Nothing to buy today. Enjoy your day!',
  async items(today) {
    const items = await api('grocery');
    return items
      .filter((item) => !item.bought && item.needed_date <= today)
      .map((item) => ({
        text: item.name,
        detail: item.quantity && `Quantity: ${item.quantity}`,
        tag: item.needed_date < today && { label: 'Overdue', tone: 'red' },
      }));
  },
};
