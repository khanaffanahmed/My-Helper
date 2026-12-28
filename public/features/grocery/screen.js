import { api } from '../../api.js';
import { button, editRecord, emptyState, formatDate, h, itemRow, tag, today } from '../../ui.js';

export default {
  label: 'Grocery',
  title: 'Grocery List',
  icon: '<path d="M3 4h2l2.5 11h10L20 7H6"/><circle cx="9" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/>',

  async render(context) {
    const items = await api('grocery');
    const now = today();

    const edit = (record) =>
      editRecord(context, {
        path: 'grocery',
        noun: 'item',
        record,
        fields: [
          { name: 'name', label: 'Item', maxlength: 100 },
          { name: 'quantity', label: 'Quantity', maxlength: 30, value: '1' },
          { name: 'needed_date', label: 'Date needed', type: 'date', value: now },
        ],
      });

    context.view.append(
      items.length
        ? h(
            'ul',
            {},
            items.map((item) =>
              itemRow({
                title: item.name,
                details: [item.quantity && `Quantity: ${item.quantity}`, `Needed ${formatDate(item.needed_date)}`],
                tags: [!item.bought && item.needed_date < now && tag('Overdue', 'red')],
                done: item.bought,
                check: {
                  label: `Bought: ${item.name}`,
                  checked: item.bought,
                  onChange: async (bought) => {
                    await api(`grocery/${item.id}`, { method: 'PATCH', body: { bought } });
                    context.rerender();
                  },
                },
                onOpen: () => edit(item),
              }),
            ),
          )
        : emptyState('Your grocery list is empty.'),
    );

    context.actions.append(
      h(
        'div',
        { class: 'buttons' },
        items.some((item) => item.bought) &&
          button('Clear bought', async () => {
            if (!confirm('Remove all bought items?')) return;
            await api('grocery/bought', { method: 'DELETE' });
            context.rerender();
          }),
        button('Add item', () => edit(), 'primary'),
      ),
    );
  },
};
