// Log out, change PIN and delete account.
import { api } from '../api.js';
import { button, h, showForm } from '../ui.js';

function changePin(context) {
  showForm(context, {
    title: 'Change PIN',
    intro: 'A forgotten PIN cannot be recovered.',
    fields: [
      { name: 'currentPin', label: 'Current PIN', type: 'pin' },
      { name: 'newPin', label: 'New PIN', type: 'pin' },
      { name: 'newPinConfirm', label: 'New PIN again', type: 'pin' },
    ],
    onCancel: context.rerender,
    onSubmit: async (values) => {
      await api('account/pin', { method: 'POST', body: values });
      showMenu(context, 'Your PIN has been changed.');
    },
  });
}

function deleteAccount(context) {
  showForm(context, {
    title: 'Delete account',
    intro: 'This permanently deletes your account and everything you saved. It cannot be undone.',
    fields: [{ name: 'pin', label: 'Current PIN', type: 'pin' }],
    submit: 'Delete my account',
    danger: true,
    onCancel: context.rerender,
    onSubmit: async (values) => {
      await api('account', { method: 'DELETE', body: values });
      context.setUser(null, 'Your account has been deleted.');
    },
  });
}

function showMenu(context, message) {
  context.view.replaceChildren(
    h(
      'div',
      { class: 'card' },
      h('h2', { text: `Signed in as ${context.user.username}` }),
      message && h('p', { class: 'success', role: 'status', text: message }),
    ),
  );
  context.actions.replaceChildren(
    button('Change PIN', () => changePin(context)),
    button('Delete account', () => deleteAccount(context), 'danger'),
    button(
      'Log out',
      async () => {
        await api('account/logout', { method: 'POST', body: {} });
        context.setUser(null);
      },
      'primary',
    ),
  );
}

export const accountScreen = {
  title: 'Account',
  render: (context) => showMenu(context),
};
