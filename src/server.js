// The web server. It has two jobs:
//   1. Talk to WhatsApp:   GET/POST /webhook
//   2. Serve the catalog:  /shop/<code>  plus a small API the page calls
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const cfg = require('./config');
const W = require('./wa');
const { CartStore } = require('./carts');
const { store, products, priceCart } = require('./catalog');
const { onCustomerMessage, cartSummary } = require('./flow');

const PUBLIC = path.join(__dirname, '..', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.jpg': 'image/jpeg' };

// ---- WhatsApp webhook helpers -------------------------------------------------

// Meta signs every webhook POST. If APP_SECRET is set, reject anything not signed by Meta.
function validSignature(raw, header, secret = cfg.appSecret) {
  if (!secret) return true; // local testing only
  if (!header || !header.startsWith('sha256=')) return false;
  const expected = Buffer.from('sha256=' + crypto.createHmac('sha256', secret).update(raw).digest('hex'));
  const got = Buffer.from(header);
  return got.length === expected.length && crypto.timingSafeEqual(got, expected);
}

// Meta's webhook JSON is deeply nested. Pull out just: who wrote, their name, and the message id.
function parseWebhook(body) {
  const out = [];
  for (const entry of body.entry || []) for (const change of entry.changes || []) {
    const v = change.value || {};
    const names = Object.fromEntries((v.contacts || []).map(c => [c.wa_id, c.profile && c.profile.name]));
    for (const m of v.messages || []) out.push({ from: m.from, name: names[m.from], msgId: m.id, type: m.type });
  }
  return out;
}

const seen = new Set(); // Meta retries webhooks; skip message ids we already handled
async function processWebhook(carts, body) {
  for (const msg of parseWebhook(body)) {
    if (seen.has(msg.msgId)) continue;
    seen.add(msg.msgId);
    for (const reply of onCustomerMessage(carts, msg)) await W.send(msg.from, reply);
  }
}

// ---- The server ---------------------------------------------------------------

function createServer(carts = new CartStore(path.join(cfg.dataDir, 'carts.json'))) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const chunks = []; for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks);

    const reply = (code, body, type = 'text/plain; charset=utf-8') => { res.writeHead(code, { 'Content-Type': type }); res.end(body); };
    const json = (code, obj) => reply(code, JSON.stringify(obj), 'application/json');
    const file = (name, dir = '') => { // serve one file from /public (basename stops "../" tricks)
      const f = path.join(PUBLIC, dir, path.basename(name));
      return fs.existsSync(f) ? reply(200, fs.readFileSync(f), TYPES[path.extname(f)]) : reply(404, 'Not found');
    };

    try {
      // WhatsApp setup check: Meta calls this once when you save the webhook URL.
      if (url.pathname === '/webhook' && req.method === 'GET') {
        const ok = url.searchParams.get('hub.mode') === 'subscribe' && cfg.verifyToken
          && url.searchParams.get('hub.verify_token') === cfg.verifyToken;
        return ok ? reply(200, url.searchParams.get('hub.challenge')) : reply(403, 'Forbidden');
      }

      // WhatsApp tells us a customer wrote to us.
      if (url.pathname === '/webhook' && req.method === 'POST') {
        if (!validSignature(raw, req.headers['x-hub-signature-256'])) return reply(401, 'Bad signature');
        reply(200, 'ok'); // answer Meta fast, then do the work
        return processWebhook(carts, JSON.parse(raw.toString() || '{}')).catch(e => console.error('webhook error', e));
      }

      // The catalog page itself. The code in the URL is the chat code.
      const shop = url.pathname.match(/^\/shop\/([\w-]+)$/);
      if (shop && req.method === 'GET') {
        return carts.get(shop[1]) ? file('shop.html') : reply(404, 'This link has expired. Message us on WhatsApp for a new one.');
      }

      // The page asks for the product list (and any cart already saved for this code).
      const api = url.pathname.match(/^\/api\/shop\/([\w-]+)(\/done)?$/);
      if (api) {
        const rec = carts.get(api[1]);
        if (!rec) return json(404, { error: 'This link has expired.' });

        if (!api[2] && req.method === 'GET') {
          return json(200, { store, products, saved: rec.cart, backToWhatsApp: cfg.businessWaNumber ? `https://wa.me/${cfg.businessWaNumber}` : null });
        }

        // The Done button. Price the cart, save it under the code, send it into the chat.
        if (api[2] && req.method === 'POST') {
          let cart;
          try { cart = priceCart(JSON.parse(raw.toString()).items); }
          catch (e) { return json(e.status || 400, { error: e.message }); }
          if (cart.lines.length === 0) return json(400, { error: 'Your cart is empty. Add something first.' });
          carts.saveCart(api[1], cart);
          const sent = await W.send(rec.phone, cartSummary(cart)); // rec.phone is who the code belongs to
          if (sent.error) return json(502, { error: 'Your cart is saved, but we could not message you on WhatsApp. Please try Done again.' });
          return json(200, { ok: true, cart });
        }
      }

      if (url.pathname.startsWith('/img/')) return file(url.pathname, 'img');
      if (url.pathname === '/shop.js' || url.pathname === '/style.css') return file(url.pathname);
      if (url.pathname === '/health') return reply(200, 'ok');
      reply(404, 'Not found');
    } catch (e) { console.error(e); if (!res.headersSent) reply(500, 'Server error'); }
  });
}

module.exports = { createServer, parseWebhook, validSignature, processWebhook };

if (require.main === module) {
  createServer().listen(cfg.port, () => {
    console.log(`Covenant WhatsApp bot on :${cfg.port}${cfg.dryRun ? '  (DRY RUN: no WhatsApp token, messages are only logged)' : ''}`);
    console.log(`Webhook: ${cfg.baseUrl}/webhook`);
  });
}
