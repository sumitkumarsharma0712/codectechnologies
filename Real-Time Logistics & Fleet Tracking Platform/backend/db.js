import pkg from 'pg';
const { Pool } = pkg;
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_FILE = path.join(__dirname, 'db.json');

// PG connection credentials from environment or local defaults
const pool = new Pool({
  connectionString: process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/postgres",
  connectionTimeoutMillis: 3000 // fail fast if database is not running
});

let usePostgres = false;

// Check connection and build schema
export async function initDB() {
  try {
    const client = await pool.connect();
    console.log("Successfully connected to PostgreSQL database!");
    usePostgres = true;
    client.release();

    // Create Tables
    await pool.query(`
      CREATE TABLE IF NOT EXISTS vehicles (
        id VARCHAR(50) PRIMARY KEY,
        driver VARCHAR(100),
        status VARCHAR(50),
        latitude DOUBLE PRECISION,
        longitude DOUBLE PRECISION,
        speed INT,
        fuel DOUBLE PRECISION,
        temperature DOUBLE PRECISION,
        humidity DOUBLE PRECISION,
        coolant_temp INT,
        engine_load INT,
        battery_voltage DOUBLE PRECISION,
        oil_pressure INT,
        vibration_level DOUBLE PRECISION,
        harsh_braking_events INT,
        idle_minutes DOUBLE PRECISION,
        route_id VARCHAR(50),
        route_points JSON,
        current_route_index INT,
        target_eta VARCHAR(50),
        direction INT
      );

      CREATE TABLE IF NOT EXISTS geofences (
        id VARCHAR(50) PRIMARY KEY,
        name VARCHAR(100),
        latitude DOUBLE PRECISION,
        longitude DOUBLE PRECISION,
        radius INT
      );

      CREATE TABLE IF NOT EXISTS shipments (
        id VARCHAR(50) PRIMARY KEY,
        customer VARCHAR(100),
        origin VARCHAR(100),
        destination VARCHAR(100),
        status VARCHAR(50),
        vehicle_id VARCHAR(50),
        priority VARCHAR(50),
        temperature_required VARCHAR(100),
        proof_of_delivery TEXT
      );

      CREATE TABLE IF NOT EXISTS alerts (
        id VARCHAR(50) PRIMARY KEY,
        timestamp TIMESTAMPTZ,
        type VARCHAR(100),
        message TEXT,
        vehicle_id VARCHAR(50)
      );

      CREATE TABLE IF NOT EXISTS blockchain (
        index INT PRIMARY KEY,
        timestamp TIMESTAMPTZ,
        data TEXT,
        hash VARCHAR(256),
        previous_hash VARCHAR(256)
      );
    `);

    // Seed default data if database is brand new
    const checkVehicles = await pool.query("SELECT COUNT(*) FROM vehicles");
    if (parseInt(checkVehicles.rows[0].count) === 0) {
      console.log("Seeding default fleet data to PostgreSQL database...");
      
      // Default seeds
      const initialJson = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));

      for (let v of initialJson.vehicles) {
        await pool.query(`
          INSERT INTO vehicles (
            id, driver, status, latitude, longitude, speed, fuel, temperature, humidity, 
            coolant_temp, engine_load, battery_voltage, oil_pressure, vibration_level, 
            harsh_braking_events, idle_minutes, route_id, route_points, current_route_index, target_eta, direction
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
        `, [
          v.id, v.driver, v.status, v.latitude, v.longitude, v.speed, v.fuel, v.temperature, v.humidity,
          v.coolantTemp, v.engineLoad, v.batteryVoltage, v.oilPressure, v.vibrationLevel,
          v.harshBrakingEvents, v.idleMinutes, v.routeId, JSON.stringify(v.routePoints), v.currentRouteIndex, v.targetEta, v.direction
        ]);
      }

      for (let g of initialJson.geofences) {
        await pool.query(`
          INSERT INTO geofences (id, name, latitude, longitude, radius)
          VALUES ($1, $2, $3, $4, $5)
        `, [g.id, g.name, g.latitude, g.longitude, g.radius]);
      }

      for (let s of initialJson.shipments) {
        await pool.query(`
          INSERT INTO shipments (id, customer, origin, destination, status, vehicle_id, priority, temperature_required, proof_of_delivery)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        `, [s.id, s.customer, s.origin, s.destination, s.status, s.vehicleId, s.priority, s.temperatureRequired, s.proofOfDelivery || null]);
      }

      for (let b of initialJson.blockchain) {
        await pool.query(`
          INSERT INTO blockchain (index, timestamp, data, hash, previous_hash)
          VALUES ($1, $2, $3, $4, $5)
        `, [b.index, b.timestamp, b.data, b.hash, b.previousHash]);
      }

      for (let a of initialJson.alerts) {
        await pool.query(`
          INSERT INTO alerts (id, timestamp, type, message, vehicle_id)
          VALUES ($1, $2, $3, $4, $5)
        `, [a.id, a.timestamp, a.type, a.message, a.vehicleId]);
      }
    }

  } catch (err) {
    console.warn("⚠️ PostgreSQL connection failed. Operating in fallback JSON-file mode.", err.message);
    usePostgres = false;
  }
}

