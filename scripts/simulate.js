// Plays the customer so you can see the whole flow without Meta.
//   node scripts/simulate.js      scripted demo (also plays the browser)
//   node scripts/simulate.js -i   interactive: type messages as the customer; open the printed link
//                                 in your own browser, add items, tap Done, and watch the chat here.
// These env vars are set BEFORE the app loads, so it runs in dry-run with throw-away data.
const os = require('os'), fs = require('fs'), path = require('path');
const PORT = 3100;
process.env.DRY_RUN = '1';
process.env.PORT = String(PORT);
process.env.PUBLIC_BASE_URL = `http://localhost:${PORT}`;
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'covenant-sim-'));

const W = require('../src/wa');
const { createServer } = require('../src/server');
const BASE = process.env.PUBLIC_BASE_URL;
const PHONE = '13015550123';

// What Meta would POST to /webhook when a customer writes. Shape follows Meta's docs.
const fakeMetaMessage = (text, id) => ({ entry: [{ changes: [{ value: {
  contacts: [{ wa_id: PHONE, profile: { name: 'Akosua Mensah' } }],
  messages: [{ from: PHONE, id, type: 'text', text: { body: text } }] } }] }] });

let n = 0;
async function customerSays(text) {
  console.log(`\n👤 Customer: ${text}`);
  const before = W.outbox.length;
  await fetch(`${BASE}/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fakeMetaMessage(text, 'wamid.sim' + (++n))) });
  while (W.outbox.length === before) await new Promise(r => setTimeout(r, 20)); // webhook replies after answering Meta
}
const lastLink = () => W.outbox.map(m => m.interactive?.action?.parameters?.url).filter(Boolean).pop();

async function scripted() {
  await customerSays('Hi');
  const link = lastLink();
  console.log(`\n🔗 Chat code in the link: ${link.split('/').pop()}`);

  console.log('\n🌐 Customer taps the button; the catalog page opens: GET', link);
  console.log('   status:', (await fetch(link)).status);
  const code = link.split('/').pop();
  const data = await (await fetch(`${BASE}/api/shop/${code}`)).json();
  console.log(`   page shows ${data.products.length} products from ${data.store.name}`);

  console.log('\n🌐 Customer tries a sold-out item (egusi):');
  let r = await fetch(`${BASE}/api/shop/${code}/done`, { method: 'POST', body: JSON.stringify({ items: { egusi: 1 } }) });
  console.log('   ', r.status, (await r.json()).error);

  console.log('\n🌐 Customer adds 2 yam, 3 plantain, 1 gari, and taps Done:');
  r = await fetch(`${BASE}/api/shop/${code}/done`, { method: 'POST', body: JSON.stringify({ items: { yam: 2, plantain: 3, gari: 1 } }) });
  console.log('   ', r.status, 'saved for code', code);
  console.log('\n📱 Back in the WhatsApp chat, the cart message is already there (see [dry-run] above).');
}

async function interactive() {
  const rl = require('readline').createInterface({ input: process.stdin });
  console.log('Type what the customer says (e.g. Hi). Open the link it shows in your browser, add items, tap Done.');
  rl.on('line', (l) => l.trim() && customerSays(l.trim()));
}

createServer().listen(PORT, async () => {
  W.logger.log = (line) => console.log('\n🤖 ' + line.replace(/^\[dry-run\] would send to/, 'Bot would send to'));
  if (process.argv.includes('-i')) return interactive();
  await scripted();
  process.exit(0);
});
