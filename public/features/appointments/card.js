import { api } from '../../api.js';

export default {
  title: 'Appointments today',
  empty: 'No appointments today.',
  async items(today) {
    const appointments = await api('appointments'); // already sorted by date and time
    return appointments
      .filter((each) => each.date === today)
      .map((each) => ({ text: `${each.time} ${each.title}`, detail: each.location }));
  },
};
