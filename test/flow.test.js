process.env.DRY_RUN = '1'; process.env.PUBLIC_BASE_URL = 'http://shop.test';
const test = require('node:test'), assert = require('node:assert');
const os = require('os'), fs = require('fs'), path = require('path'), http = require('http');
const W = require('../src/wa'); W.logger.log = () => {};
const { CartStore } = require('../src/carts');
const { onCustomerMessage } = require('../src/flow');
const { createServer, parseWebhook, validSignature } = require('../src/server');
const crypto = require('crypto');

const newCarts = () => new CartStore(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cv-')), 'carts.json'));

test('"Hi" gets a cta_url button whose link holds a chat code tied to the phone', () => {
  const carts = newCarts();
  const [msg] = onCustomerMessage(carts, { from: '+1 (301) 555-0123', name: 'Akosua Mensah' });
  assert.equal(msg.interactive.type, 'cta_url');
  assert.equal(msg.interactive.action.parameters.display_text, 'Shop the catalog');
  const url = msg.interactive.action.parameters.url;
  const code = url.split('/shop/')[1];
  assert.match(url, /^http:\/\/shop\.test\/shop\/[\w-]{8,}$/);
  assert.equal(carts.get(code).phone, '13015550123');
  assert.ok(!url.includes('13015550123'), 'phone number must not be in the URL');
});

test('link button respects WhatsApp limits', () => {
  assert.throws(() => W.linkButton('x', 'a label that is far too long', 'http://x'), /20 characters/);
});

test('Done saves the cart under the code and sends the summary to that phone', async () => {
  const carts = newCarts(); W.outbox.length = 0;
  const code = carts.createCode('13015550123');
  const server = createServer(carts).listen(0); await new Promise(r => server.once('listening', r));
  const base = `http://localhost:${server.address().port}`;
  try {
    assert.equal((await fetch(`${base}/shop/${code}`)).status, 200);
    assert.equal((await fetch(`${base}/shop/badcode`)).status, 404);

    const empty = await fetch(`${base}/api/shop/${code}/done`, { method: 'POST', body: JSON.stringify({ items: {} }) });
    assert.equal(empty.status, 400);

    const r = await fetch(`${base}/api/shop/${code}/done`, { method: 'POST', body: JSON.stringify({ items: { yam: 2, gari: 1 } }) });
    assert.equal(r.status, 200);
    assert.equal(carts.get(code).cart.totalCents, 2 * 1299 + 649);
    const sent = W.outbox.at(-1);
    assert.equal(sent.to, '13015550123');
    assert.match(sent.text.body, /2 × Puna yam.*\$25\.98/);
    assert.match(sent.text.body, /Total: \$32\.47/);

    // Reopening the page restores the saved cart.
    const again = await (await fetch(`${base}/api/shop/${code}`)).json();
    assert.deepEqual(again.saved.lines.map(l => [l.id, l.qty]), [['yam', 2], ['gari', 1]]);
  } finally { server.close(); }
});

test('webhook parsing, signature check and verify handshake', async () => {
  const body = { entry: [{ changes: [{ value: { contacts: [{ wa_id: '1301', profile: { name: 'A B' } }], messages: [{ from: '1301', id: 'w1', type: 'text', text: { body: 'Hi' } }] } }] }] };
  assert.deepEqual(parseWebhook(body), [{ from: '1301', name: 'A B', msgId: 'w1', type: 'text' }]);
  assert.deepEqual(parseWebhook({ entry: [{ changes: [{ value: { statuses: [{}] } }] }] }), []); // delivery receipts are ignored

  const raw = Buffer.from('{}'), sig = 'sha256=' + crypto.createHmac('sha256', 's3cret').update(raw).digest('hex');
  assert.equal(validSignature(raw, sig, 's3cret'), true);
  assert.equal(validSignature(raw, 'sha256=00', 's3cret'), false);

  const server = createServer(newCarts()).listen(0); await new Promise(r => server.once('listening', r));
  try { assert.equal((await fetch(`http://localhost:${server.address().port}/webhook?hub.mode=subscribe&hub.verify_token=x&hub.challenge=1`)).status, 403); }
  finally { server.close(); }
});
