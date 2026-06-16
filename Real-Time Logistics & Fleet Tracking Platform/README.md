# Smart Logistics & Fleet Monitoring System

A secure, scalable, and interactive platform to monitor delivery vehicles and shipments in real time, optimize routes, and provide actionable analytics for logistics companies.

---

## Technical Stack
- **Frontend**: React (Vite-based), Leaflet.js (Interactive Maps & Routing), Lucide Icons, Custom CSS variables (Default Dark UI & Light UI mode support)
- **Backend**: Node.js, Express, WebSockets (`ws` protocol) for low-latency live telemetry streams
- **Database/Storage**: Unified memory and file-based JSON DB adapter (supports automatic schema initialization and easy toggle to PostgreSQL)
- **Auditing & Trust**: Mock Cryptographic Blockchain Ledger for shipment transparency & proof-of-delivery (POD) tracking

---

## Core Features
1. **Live GPS Tracking & Geofencing**: Real-time vehicle coordinates rendered on a customized high-contrast Map. Includes automated alerts when entering or leaving geofence zones.
2. **IoT Sensor & Telemetry Feed**: Real-time monitoring of cargo temperature, engine coolant levels, battery voltage, oil pressure, and vibration stats.
3. **Driver Behavior Analysis**: Log harsh braking events, idling metrics, and generate safety compliance records.
4. **Mock Blockchain Audit Logs**: Fully visible blocks that record critical shipment state transitions and proof-of-delivery receipts in an immutable chronological chain.
5. **Multi-Role Portal**: Switch instantly between **Admin** (Safety Center controls), **Fleet Manager** (Shipment registries), **Driver** (Delivery status triggers), and **Customer** (Order ETA tracking & cold chain logs).

---

## Installation & Running

### 1. Prerequisites
- [Node.js](https://nodejs.org/) (v16+)
- `npm` or `yarn`

### 2. Running the Backend
```bash
cd backend
npm install
node server.js
```
*Starts Express API & WebSockets server on port 5000.*

### 3. Running the Frontend
```bash
cd frontend
npm install
node node_modules/vite/bin/vite.js
```
*Launches Vite developer server on port 5173.*

---

## API Documentation

### GET `/api/fleet`
Returns current state of the fleet: vehicles, geofences, active shipments, alerts feed, and blockchain ledger.

### POST `/api/shipments`
Registers a new shipment.
- **Body Parameters**:
  - `customer` (string, required)
  - `origin` (string)
  - `destination` (string)
  - `priority` ("High" | "Medium" | "Low")
  - `temperatureRequired` (string)

### POST `/api/vehicles/:id/harsh-braking`
Simulates a safety hazard event (harsh braking) for a driver, immediately reducing speed and triggering warning alerts.

---

## Security & Compliance Notes
- **Cold Chain Compliance**: Triggers automatic alarm flags if chilled cargo exceeds 5°C.
- **Blockchain Traceability**: Protects proof-of-delivery verification from alteration.
- **JWT Shell ready**: Backend is structure-ready for OAuth2/JWT tokens mapping to User Roles.
