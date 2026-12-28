import { api } from '../../api.js';
import { button, editRecord, emptyState, formatDate, h, itemRow, tag, today } from '../../ui.js';
import { expiryStatus } from './card.js';

export default {
  label: 'Medicine',
  title: 'Medicine Cabinet',
  icon: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M12 10.5v6M9 13.5h6"/>',

  async render(context) {
    const medicines = await api('medicine');
    const now = today();

    const edit = (record) =>
      editRecord(context, {
        path: 'medicine',
        noun: 'medicine',
        record,
        fields: [
          { name: 'name', label: 'Name', maxlength: 100 },
          { name: 'quantity', label: 'Quantity', maxlength: 30 },
          { name: 'expiry_date', label: 'Expiry date', type: 'date' },
          { name: 'notes', label: 'Notes', type: 'textarea', maxlength: 1000 },
        ],
      });

    context.view.append(
      medicines.length
        ? h(
            'ul',
            {},
            medicines.map((medicine) => {
              const status = expiryStatus(medicine.expiry_date, now);
              return itemRow({
                title: medicine.name,
                details: [
                  medicine.quantity && `Quantity: ${medicine.quantity}`,
                  `Expires ${formatDate(medicine.expiry_date)}`,
                  medicine.notes,
                ],
                tags: [tag(status.label, status.tone)],
                onOpen: () => edit(medicine),
              });
            }),
          )
        : emptyState('Your medicine cabinet is empty.'),
    );

    context.actions.append(button('Add medicine', () => edit(), 'primary'));
  },
};
