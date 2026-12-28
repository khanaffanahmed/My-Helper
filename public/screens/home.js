// Today's summary: one card per enabled feature.
import { formatDate, h, tag, today } from '../ui.js';

export const homeScreen = (features) => ({
  title: 'Today',
  async render({ view }) {
    const now = today();
    const cards = features.map(({ id, card }) => {
      const body = h('div', {}, h('p', { class: 'empty', text: 'Loading…' }));
      const link = h('a', { class: 'card home-card', href: `#/${id}`, 'data-feature': id }, h('h2', { text: card.title }), body);
      return { card, body, link };
    });
    view.append(
      h('p', { class: 'today', text: formatDate(now, { weekday: 'long', day: 'numeric', month: 'long' }) }),
      ...cards.map((each) => each.link),
    );

    await Promise.all(
      cards.map(async ({ card, body }) => {
        try {
          const items = await card.items(now);
          body.replaceChildren(
            items.length
              ? h(
                  'ul',
                  {},
                  items.map((item) =>
                    h(
                      'li',
                      {},
                      h('span', { class: 'row-title', text: item.text }),
                      item.detail && h('span', { class: 'row-detail', text: item.detail }),
                      item.tag && tag(item.tag.label, item.tag.tone),
                    ),
                  ),
                )
              : h('p', { class: 'empty', text: card.empty }),
          );
        } catch (error) {
          body.replaceChildren(h('p', { class: 'error', text: error.message }));
        }
      }),
    );
  },
});
