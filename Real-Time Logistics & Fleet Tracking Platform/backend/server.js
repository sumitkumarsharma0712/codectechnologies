import express from 'express';
import http from 'http';
import { WebSocketServer } from 'ws';
import cors from 'cors';
import { initDB, getFleet, saveVehicles, addShipment, updateShipmentStatus, addAlert, addBlock } from './db.js';

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5000;
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// Connect to database / initialize tables
await initDB();

// Fetch initial fleet data from database
let db = await getFleet();

// Mock Blockchain Block Generator
async function createBlock(data) {
  const prevBlock = db.blockchain[db.blockchain.length - 1] || { hash: "0" };
  const index = db.blockchain.length;
  const timestamp = new Date().toISOString();
  const hash = Math.random().toString(36).substring(2) + Math.random().toString(36).substring(2);
  const newBlock = {
    index,
    timestamp,
    data,
    hash: "0000" + hash.substring(0, 60),
    previousHash: prevBlock.hash
  };
  db.blockchain.push(newBlock);
  await addBlock(newBlock);
  return newBlock;
}

// Distance helper
function getDistance(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // meters
  const phi1 = lat1 * Math.PI/180;
  const phi2 = lat2 * Math.PI/180;
  const deltaPhi = (lat2-lat1) * Math.PI/180;
  const deltaLambda = (lon2-lon1) * Math.PI/180;

  const a = Math.sin(deltaPhi/2) * Math.sin(deltaPhi/2) +
            Math.cos(phi1) * Math.cos(phi2) *
            Math.sin(deltaLambda/2) * Math.sin(deltaLambda/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

  return R * c; // in meters
}

// Geofence detector
async function checkGeofences(vehicle, prevLat, prevLon) {
  for (let gf of db.geofences) {
    const prevDist = getDistance(prevLat, prevLon, gf.latitude, gf.longitude);
    const currDist = getDistance(vehicle.latitude, vehicle.longitude, gf.latitude, gf.longitude);
    
    if (prevDist > gf.radius && currDist <= gf.radius) {
      const msg = `Vehicle ${vehicle.id} entered geofence: ${gf.name}`;
      const alert = {
        id: "A-" + Math.random().toString(36).substring(2, 7),
        timestamp: new Date().toISOString(),
        type: "Geofence Entry",
        message: msg,
        vehicleId: vehicle.id
      };
      db.alerts.unshift(alert);
      await addAlert(alert);
      await createBlock(`ALERT: Geofence Entry - Vehicle ${vehicle.id} at ${gf.name}`);
      broadcast({ type: 'ALERT', payload: alert });
    } else if (prevDist <= gf.radius && currDist > gf.radius) {
      const msg = `Vehicle ${vehicle.id} exited geofence: ${gf.name}`;
      const alert = {
        id: "A-" + Math.random().toString(36).substring(2, 7),
        timestamp: new Date().toISOString(),
        type: "Geofence Exit",
        message: msg,
        vehicleId: vehicle.id
      };
      db.alerts.unshift(alert);
      await addAlert(alert);
      await createBlock(`ALERT: Geofence Exit - Vehicle ${vehicle.id} from ${gf.name}`);
      broadcast({ type: 'ALERT', payload: alert });
    }
  }
}

// WebSocket broadcast helper
function broadcast(message) {
  const data = JSON.stringify(message);
  wss.clients.forEach(client => {
    if (client.readyState === 1) {
      client.send(data);
    }
  });
}

// Live simulation loop (every 3 seconds)
setInterval(async () => {
  // Sync in-memory DB objects from PostgreSQL store periodically to match API insertions
  const currentDB = await getFleet();
  db.shipments = currentDB.shipments;
  db.blockchain = currentDB.blockchain;
  db.alerts = currentDB.alerts;

  db.vehicles = db.vehicles.map(v => {
    if (v.status !== 'Active') {
      v.idleMinutes = Number((v.idleMinutes + 0.05).toFixed(2));
      return v;
    }
    
    const prevLat = v.latitude;
    const prevLon = v.longitude;
    
    const currentPoint = v.routePoints[v.currentRouteIndex];
    let nextIndex = v.currentRouteIndex + v.direction;
    
    if (nextIndex >= v.routePoints.length) {
      v.direction = -1;
      nextIndex = v.routePoints.length - 2;
    } else if (nextIndex < 0) {
      v.direction = 1;
      nextIndex = 1;
    }
    
    v.currentRouteIndex = nextIndex;
    const nextPoint = v.routePoints[nextIndex];
    
    const noiseLat = (Math.random() - 0.5) * 0.0005;
    const noiseLon = (Math.random() - 0.5) * 0.0005;
    
    v.latitude = nextPoint[0] + noiseLat;
    v.longitude = nextPoint[1] + noiseLon;
    v.speed = Math.floor(45 + Math.random() * 20);
    v.fuel = Math.max(0, Number((v.fuel - 0.05).toFixed(2)));
    
    if (v.id === "V-101") {
      v.temperature = Number((4.0 + (Math.random() - 0.5) * 0.8).toFixed(1));
      if (v.temperature > 6.0) {
        const alert = {
          id: "A-" + Math.random().toString(36).substring(2, 7),
          timestamp: new Date().toISOString(),
          type: "Critical Temperature Warning",
          message: `Vehicle ${v.id} cold chain warning: Temperature reached ${v.temperature}°C (Limit: 5.0°C)`,
          vehicleId: v.id
        };
        db.alerts.unshift(alert);
        addAlert(alert).catch(console.error);
        broadcast({ type: 'ALERT', payload: alert });
      }
    } else if (v.id === "V-102") {
      v.temperature = Number((-18.0 + (Math.random() - 0.5) * 1.5).toFixed(1));
    }
    
    v.coolantTemp = Math.floor(88 + Math.random() * 8);
    v.engineLoad = Math.floor(30 + Math.random() * 40);
    v.oilPressure = Math.floor(45 + Math.random() * 15);
    v.vibrationLevel = Number((1.5 + Math.random() * 1.2).toFixed(1));
    
    if (v.coolantTemp > 102 || v.vibrationLevel > 3.0) {
      const alert = {
        id: "A-" + Math.random().toString(36).substring(2, 7),
        timestamp: new Date().toISOString(),
        type: "Predictive Maintenance Alert",
        message: `AI Alert: Vehicle ${v.id} showing irregular engine metrics. Recommendation: Scheduled inspection within 48h.`,
        vehicleId: v.id
      };
      db.alerts.unshift(alert);
      addAlert(alert).catch(console.error);
      broadcast({ type: 'ALERT', payload: alert });
    }

    checkGeofences(v, prevLat, prevLon).catch(console.error);
    return v;
  });

  await saveVehicles(db.vehicles);
  broadcast({ type: 'VEHICLE_UPDATES', payload: db.vehicles });
}, 3000);

// API Endpoints
app.get('/api/fleet', async (req, res) => {
  const currentDB = await getFleet();
  res.json(currentDB);
});

app.post('/api/shipments', async (req, res) => {
  const { customer, origin, destination, priority, temperatureRequired, vehicleId } = req.body;
  const newShipment = {
    id: "SH-" + Math.floor(1000 + Math.random() * 9000),
    customer,
    origin,
    destination,
    status: "Pending",
    vehicleId: vehicleId || null,
    priority: priority || "Medium",
    temperatureRequired: temperatureRequired || "Ambient"
  };
  await addShipment(newShipment);
  await createBlock(`NEW SHIPMENT: Created shipment ${newShipment.id} for ${customer}`);
  broadcast({ type: 'NEW_SHIPMENT', payload: newShipment });
  res.status(201).json(newShipment);
});

app.post('/api/shipments/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status, proofOfDelivery } = req.body;
  
  await updateShipmentStatus(id, status, proofOfDelivery);
  await createBlock(`STATUS UPDATE: Shipment ${id} updated to ${status}`);
  
  const updatedShipment = { id, status, proofOfDelivery };
  broadcast({ type: 'SHIPMENT_UPDATED', payload: updatedShipment });
  res.json({ success: true });
});

