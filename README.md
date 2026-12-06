# BIG CARRY BAG — Website Only

This package contains a **website only**. There is no Android/Expo/mobile-app project folder. The website is a static HTML/CSS/JavaScript frontend served by a Node.js/Express backend, with MongoDB for persistent data.

## Preserved project requirements
- Project name: BIG CARRY BAG
- Developer: SHAIK FARID BASHA, B.Tech
- Email: shaikfaridbasha1901@gmail.com
- Customer registration/login using name, email, phone and password
- Product browsing/search and shopping cart
- Demo order placement and customer order history endpoint
- Owner/admin product management
- Retailers submit price-change requests; live product price changes only after owner/admin approval
- Manual competitor price fields for Amazon, Flipkart and Meesho
- AI chatbot/recommendation demonstration endpoints (connect a real AI provider to activate live AI)
- Role permissions: owner, admin, retailer, customer
- CAPTCHA verification hook for checkout (Cloudflare Turnstile server key required in production)

## Important safety and payment notes
The checkout in this starter creates a **demo order only**. It does not collect payment details. Never ask for or store a customer's UPI PIN, ATM PIN, card PIN, CVV or banking password. For real payments, integrate a reputable payment gateway's hosted checkout so payment credentials are entered only in the gateway's secure flow. Before production, add a visible Turnstile widget using your site key and configure `TURNSTILE_SECRET_KEY` on the server.

Competitor prices are manually entered and should be verified by the site owner. They are not automatically fetched live from Amazon, Flipkart or Meesho. AI endpoints are placeholders until connected to an AI service.

## Run locally
1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env` and fill in `MONGO_URI`, a long random `JWT_SECRET`, and a strong `OWNER_PASSWORD`.
3. Set `CLIENT_ORIGIN=http://localhost:5000` for local use.
4. Run `npm install`.
5. Run `npm start`.
6. Open `http://localhost:5000`.

The initial owner account is created on first startup when `OWNER_PASSWORD` is set. Login with `OWNER_EMAIL` and `OWNER_PASSWORD`. Change the password before deployment and keep `.env` private.

## Deployment outline
- Database: MongoDB Atlas; create a database user and copy the connection string into `MONGO_URI`.
- Backend + website: deploy this Node project to Render as a Web Service. Build command: `npm install`; start command: `npm start`.
- Configure environment variables on Render: `MONGO_URI`, `JWT_SECRET`, `OWNER_EMAIL`, `OWNER_PASSWORD`, `CLIENT_ORIGIN`, and `TURNSTILE_SECRET_KEY`.
- If you host the static website separately, set up an API base URL in `public/app.js` and configure CORS. Simplest for this package is to serve the website and API together from the same Render service.

## Current limitations to complete before a real launch
- Add Cloudflare Turnstile frontend widget/site key and configure matching server secret.
- Add email verification, password reset, account profile editing, audit logs, stronger validation and production monitoring.
- Add a payment gateway hosted checkout for real transactions; current order flow is demo-only.
- Connect a real AI provider for live chatbot and personalized recommendations.
- Upload the developer photo again and save it as `public/developer-photo.png` if you want it displayed. This package does not contain the earlier uploaded photo because it was not available in this session's working files.
- Review, test and secure the site before accepting real customers.
