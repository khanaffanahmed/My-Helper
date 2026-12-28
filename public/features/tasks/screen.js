import { api } from '../../api.js';
import { button, editRecord, emptyState, formatDate, h, itemRow, tag, today } from '../../ui.js';

export default {
  label: 'Tasks',
  title: 'Tasks',
  icon: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12l3 3 5-6"/>',

  async render(context) {
    const tasks = await api('tasks');
    const now = today();

    const edit = (record) =>
      editRecord(context, {
        path: 'tasks',
        noun: 'task',
        record,
        fields: [
          { name: 'title', label: 'Title', maxlength: 200 },
          { name: 'due_date', label: 'Due date (optional)', type: 'date' },
        ],
      });

    context.view.append(
      tasks.length
        ? h(
            'ul',
            {},
            tasks.map((task) =>
              itemRow({
                title: task.title,
                details: [task.due_date ? `Due ${formatDate(task.due_date)}` : 'No due date'],
                tags: [!task.done && task.due_date && task.due_date < now && tag('Overdue', 'red')],
                done: task.done,
                check: {
                  label: `Done: ${task.title}`,
                  checked: task.done,
                  onChange: async (done) => {
                    await api(`tasks/${task.id}`, { method: 'PATCH', body: { done } });
                    context.rerender();
                  },
                },
                onOpen: () => edit(task),
              }),
            ),
          )
        : emptyState('No tasks yet.'),
    );

    context.actions.append(button('Add task', () => edit(), 'primary'));
  },
};
