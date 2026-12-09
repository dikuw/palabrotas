# Setup Guide

## Prerequisites

### Required Software
- Node.js (v18 or higher)
- MongoDB (v6 or higher)
- Git

### Required Accounts
- MongoDB Atlas (for production database)

## Local Development Setup

### 1. Clone the Repository
```bash
git clone https://github.com/michael-s-dev/palabrotas.git
cd your-project
```

### 2. Environment Variables
Create one `.env` file in the project root. The server loads it with dotenv. The client does not read its own env file.

```bash
# Database
MONGO_URI=your-mongo-uri

# Server
PORT=5000
ORIGIN=http://localhost:3000
SECRET=your-session-secret
ENV=development
FRONTEND_URL=http://localhost:3000

# Google sign-in
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret

# Email (Postmark)
POSTMARK_SERVER_TOKEN=your-postmark-server-token
POSTMARK_FROM_EMAIL=your-from-email

# OpenAI (lesson chat and avatars)
OPENAI_API_KEY=your-openai-api-key

# Stripe
STRIPE_SECRET_KEY=your-stripe-secret-key
STRIPE_WEBHOOK_SECRET=your-stripe-webhook-secret
STRIPE_PRICE_ID_MONTHLY=your-monthly-price-id
STRIPE_PRICE_ID_YEARLY=your-yearly-price-id
# Optional fallbacks if the monthly/yearly price ids above are unset:
# STRIPE_PRICE_MONTHLY=
# STRIPE_PRICE_YEARLY=
# STRIPE_PRICE_ID=
# PRODUCT_ID=
# STRIPE_PRODUCT_ID=

# Google Cloud text-to-speech (audio generation script only)
GCS_BUCKET_NAME=your-gcs-bucket
# Provide one of these credential forms:
# GCP_CREDENTIALS_JSON=
# GOOGLE_APPLICATION_CREDENTIALS=path-to-key.json
# VERTEX_API_KEY=

# Optional, used by server/scripts/setupSystemUser.js
# SYSTEM_USER_PASSWORD=

# Speaking practice (admin). Values are read from the environment; do not hardcode them.
AZURE_SPEECH_KEY=your-azure-speech-key
AZURE_SPEECH_REGION=eastus
ANTHROPIC_API_KEY=your-anthropic-api-key
# Optional. Defaults to claude-sonnet-5-5.
# ANTHROPIC_MODEL=claude-sonnet-5-5
# Optional. Defaults to es-CO-SalomeNeural.
# AZURE_TTS_VOICE=es-CO-SalomeNeural
# Optional. Defaults: 200 assessments per user per day, 10 new cards, start at lesson 1, America/New_York.
# PRACTICE_DAILY_LIMIT=200
# PRACTICE_NEW_PER_DAY=10
# PRACTICE_START_LESSON=1
# PRACTICE_TIMEZONE=America/New_York
```

`ENV=production` is what turns on the secure session cookie, serves the built client, and selects the production Google callback URL. `PORT` defaults to 5000 when unset.

Route checks (`npm run check:routes`) refuse to use `MONGO_URI`. Point them at a different database with `TEST_MONGO_URI`.

### 3. Install Dependencies

```bash
npm install
cd client && npm install
```
### 4. Database Setup
1. Start MongoDB locally
2. The application will create necessary collections on first run

### 5. Run Development Servers
```bash
cd server && npm run dev
cd client && npm run dev
```
