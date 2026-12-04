// The product list, and the ONE place that decides prices and totals.
// The browser sends only {productId: quantity}. The server looks up prices itself,
// so nobody can change a price by editing the page.
const fs = require('fs'), path = require('path');

const file = path.join(__dirname, '..', 'data', 'products.json');
const { store, products } = JSON.parse(fs.readFileSync(file, 'utf8'));

// 1299 -> "$12.99"
const money = (cents) => '$' + (cents / 100).toFixed(2);

function fail(message) { const e = new Error(message); e.status = 400; throw e; }

// items = { yam: 2, gari: 1 }  ->  { lines: [...], totalCents }
function priceCart(items) {
  const lines = [];
  for (const [id, qty] of Object.entries(items || {})) {
    if (qty === 0) continue;
    const p = products.find(x => x.id === id);
    if (!p) fail(`Unknown product: ${id}`);
    if (!Number.isInteger(qty) || qty < 0) fail(`Bad quantity for ${p.name}`);
    if (qty > p.stock) fail(p.stock === 0 ? `${p.name} is sold out` : `Only ${p.stock} of ${p.name} in stock`);
    lines.push({ id, name: p.name, unit: p.unit, qty, priceCents: p.priceCents, lineCents: p.priceCents * qty });
  }
  const totalCents = lines.reduce((sum, l) => sum + l.lineCents, 0);
  return { lines, totalCents };
}

module.exports = { store, products, money, priceCart };
