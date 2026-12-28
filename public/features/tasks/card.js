import { api } from '../../api.js';

export default {
  title: 'Tasks due',
  empty: 'No tasks due. Nicely done!',
  async items(today) {
    const tasks = await api('tasks');
    return tasks
      .filter((task) => !task.done && task.due_date && task.due_date <= today)
      .map((task) => ({ text: task.title, tag: task.due_date < today && { label: 'Overdue', tone: 'red' } }));
  },
};
