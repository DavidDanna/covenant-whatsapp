// Catalog page logic. Plain JavaScript, no framework.
// The chat code is the last part of this page's address: /shop/<code>
const code = location.pathname.split('/').pop();
const cart = {};       // { productId: quantity }  <- this is all the browser keeps
let products = [];

const money = (cents) => '$' + (cents / 100).toFixed(2);
const $ = (id) => document.getElementById(id);

async function start() {
  const res = await fetch(`/api/shop/${code}`);
  const data = await res.json();
  if (!res.ok) { $('products').textContent = data.error; return; }

  products = data.products;
  $('store-name').textContent = data.store.name;
  $('store-tagline').textContent = data.store.tagline;
  if (data.saved) for (const l of data.saved.lines) cart[l.id] = l.qty;   // restore an earlier cart
  if (data.backToWhatsApp) { $('back').href = data.backToWhatsApp; $('back').hidden = false; }
  render();
}

function render() {
  const list = $('products');
  list.innerHTML = '';
  for (const p of products) {
    const qty = cart[p.id] || 0;
    const card = document.createElement('div');
    card.className = 'card' + (p.stock === 0 ? ' soldout' : '');
    card.innerHTML = `
      <img src="/img/${p.img}" alt="">
      <div class="info"><b></b><small></small><span class="price"></span></div>
      <div class="qty"></div>`;
    card.querySelector('b').textContent = p.name;
    card.querySelector('small').textContent = p.unit;
    card.querySelector('.price').textContent = money(p.priceCents);

    const qtyBox = card.querySelector('.qty');
    if (p.stock === 0) {
      qtyBox.textContent = 'Sold out';
    } else {
      qtyBox.append(
        button('−', () => change(p, -1), qty === 0),          // minus
        Object.assign(document.createElement('span'), { textContent: qty }),
        button('+', () => change(p, +1), qty >= p.stock)      // plus
      );
    }
    list.append(card);
  }
  const items = Object.values(cart).reduce((a, b) => a + b, 0);
  const cents = products.reduce((sum, p) => sum + (cart[p.id] || 0) * p.priceCents, 0);
  $('count').textContent = items === 1 ? '1 item' : `${items} items`;
  $('total').textContent = money(cents);
  $('done').disabled = items === 0;
}

function button(label, onclick, disabled) {
  const b = document.createElement('button');
  b.textContent = label; b.onclick = onclick; b.disabled = disabled;
  return b;
}

function change(product, delta) {
  cart[product.id] = Math.max(0, Math.min(product.stock, (cart[product.id] || 0) + delta));
  render();
}

// Done: send the cart to OUR server. The server saves it and messages the customer on WhatsApp.
$('done').onclick = async () => {
  $('done').disabled = true;
  const res = await fetch(`/api/shop/${code}/done`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: cart }),
  });
  const data = await res.json();
  if (!res.ok) { alert(data.error); $('done').disabled = false; return; }
  $('bar').hidden = true; $('products').hidden = true; $('finished').hidden = false;
};

start();
