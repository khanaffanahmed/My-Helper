import { api } from '../../api.js';
import { addDays } from '../../ui.js';

export function expiryStatus(expiryDate, today) {
  if (expiryDate < today) return { label: 'Expired', tone: 'red' };
  if (expiryDate <= addDays(today, 30)) return { label: 'Expires within 30 days', tone: 'amber' };
  return { label: 'OK', tone: 'green' };
}

export default {
  title: 'Medicines to check',
  empty: 'No medicines expired or expiring soon.',
  async items(today) {
    const medicines = await api('medicine'); // already sorted by soonest expiry
    return medicines
      .map((medicine) => ({ text: medicine.name, tag: expiryStatus(medicine.expiry_date, today) }))
      .filter((item) => item.tag.tone !== 'green');
  },
};
