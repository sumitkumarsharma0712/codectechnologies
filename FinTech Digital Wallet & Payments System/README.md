# AuraPay | Secure Digital Wallet & Peer-to-Peer Payments Platform

AuraPay is a high-fidelity, secure, and responsive digital wallet and P2P payments application. Built to support multiple local and global currencies (USD, EUR, INR) with real-time exchange rates, automated bill scheduling, simulated AI fraud detection velocity checks, gamified rewards, and offline caching.

---

## Technical Stack Details

### Backend Component
*   **Engine:** Node.js + Express.js
*   **Database:** SQLite + Sequelize ORM (highly portable, requires zero external services setup)
*   **Real-time Layer:** Socket.io (WebSockets) for balance updates, instant payment notifications, and fraud alarms
*   **Authentication:** JSON Web Tokens (JWT) + Cryptographic salts via bcryptjs
*   **Security Daemon:** In-memory scheduled transaction automation and fraud validation rule engine

### Frontend Component
*   **Framework:** React 18 + Vite
*   **Design & Styling:** Custom CSS custom variables and glassmorphism styling
*   **Analytics Visualization:** Chart.js + React-Chartjs-2
*   **State & Sync:** LocalStorage queue caching for offline operations

---

## Security & Regulatory Compliance Notes

AuraPay integrates guidelines from international and local regulators:
1.  **PCI-DSS Compliance:** All mock transactions are stored with encrypted user IDs, leaving zero raw password elements in the clear (leveraging bcryptjs hashing).
2.  **GDPR Compliance:** Users have full dashboard visibility and data removal capability.
3.  **RBI Security Mandates (India):** Implemented multi-factor authentication (2FA setup with OTP code verification) and velocity limitations (flagging transfers when more than 3 requests occur within a single minute).
4.  **AI Fraud Detection Engine:** Built-in ML logic model simulator evaluating:
    *   *Transaction Amount Caps:* Transfers above $5,000 equivalent are automatically marked as suspicious.
    *   *Geographic Speed Anomalies:* Simulates checking geo-location and flags if transfer location diverges from past login regions.
    *   *Blacklisted Domain Checks:* Receivers using burner domains (`scammer.com`, etc.) trigger warnings.

---

## Installation & Running Locally

### 1. Run the Backend Server
Open a command prompt in the `backend/` directory:
```bash
cd backend
npm install
node server.js
```
The server will bind to port `5000` and sync the database in `backend/database.sqlite`.

### 2. Run the Frontend Development Client
Open a command prompt in the `frontend/` directory:
```bash
cd frontend
npm install
npm run dev
```
Open your browser to the URL displayed in the terminal (usually `http://localhost:5173`).

---

## Core API Documentation

### Authentication Endpoints
*   `POST /api/auth/register`: Creates a new user profile with 3 default wallets (USD, EUR, INR) and starts them with a welcome balance.
*   `POST /api/auth/login`: Validates credentials. Returns temporary 2FA token if active, or actual JWT access token.
*   `POST /api/auth/verify-2fa`: Validates simulated OTP code (`123456`) and grants token.
*   `POST /api/auth/setup-2fa`: Enables/Disables 2FA; returns dynamic setup QR code.

### Ledger & Transfer Endpoints
*   `GET /api/wallet/balances`: Returns all active wallet currencies and balances.
*   `GET /api/wallet/transactions`: Returns the last 50 ledger entries for the user.
*   `POST /api/wallet/convert`: Instantly exchanges balances between INR, USD, and EUR.
*   `POST /api/wallet/transfer`: Performs P2P payment. Triggers HTTP `202 Flagged` if AI rules check flags suspicion.
*   `POST /api/wallet/transfer/override`: Explicitly authorizes a flagged transaction.

### Analytics & Scheduler Endpoints
*   `GET /api/analytics/spending`: Aggregate category stats and monthly metrics.
*   `POST /api/scheduler`: Sets up daily, weekly, or monthly automated bill transfers.
*   `DELETE /api/scheduler/:id`: Removes an auto-pay trigger.

### Merchant Integration
*   `POST /api/merchant/keys`: Generates merchant API access keys (`pk_live_...`).
*   `POST /api/merchant/checkout`: Direct REST checkout endpoint for external merchant sites.
    *   Headers: `Authorization: Bearer <APIKey>`
    *   Body: `{ customerEmail, amount, currency, orderId }`

---

## Future Improvements

1.  **TensorFlow.js Anomaly Model:** Integrate a pre-trained client-side or server-side model to evaluate fraud risks.
2.  **Open Banking API Integration:** Link real banks via Plaid or Yodlee.
3.  **Physical Biometrics:** Integrate WebAuthn credentials for true hardware FIDO2 credentials support.
