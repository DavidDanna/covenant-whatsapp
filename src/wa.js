// Everything that talks to WhatsApp: builds message payloads and sends them.
const cfg = require('./config');

// Limits from Meta's docs. We check them so a mistake fails here, not silently at Meta.
const LIMIT = { body: 1024, buttonLabel: 20, footer: 60 };

// A plain text message.
const text = (body) => ({ type: 'text', text: { body, preview_url: false } });

// An "interactive" message with ONE button that opens a web link (type cta_url).
function linkButton(body, label, url, footer) {
  if (body.length > LIMIT.body) throw new Error('WhatsApp limit: body is over 1024 characters');
  if (label.length > LIMIT.buttonLabel) throw new Error(`WhatsApp limit: button label over 20 characters: "${label}"`);
  const interactive = {
    type: 'cta_url',
    body: { text: body },
    action: { name: 'cta_url', parameters: { display_text: label, url } },
  };
  if (footer) {
    if (footer.length > LIMIT.footer) throw new Error('WhatsApp limit: footer is over 60 characters');
    interactive.footer = { text: footer };
  }
  return { type: 'interactive', interactive };
}

// Turn a message into readable lines (used for dry-run logs and the simulator).
function describe(msg) {
  if (msg.type === 'text') return msg.text.body;
  if (msg.type === 'interactive' && msg.interactive.type === 'cta_url') {
    const i = msg.interactive, p = i.action.parameters;
    return `${i.body.text}\n[ BUTTON: ${p.display_text} ]  -> ${p.url}${i.footer ? '\n(' + i.footer.text + ')' : ''}`;
  }
  return JSON.stringify(msg);
}

const outbox = [];                                     // every message sent in dry-run (tests read this)
const logger = { log: (line) => console.log(line) };   // tests/simulator can replace logger.log

// Send one message to a customer. In dry-run it is recorded and logged, not sent.
async function send(to, msg) {
  const phone = String(to).replace(/\D/g, '');
  const payload = { messaging_product: 'whatsapp', recipient_type: 'individual', to: phone, ...msg };

  if (cfg.dryRun) {
    outbox.push(payload);
    logger.log(`[dry-run] would send to +${phone}:\n  ` + describe(msg).replace(/\n/g, '\n  '));
    return { dryRun: true };
  }

  const res = await fetch(`https://graph.facebook.com/${cfg.graph}/${cfg.phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) console.error('WhatsApp send failed', res.status, JSON.stringify(json)); // never prints the token
  return json;
}

module.exports = { text, linkButton, describe, send, outbox, logger, LIMIT };