// Read database fleet state
export async function getFleet() {
  if (!usePostgres) {
    const data = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    return data;
  }

  try {
    const vRes = await pool.query("SELECT * FROM vehicles ORDER BY id");
    const gRes = await pool.query("SELECT * FROM geofences ORDER BY id");
    const sRes = await pool.query("SELECT * FROM shipments ORDER BY id");
    const aRes = await pool.query("SELECT * FROM alerts ORDER BY timestamp DESC LIMIT 50");
    const bRes = await pool.query("SELECT * FROM blockchain ORDER BY index ASC");

    return {
      vehicles: vRes.rows.map(v => ({
        id: v.id,
        driver: v.driver,
        status: v.status,
        latitude: v.latitude,
        longitude: v.longitude,
        speed: v.speed,
        fuel: v.fuel,
        temperature: v.temperature,
        humidity: v.humidity,
        coolantTemp: v.coolant_temp,
        engineLoad: v.engine_load,
        batteryVoltage: v.battery_voltage,
        oilPressure: v.oil_pressure,
        vibrationLevel: v.vibration_level,
        harshBrakingEvents: v.harsh_braking_events,
        idleMinutes: v.idle_minutes,
        routeId: v.route_id,
        routePoints: typeof v.route_points === 'string' ? JSON.parse(v.route_points) : v.route_points,
        currentRouteIndex: v.current_route_index,
        targetEta: v.target_eta,
        direction: v.direction
      })),
      geofences: gRes.rows,
      shipments: sRes.rows.map(s => ({
        id: s.id,
        customer: s.customer,
        origin: s.origin,
        destination: s.destination,
        status: s.status,
        vehicleId: s.vehicle_id,
        priority: s.priority,
        temperatureRequired: s.temperature_required,
        proofOfDelivery: s.proof_of_delivery
      })),
      alerts: aRes.rows.map(a => ({
        id: a.id,
        timestamp: a.timestamp.toISOString(),
        type: a.type,
        message: a.message,
        vehicleId: a.vehicle_id
      })),
      blockchain: bRes.rows.map(b => ({
        index: b.index,
        timestamp: b.timestamp.toISOString(),
        data: b.data,
        hash: b.hash,
        previousHash: b.previous_hash
      }))
    };
  } catch (err) {
    console.error("Database query error, falling back to file reads...", err);
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  }
}

// Update vehicles (simulated movements)
export async function saveVehicles(vehicles) {
  if (!usePostgres) {
    const fileData = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    fileData.vehicles = vehicles;
    fs.writeFileSync(DB_FILE, JSON.stringify(fileData, null, 2));
    return;
  }

  try {
    for (let v of vehicles) {
      await pool.query(`
        UPDATE vehicles SET 
          latitude = $1, longitude = $2, speed = $3, fuel = $4, temperature = $5,
          coolant_temp = $6, engine_load = $7, oil_pressure = $8, vibration_level = $9,
          harsh_braking_events = $10, idle_minutes = $11, current_route_index = $12, direction = $13
        WHERE id = $14
      `, [
        v.latitude, v.longitude, v.speed, v.fuel, v.temperature,
        v.coolantTemp, v.engineLoad, v.oilPressure, v.vibrationLevel,
        v.harshBrakingEvents, v.idleMinutes, v.currentRouteIndex, v.direction, v.id
      ]);
    }
  } catch (err) {
    console.error("Database vehicle write error", err);
  }
}

// Add shipment
export async function addShipment(s) {
  if (!usePostgres) {
    const fileData = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    fileData.shipments.push(s);
    fs.writeFileSync(DB_FILE, JSON.stringify(fileData, null, 2));
    return;
  }

  try {
    await pool.query(`
      INSERT INTO shipments (id, customer, origin, destination, status, vehicle_id, priority, temperature_required)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    `, [s.id, s.customer, s.origin, s.destination, s.status, s.vehicleId, s.priority, s.temperatureRequired]);
  } catch (err) {
    console.error("Database shipment write error", err);
  }
}

// Update Shipment Status
export async function updateShipmentStatus(id, status, proofOfDelivery) {
  if (!usePostgres) {
    const fileData = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    const shipment = fileData.shipments.find(s => s.id === id);
    if (shipment) {
      shipment.status = status;
      if (proofOfDelivery) shipment.proofOfDelivery = proofOfDelivery;
      fs.writeFileSync(DB_FILE, JSON.stringify(fileData, null, 2));
    }
    return;
  }

  try {
    await pool.query(`
      UPDATE shipments SET status = $1, proof_of_delivery = $2 WHERE id = $3
    `, [status, proofOfDelivery || null, id]);
  } catch (err) {
    console.error("Database shipment status update error", err);
  }
}

// Add Alert
export async function addAlert(a) {
  if (!usePostgres) {
    const fileData = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    fileData.alerts.unshift(a);
    fs.writeFileSync(DB_FILE, JSON.stringify(fileData, null, 2));
    return;
  }

  try {
    await pool.query(`
      INSERT INTO alerts (id, timestamp, type, message, vehicle_id)
      VALUES ($1, $2, $3, $4, $5)
    `, [a.id, a.timestamp, a.type, a.message, a.vehicleId]);
  } catch (err) {
    console.error("Database alert write error", err);
  }
}

// Add Block
export async function addBlock(b) {
  if (!usePostgres) {
    const fileData = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    fileData.blockchain.push(b);
    fs.writeFileSync(DB_FILE, JSON.stringify(fileData, null, 2));
    return;
  }

  try {
    await pool.query(`
      INSERT INTO blockchain (index, timestamp, data, hash, previous_hash)
      VALUES ($1, $2, $3, $4, $5)
    `, [b.index, b.timestamp, b.data, b.hash, b.previous_hash]);
  } catch (err) {
    console.error("Database blockchain write error", err);
  }
}
