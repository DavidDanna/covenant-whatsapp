// The bot's conversation: what to say back. It returns messages; it does not send them.
const W = require('./wa');
const cfg = require('./config');
const { store, money } = require('./catalog');

// Customer wrote something -> offer the catalog button with their personal link.
function onCustomerMessage(carts, incoming) {
  const code = carts.createCode(incoming.from);        // one new code per "Hi"
  const url = `${cfg.baseUrl}/shop/${code}`;           // <- the chat code travels inside this link
  const hello = incoming.name ? `Hi ${incoming.name.split(' ')[0]}! ` : 'Hi! ';
  return [W.linkButton(
    `${hello}Welcome to ${store.name}. Tap the button to pick your groceries. When you are done, tap "Done" on the page and your cart will appear here.`,
    'Shop the catalog',
    url,
    'Link works for 24 hours'
  )];
}

// The cart message that goes into the chat after the customer taps Done.
function cartSummary(cart) {
  const rows = cart.lines.map(l => `• ${l.qty} × ${l.name} (${l.unit}) — ${money(l.lineCents)}`);
  return W.text(`Here is your cart:\n\n${rows.join('\n')}\n\nTotal: ${money(cart.totalCents)}`);
}

module.exports = { onCustomerMessage, cartSummary };