// Trigger harsh braking simulator
app.post('/api/vehicles/:id/harsh-braking', async (req, res) => {
  const { id } = req.params;
  const vehicle = db.vehicles.find(v => v.id === id);
  if (vehicle) {
    vehicle.harshBrakingEvents += 1;
    vehicle.speed = Math.max(0, vehicle.speed - 30);
    const alert = {
      id: "A-" + Math.random().toString(36).substring(2, 7),
      timestamp: new Date().toISOString(),
      type: "Harsh Braking Event",
      message: `Safety Warning: Driver of vehicle ${id} triggered a harsh braking event. Speed dropped rapidly.`,
      vehicleId: id
    };
    db.alerts.unshift(alert);
    await addAlert(alert);
    await saveVehicles(db.vehicles);
    await createBlock(`SAFETY ALERT: Vehicle ${id} harsh braking registered`);
    broadcast({ type: 'ALERT', payload: alert });
    broadcast({ type: 'VEHICLE_UPDATES', payload: db.vehicles });
    res.json({ success: true, vehicle });
  } else {
    res.status(404).json({ error: "Vehicle not found" });
  }
});

// AI route optimization API
app.post('/api/route-optimization', (req, res) => {
  const { start, end } = req.body;
  const route = {
    distance: "14.2 km",
    duration: "24 mins",
    optimizationsApplied: ["Traffic Avoidance", "Eco-routing Enabled"],
    path: [
      start,
      [start[0] + 0.005, start[1] + 0.002],
      [start[0] + 0.012, start[1] + 0.008],
      [start[0] + 0.015, start[1] + 0.015],
      end
    ]
  };
  res.json(route);
});

// Start the server
server.listen(PORT, () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
});
