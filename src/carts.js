// Remembers each chat code: which phone it belongs to, and the cart saved under it.
// Stored in a small JSON file (data/carts.json). A real database comes in a later slice.
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const CODE_LIFETIME_MS = 24 * 60 * 60 * 1000; // WhatsApp's customer-service window is 24 hours too

class CartStore {
  constructor(file) {
    this.file = file;
    this.data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  }
  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2));
  }

  // Make a new random code for this customer's phone, e.g. "k3J9xQ2mZpA".
  // The code is the ONLY thing in the link. The phone number never goes in the URL.
  createCode(phone) {
    const code = crypto.randomBytes(8).toString('base64url');
    this.data[code] = { phone: String(phone).replace(/\D/g, ''), createdAt: Date.now(), cart: null };
    this.save();
    return code;
  }

  // Look up a code. Returns undefined if it is unknown or older than 24 hours.
  get(code) {
    const rec = this.data[code];
    if (!rec || Date.now() - rec.createdAt > CODE_LIFETIME_MS) return undefined;
    return rec;
  }

  // Save the priced cart under the code.
  saveCart(code, cart) {
    const rec = this.get(code);
    if (!rec) return undefined;
    rec.cart = { ...cart, savedAt: Date.now() };
    this.save();
    return rec;
  }
}

module.exports = { CartStore, CODE_LIFETIME_MS };
