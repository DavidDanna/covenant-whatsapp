// Reads settings from environment variables (or a .env file) in one place.
const fs = require('fs'), path = require('path');

const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*([^#]*?)\s*(#.*)?$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}

const e = process.env;
const port = Number(e.PORT || 3000);

module.exports = {
  port,
  token: e.WHATSAPP_TOKEN || '',
  phoneNumberId: e.PHONE_NUMBER_ID || '',
  verifyToken: e.VERIFY_TOKEN || '',
  appSecret: e.APP_SECRET || '',
  graph: e.GRAPH_VERSION || 'v27.0',
  // Where the catalog page lives. The link in the WhatsApp button is built from this.
  baseUrl: (e.PUBLIC_BASE_URL || `http://localhost:${port}`).replace(/\/$/, ''),
  businessWaNumber: (e.BUSINESS_WA_NUMBER || '').replace(/\D/g, ''),
  dataDir: e.DATA_DIR || path.join(__dirname, '..', 'data'),
  // Dry-run = nothing is sent to Meta; messages are logged instead.
  dryRun: !!e.DRY_RUN || !e.WHATSAPP_TOKEN || !e.PHONE_NUMBER_ID,
};
