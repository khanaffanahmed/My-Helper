// Log in and create account.
import { api } from '../api.js';
import { h, showForm } from '../ui.js';

export const authScreen = (registering, notice) => ({
  title: 'JARVIS the Helper',
  render(context) {
    const fields = [
      { name: 'username', label: 'Username', maxlength: 20 },
      { name: 'pin', label: '4-digit PIN', type: 'pin' },
    ];
    if (registering) fields.push({ name: 'pinConfirm', label: 'PIN again', type: 'pin' });

    showForm(context, {
      title: registering ? 'Create account' : 'Log in',
      intro: registering
        ? 'Pick a username (3 to 20 letters, numbers or _) and a PIN. A forgotten PIN cannot be recovered, so keep it somewhere safe.'
        : notice,
      fields,
      footer: h('a', {
        class: 'switch',
        href: registering ? '#/' : '#/register',
        text: registering ? 'I already have an account' : 'Create a new account',
      }),
      submit: registering ? 'Create account' : 'Log in',
      onSubmit: async (values) => {
        const { user } = await api(registering ? 'account/register' : 'account/login', { method: 'POST', body: values });
        context.setUser(user);
      },
    });
  },
});
