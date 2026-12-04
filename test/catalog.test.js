const test = require('node:test'), assert = require('node:assert');
const { priceCart, money } = require('../src/catalog');

test('money formats cents as dollars', () => assert.equal(money(1299), '$12.99'));

test('priceCart adds up lines using server-side prices', () => {
  const { lines, totalCents } = priceCart({ yam: 2, plantain: 3, gari: 0 });
  assert.equal(lines.length, 2);                 // gari with qty 0 is skipped
  assert.equal(totalCents, 2 * 1299 + 3 * 89);
});

test('priceCart rejects sold-out, over-stock, unknown and bad quantities', () => {
  assert.throws(() => priceCart({ egusi: 1 }), /sold out/);
  assert.throws(() => priceCart({ fish: 4 }), /Only 3/);
  assert.throws(() => priceCart({ nope: 1 }), /Unknown product/);
  assert.throws(() => priceCart({ yam: 1.5 }), /Bad quantity/);
  assert.throws(() => priceCart({ yam: -1 }), /Bad quantity/);
});
