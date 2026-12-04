# Covenant WhatsApp ordering: slice 1

Customer says Hi on WhatsApp -> bot sends a "Shop the catalog" button -> catalog page (plus/minus) -> Done -> cart summary appears in the chat.

    npm run sim      # scripted demo, no Meta needed
    npm run sim:i    # type as the customer, open the link in your own browser
    npm test
    npm start        # real server; stays in dry-run until WHATSAPP_TOKEN + PHONE_NUMBER_ID are set (see .env.example)

Not in this slice: payment, delivery/pickup, owner dashboard, multiple stores, deployment.
