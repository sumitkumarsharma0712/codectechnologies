import React, { useState, useEffect, useRef } from 'react';
import { 
  Truck, ShieldAlert, Navigation, BarChart3, AlertTriangle, 
  User, Database, Wifi, WifiOff, Bell, Search, Plus, 
  RefreshCw, CheckCircle2, CloudLightning, Activity, Thermometer, Droplets, BatteryCharging, Cpu, Compass
} from 'lucide-react';
import L from 'leaflet';

// Styles for components defined inside standard JSX to keep layout 100% responsive and gorgeous
const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    minHeight: '100vh',
    position: 'relative'
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '16px 24px',
    backgroundColor: 'var(--bg-surface)',
    borderBottom: '1px solid var(--border-color)',
    position: 'sticky',
    top: 0,
    zIndex: 1000
  },
  logo: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    fontSize: '20px',
    fontWeight: 'bold',
    color: 'var(--text-main)',
    fontFamily: 'var(--font-display)'
  },
  logoIcon: {
    color: 'var(--primary)',
    animation: 'pulse 2s infinite'
  },
  navControls: {
    display: 'flex',
    alignItems: 'center',
    gap: '16px'
  },
  badge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '6px 12px',
    borderRadius: '20px',
    fontSize: '12px',
    fontWeight: 500
  },
  main: {
    display: 'flex',
    flex: 1,
    height: 'calc(100vh - 73px)',
    overflow: 'hidden'
  },
  sidebar: {
    width: '320px',
    backgroundColor: 'var(--bg-surface)',
    borderRight: '1px solid var(--border-color)',
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    overflowY: 'auto'
  },
  mapContainer: {
    flex: 1,
    position: 'relative',
    height: '100%'
  },
  card: {
    backgroundColor: 'var(--bg-surface)',
    borderRadius: '12px',
    border: '1px solid var(--border-color)',
    padding: '16px',
    marginBottom: '16px'
  },
  button: {
    padding: '8px 16px',
    borderRadius: '8px',
    border: 'none',
    backgroundColor: 'var(--primary)',
    color: '#ffffff',
    cursor: 'pointer',
    fontWeight: 500,
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    transition: 'all 0.2s ease'
  },
  buttonSecondary: {
    padding: '8px 16px',
    borderRadius: '8px',
    border: '1px solid var(--border-color)',
    backgroundColor: 'transparent',
    color: 'var(--text-main)',
    cursor: 'pointer',
    fontWeight: 500,
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    transition: 'all 0.2s ease'
  },
  input: {
    padding: '10px 14px',
    borderRadius: '8px',
    border: '1px solid var(--border-color)',
    backgroundColor: 'var(--bg-base)',
    color: 'var(--text-main)',
    width: '100%',
    outline: 'none'
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
    gap: '16px',
    marginBottom: '20px'
  }
};

export default function App() {
  const [role, setRole] = useState('admin'); // admin, manager, driver, customer
  const [theme, setTheme] = useState('dark');
  const [isConnected, setIsConnected] = useState(false);
  const [vehicles, setVehicles] = useState([]);
  const [geofences, setGeofences] = useState([]);
  const [shipments, setShipments] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [blockchain, setBlockchain] = useState([]);
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [selectedShipment, setSelectedShipment] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  
  // Custom states for creators/actions
  const [showAddShipment, setShowAddShipment] = useState(false);
  const [newShipmentData, setNewShipmentData] = useState({
    customer: '', origin: 'Warehouse Alpha (HQ)', destination: 'Retail Hub Beta', priority: 'Medium', temperatureRequired: 'Ambient', vehicleId: ''
  });
  
  // Customer lookup state
  const [customerSearchId, setCustomerSearchId] = useState('');
  const [customerShipmentResult, setCustomerShipmentResult] = useState(null);

  // Map state
  const mapRef = useRef(null);
  const mapInstance = useRef(null);
  const markersRef = useRef({});
  const geofencesRef = useRef([]);
  const routeLineRef = useRef(null);

  // Fallback simulator for offline/no-backend run
  const localSimInterval = useRef(null);

  // Initialize theme
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Connect to WS backend or run local simulation if offline
  useEffect(() => {
    let ws;
    const connect = () => {
      ws = new WebSocket('ws://localhost:5000');
      
      ws.onopen = () => {
        setIsConnected(true);
        // Fetch initial state
        fetch('http://localhost:5000/api/fleet')
          .then(res => res.json())
          .then(data => {
            setVehicles(data.vehicles);
            setGeofences(data.geofences);
            setShipments(data.shipments);
            setAlerts(data.alerts);
            setBlockchain(data.blockchain);
          });
        
        // Stop local simulator if it was running
        if (localSimInterval.current) {
          clearInterval(localSimInterval.current);
          localSimInterval.current = null;
        }
      };

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.type === 'VEHICLE_UPDATES') {
          setVehicles(msg.payload);
        } else if (msg.type === 'ALERT') {
          setAlerts(prev => [msg.payload, ...prev]);
        } else if (msg.type === 'NEW_SHIPMENT') {
          setShipments(prev => [...prev, msg.payload]);
        } else if (msg.type === 'SHIPMENT_UPDATED') {
          setShipments(prev => prev.map(s => s.id === msg.payload.id ? msg.payload : s));
        }
      };

      ws.onclose = () => {
        setIsConnected(false);
        startLocalSimulation();
      };

      ws.onerror = () => {
        setIsConnected(false);
        startLocalSimulation();
      };
    };

    const startLocalSimulation = () => {
      if (localSimInterval.current) return;
      console.log("Running in Mock Offline Mode. Simulating in frontend.");
      
      // Load seed data locally
      const mockGeofences = [
        { id: "G-01", name: "Warehouse Alpha (HQ)", latitude: 37.7749, longitude: -122.4194, radius: 300 },
        { id: "G-02", name: "Retail Hub Beta", latitude: 37.8080, longitude: -122.4177, radius: 250 },
        { id: "G-03", name: "Cold Storage Depot", latitude: 37.7499, longitude: -122.4178, radius: 400 }
      ];
      const mockVehicles = [
        {
          id: "V-101", driver: "Marcus Vance", status: "Active", latitude: 37.7749, longitude: -122.4194, speed: 52, fuel: 81, temperature: 4.5, humidity: 44, coolantTemp: 91, engineLoad: 40, batteryVoltage: 14.1, oilPressure: 50, vibrationLevel: 1.5, harshBrakingEvents: 0, idleMinutes: 10, routeId: "R-01",
          routePoints: [[37.7749, -122.4194], [37.7833, -122.4167], [37.7891, -122.4014], [37.8012, -122.3998], [37.8080, -122.4177]], currentRouteIndex: 0, targetEta: "10:45 AM", direction: 1
        },
        {
          id: "V-102", driver: "Sarah Connor", status: "Active", latitude: 37.7891, longitude: -122.4014, speed: 60, fuel: 53, temperature: -18.2, humidity: 62, coolantTemp: 94, engineLoad: 55, batteryVoltage: 13.9, oilPressure: 47, vibrationLevel: 2.0, harshBrakingEvents: 1, idleMinutes: 4, routeId: "R-02",
          routePoints: [[37.7891, -122.4014], [37.7699, -122.4468], [37.7599, -122.4368], [37.7499, -122.4178]], currentRouteIndex: 0, targetEta: "11:15 AM", direction: 1
        },
        {
          id: "V-103", driver: "Alan Grant", status: "Idle", latitude: 37.7599, longitude: -122.4368, speed: 0, fuel: 89, temperature: 20.5, humidity: 32, coolantTemp: 76, engineLoad: 0, batteryVoltage: 12.5, oilPressure: 0, vibrationLevel: 0.1, harshBrakingEvents: 0, idleMinutes: 44, routeId: "R-03",
          routePoints: [[37.7599, -122.4368], [37.7499, -122.4178], [37.7399, -122.4078]], currentRouteIndex: 0, targetEta: "12:00 PM", direction: 1
        }
      ];
      const mockShipments = [
        { id: "SH-1001", customer: "BioPharma Corp", origin: "Warehouse Alpha (HQ)", destination: "Cold Storage Depot", status: "In Transit", vehicleId: "V-101", priority: "High", temperatureRequired: "2°C to 8°C" },
        { id: "SH-1002", customer: "FreshFoods Inc", origin: "Retail Hub Beta", destination: "Warehouse Alpha (HQ)", status: "In Transit", vehicleId: "V-102", priority: "Medium", temperatureRequired: "Below -15°C" },
        { id: "SH-1003", customer: "TechLogix", origin: "Cold Storage Depot", destination: "Warehouse Alpha (HQ)", status: "Pending", vehicleId: "V-103", priority: "Low", temperatureRequired: "Ambient" }
      ];
      const mockBlockchain = [
        { index: 0, timestamp: new Date().toISOString(), data: "Genesis Block - Local Storage Ledger", hash: "0000a1b2c3d4e5f6g7h8", previousHash: "0" }
      ];

      setVehicles(mockVehicles);
      setGeofences(mockGeofences);
      setShipments(mockShipments);
      setBlockchain(mockBlockchain);
      setAlerts([{ id: "A-01", timestamp: new Date().toISOString(), type: "System", message: "Running in Smart Offline Simulation mode.", vehicleId: null }]);

      let currentVehicles = [...mockVehicles];
      localSimInterval.current = setInterval(() => {
        currentVehicles = currentVehicles.map(v => {
          if (v.status !== 'Active') return v;
          const nextIndex = (v.currentRouteIndex + v.direction);
          if (nextIndex >= v.routePoints.length || nextIndex < 0) {
            v.direction *= -1;
            return v;
          }
          v.currentRouteIndex = nextIndex;
          const nextPt = v.routePoints[nextIndex];
          v.latitude = nextPt[0] + (Math.random() - 0.5) * 0.0004;
          v.longitude = nextPt[1] + (Math.random() - 0.5) * 0.0004;
          v.speed = Math.floor(45 + Math.random() * 20);
          v.fuel = Math.max(0, Number((v.fuel - 0.04).toFixed(2)));
          if (v.id === 'V-101') v.temperature = Number((4.0 + (Math.random() - 0.5) * 0.6).toFixed(1));
          return v;
        });
        setVehicles([...currentVehicles]);
      }, 3000);
    };

    connect();

    return () => {
      if (ws) ws.close();
      if (localSimInterval.current) clearInterval(localSimInterval.current);
    };
  }, []);

  // Initialize Map
  useEffect(() => {
    if (!mapRef.current) return;

    // Center of San Francisco
    mapInstance.current = L.map(mapRef.current).setView([37.7749, -122.4194], 13);

    // Set high tech dark tile layer or light tile layer based on theme
    const tileUrl = theme === 'dark' 
      ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
      : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';

    L.tileLayer(tileUrl, {
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(mapInstance.current);

    return () => {
      if (mapInstance.current) {
        mapInstance.current.remove();
        mapInstance.current = null;
      }
    };
  }, [theme]);

  // Update Geofences on Map
  useEffect(() => {
    if (!mapInstance.current || geofences.length === 0) return;

    // Clear old geofences
    geofencesRef.current.forEach(layer => layer.remove());
    geofencesRef.current = [];

    geofences.forEach(gf => {
      const circle = L.circle([gf.latitude, gf.longitude], {
        color: '#3b82f6',
        fillColor: '#3b82f6',
        fillOpacity: 0.1,
        radius: gf.radius
      })
      .addTo(mapInstance.current)
      .bindPopup(`<b>Geofence:</b> ${gf.name}<br>Radius: ${gf.radius}m`);

      geofencesRef.current.push(circle);
    });
  }, [geofences]);

  // Update Vehicle Markers on Map
  useEffect(() => {
    if (!mapInstance.current || vehicles.length === 0) return;

    vehicles.forEach(v => {
      if (markersRef.current[v.id]) {
        // Update position smoothly
        markersRef.current[v.id].setLatLng([v.latitude, v.longitude]);
        markersRef.current[v.id].setPopupContent(`
          <div style="font-family: var(--font-sans); color: #0f172a;">
            <b>Vehicle:</b> ${v.id}<br>
            <b>Driver:</b> ${v.driver}<br>
            <b>Status:</b> ${v.status}<br>
            <b>Speed:</b> ${v.speed} km/h<br>
            <b>Fuel:</b> ${v.fuel}%<br>
            <b>Cargo Temp:</b> ${v.temperature}°C
          </div>
        `);
      } else {
        // Create new pulsing marker
        const vehicleIcon = L.divIcon({
          className: 'custom-vehicle-icon',
          html: `<div class="vehicle-pulse" style="background: ${v.status === 'Active' ? 'var(--primary)' : 'var(--warning)'}"></div>`,
          iconSize: [14, 14],
          iconAnchor: [7, 7]
        });

        const marker = L.marker([v.latitude, v.longitude], { icon: vehicleIcon })
          .addTo(mapInstance.current)
          .bindPopup(`
            <div style="font-family: var(--font-sans); color: #0f172a;">
              <b>Vehicle:</b> ${v.id}<br>
              <b>Driver:</b> ${v.driver}<br>
              <b>Status:</b> ${v.status}<br>
              <b>Speed:</b> ${v.speed} km/h<br>
              <b>Fuel:</b> ${v.fuel}%<br>
              <b>Cargo Temp:</b> ${v.temperature}°C
            </div>
          `);

        marker.on('click', () => {
          setSelectedVehicle(v);
        });

        markersRef.current[v.id] = marker;
      }
    });
  }, [vehicles]);

  // Draw selected vehicle route path
  useEffect(() => {
    if (!mapInstance.current) return;

    if (routeLineRef.current) {
      routeLineRef.current.remove();
      routeLineRef.current = null;
    }

    if (selectedVehicle && selectedVehicle.routePoints) {
      const points = selectedVehicle.routePoints;
      const polyline = L.polyline(points, {
        color: 'var(--primary)',
        weight: 4,
        opacity: 0.8,
        dashArray: '8, 8'
      }).addTo(mapInstance.current);

      mapInstance.current.fitBounds(polyline.getBounds(), { padding: [50, 50] });
      routeLineRef.current = polyline;
    }
  }, [selectedVehicle]);

  // Handle simulations triggering
  const triggerHarshBraking = (vehicleId) => {
    if (isConnected) {
      fetch(`http://localhost:5000/api/vehicles/${vehicleId}/harsh-braking`, { method: 'POST' })
        .then(res => res.json())
        .then(data => {
          setVehicles(prev => prev.map(v => v.id === vehicleId ? data.vehicle : v));
        });
    } else {
      // Local fallback braking trigger
      setVehicles(prev => prev.map(v => {
        if (v.id === vehicleId) {
          const updated = {
            ...v,
            harshBrakingEvents: v.harshBrakingEvents + 1,
            speed: Math.max(0, v.speed - 30)
          };
          const alert = {
            id: "A-" + Math.random().toString(36).substring(2, 7),
            timestamp: new Date().toISOString(),
            type: "Harsh Braking Event",
            message: `Safety Warning (Offline): Driver of vehicle ${vehicleId} triggered a harsh braking event.`,
            vehicleId: vehicleId
          };
          setAlerts(prevA => [alert, ...prevA]);
          
          // Generate local blockchain mock block
          setBlockchain(prevB => [
            ...prevB,
            {
              index: prevB.length,
              timestamp: new Date().toISOString(),
              data: `SAFETY ALERT: Vehicle ${vehicleId} harsh braking registered`,
              hash: "0000" + Math.random().toString(36).substring(2, 10),
              previousHash: prevB[prevB.length - 1].hash
            }
          ]);
          return updated;
        }
        return v;
      }));
    }
  };

  const handleAddShipment = (e) => {
    e.preventDefault();
    if (isConnected) {
      fetch('http://localhost:5000/api/shipments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newShipmentData)
      })
      .then(res => res.json())
      .then(data => {
        setShipments(prev => [...prev, data]);
        setShowAddShipment(false);
      });
    } else {
      const mockNew = {
        id: "SH-" + Math.floor(1000 + Math.random() * 9000),
        ...newShipmentData,
        status: "Pending"
      };
      setShipments(prev => [...prev, mockNew]);
      setShowAddShipment(false);
      setBlockchain(prevB => [
        ...prevB,
        {
          index: prevB.length,
          timestamp: new Date().toISOString(),
          data: `NEW SHIPMENT (Offline): ${mockNew.id} for ${mockNew.customer}`,
          hash: "0000" + Math.random().toString(36).substring(2, 10),
          previousHash: prevB[prevB.length - 1].hash
        }
      ]);
    }
  };

  const handleCustomerLookup = (e) => {
    e.preventDefault();
    const result = shipments.find(s => s.id.toLowerCase() === customerSearchId.toLowerCase());
    setCustomerShipmentResult(result || null);
  };

  return (
    <div style={styles.container}>
      {/* Premium Header */}
      <header style={styles.header}>
        <div style={styles.logo}>
          <Truck style={styles.logoIcon} size={28} />
          <span>Smart Logistics & Fleet Monitoring</span>
        </div>

        <div style={styles.navControls}>
          {/* Connection status badge */}
          <div style={{
            ...styles.badge,
            backgroundColor: isConnected ? 'var(--success-glow)' : 'var(--warning-glow)',
            color: isConnected ? 'var(--success)' : 'var(--warning)'
          }}>
            {isConnected ? <Wifi size={16} /> : <WifiOff size={16} />}
            <span>{isConnected ? "Cloud Connected" : "Local Sim Mode"}</span>
          </div>

          {/* Theme Selector */}
          <button 
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            style={styles.buttonSecondary}
          >
            {theme === 'dark' ? "Light UI" : "Dark UI"}
          </button>

          {/* Role selector */}
          <div style={{ display: 'flex', gap: '8px', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '4px', backgroundColor: 'var(--bg-base)' }}>
            {['admin', 'manager', 'driver', 'customer'].map(r => (
              <button 
                key={r}
                onClick={() => setRole(r)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: role === r ? 'var(--primary)' : 'transparent',
                  color: role === r ? '#fff' : 'var(--text-muted)',
                  cursor: 'pointer',
                  fontWeight: 500,
                  fontSize: '13px',
                  textTransform: 'capitalize'
                }}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Main Body Grid */}
      <main style={styles.main}>
        {/* Left Side Controller Panels */}
        <section style={styles.sidebar}>
          <div style={{ padding: '20px' }}>
            
            {/* SEARCH */}
            <div style={{ position: 'relative', marginBottom: '20px' }}>
              <Search style={{ position: 'absolute', left: '12px', top: '12px', color: 'var(--text-muted)' }} size={18} />
              <input 
                type="text" 
                placeholder="Search fleet, drivers..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ ...styles.input, paddingLeft: '40px' }}
              />
            </div>

            {/* ROLE-SPECIFIC VIEWS */}
            {role === 'admin' && (
              <>
                <h3 style={{ marginBottom: '12px', color: 'var(--text-main)' }}>Safety Center</h3>
                {vehicles.map(v => (
                  <div key={v.id} style={{ ...styles.card, padding: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: 'bold' }}>{v.id} ({v.driver})</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Speed: {v.speed} km/h | Braking: {v.harshBrakingEvents}</div>
                    </div>
                    <button 
                      onClick={() => triggerHarshBraking(v.id)}
                      style={{ ...styles.button, padding: '6px 10px', backgroundColor: 'var(--danger)', fontSize: '12px' }}
                    >
                      Brake Event
                    </button>
                  </div>
                ))}
              </>
            )}

            {role === 'manager' && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <h3 style={{ margin: 0 }}>Shipment Registry</h3>
                  <button onClick={() => setShowAddShipment(!showAddShipment)} style={{ ...styles.button, padding: '6px 10px' }}>
                    <Plus size={16} /> Add
                  </button>
                </div>

                {showAddShipment && (
                  <form onSubmit={handleAddShipment} style={{ ...styles.card, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <input 
                      type="text" 
                      placeholder="Customer Name" 
                      value={newShipmentData.customer}
                      onChange={e => setNewShipmentData({...newShipmentData, customer: e.target.value})}
                      required
                      style={styles.input}
                    />
                    <select 
                      value={newShipmentData.priority}
                      onChange={e => setNewShipmentData({...newShipmentData, priority: e.target.value})}
                      style={styles.input}
                    >
                      <option value="High">High Priority</option>
                      <option value="Medium">Medium Priority</option>
                      <option value="Low">Low Priority</option>
                    </select>
                    <select 
                      value={newShipmentData.temperatureRequired}
                      onChange={e => setNewShipmentData({...newShipmentData, temperatureRequired: e.target.value})}
                      style={styles.input}
                    >
                      <option value="Ambient">Ambient (20°C)</option>
                      <option value="2°C to 8°C">Chilled (2-8°C)</option>
                      <option value="Below -15°C">Frozen (Deep Freeze)</option>
                    </select>
                    <button type="submit" style={styles.button}>Register Shipment</button>
                  </form>
                )}

                {shipments.map(s => (
                  <div key={s.id} style={{ ...styles.card, padding: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontWeight: 'bold' }}>{s.id}</span>
                      <span style={{ 
                        fontSize: '11px', 
                        padding: '2px 8px', 
                        borderRadius: '12px',
                        backgroundColor: s.priority === 'High' ? 'var(--danger-glow)' : 'var(--primary-glow)',
                        color: s.priority === 'High' ? 'var(--danger)' : 'var(--primary)'
                      }}>{s.priority}</span>
                    </div>
                    <div style={{ fontSize: '13px', marginTop: '6px' }}>Client: {s.customer}</div>
                    <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Status: {s.status}</div>
                  </div>
                ))}
              </>
            )}

            {role === 'driver' && (
              <>
                <h3 style={{ marginBottom: '12px' }}>Driver Console</h3>
                <div style={styles.card}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                    <User size={18} color="var(--primary)" />
                    <div style={{ fontWeight: 'bold' }}>Active Driver: Marcus Vance</div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '14px' }}>
                    <div><b>Vehicle ID:</b> V-101</div>
                    <div><b>Route Status:</b> En-Route</div>
                    <div><b>Current Speed:</b> {vehicles.find(v => v.id === 'V-101')?.speed || 0} km/h</div>
                    <div><b>Harsh Braking Warnings:</b> {vehicles.find(v => v.id === 'V-101')?.harshBrakingEvents || 0}</div>
                  </div>
                </div>

                <div style={styles.card}>
                  <div style={{ fontWeight: 'bold', marginBottom: '8px' }}>Active Shift Controls</div>
                  <button 
                    onClick={() => {
                      alert("Status set to: Completed. Proof of delivery registered.");
                    }}
                    style={{ ...styles.button, width: '100%' }}
                  >
                    Confirm Delivery (POD)
                  </button>
                </div>
              </>
            )}

            {role === 'customer' && (
              <>
                <h3 style={{ marginBottom: '12px' }}>Track Your Order</h3>
                <form onSubmit={handleCustomerLookup} style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
                  <input 
                    type="text" 
                    placeholder="Enter Shipment ID (e.g. SH-1001)" 
                    value={customerSearchId}
                    onChange={e => setCustomerSearchId(e.target.value)}
                    style={styles.input}
                  />
                  <button type="submit" style={styles.button}>Search</button>
                </form>

                {customerShipmentResult ? (
                  <div style={styles.card}>
                    <div style={{ fontWeight: 'bold', fontSize: '16px', color: 'var(--primary)' }}>Order: {customerShipmentResult.id}</div>
                    <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '14px' }}>
                      <div><b>Customer:</b> {customerShipmentResult.customer}</div>
                      <div><b>Route:</b> {customerShipmentResult.origin} → {customerShipmentResult.destination}</div>
                      <div><b>Status:</b> {customerShipmentResult.status}</div>
                      <div><b>Temp Control Check:</b> {customerShipmentResult.temperatureRequired}</div>
                      <div><b>Live Vehicle:</b> {customerShipmentResult.vehicleId || "Not assigned"}</div>
                    </div>
                  </div>
                ) : (
                  <div style={{ fontSize: '14px', color: 'var(--text-muted)', textAlign: 'center', marginTop: '20px' }}>
                    Enter your shipment ID above to trace live cold-chain logs & ETA.
                  </div>
                )}
              </>
            )}

            {/* BLOCKCHAIN AUDIT LEDGER */}
            <div style={{ marginTop: '20px', borderTop: '1px solid var(--border-color)', paddingTop: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                <Database size={18} color="var(--success)" />
                <h3 style={{ margin: 0 }}>Blockchain Ledger</h3>
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px' }}>Immutable Delivery Receipts</div>
              
              <div style={{ maxHeight: '200px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {blockchain.map((block, idx) => (
                  <div key={idx} style={{ 
                    padding: '8px', 
                    borderRadius: '6px', 
                    backgroundColor: 'var(--bg-base)', 
                    borderLeft: '3px solid var(--success)',
                    fontSize: '11px'
                  }}>
                    <div style={{ fontWeight: 'bold', display: 'flex', justifyContent: 'space-between' }}>
                      <span>Block #{block.index}</span>
                      <span style={{ color: 'var(--text-muted)' }}>{new Date(block.timestamp).toLocaleTimeString()}</span>
                    </div>
                    <div style={{ color: 'var(--text-main)', margin: '4px 0' }}>{block.data}</div>
                    <div style={{ color: 'var(--text-muted)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>Hash: {block.hash}</div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        </section>

        {/* Center / Right Content Panel */}
        <section style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%' }}>
          
          {/* Top Live Dashboard Stats */}
          <div style={{ padding: '16px 24px 0 24px', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }}>
            <div style={{ ...styles.card, marginBottom: 0, display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{ backgroundColor: 'var(--primary-glow)', padding: '12px', borderRadius: '12px' }}>
                <Truck color="var(--primary)" size={24} />
              </div>
              <div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Active Fleet</div>
                <div style={{ fontSize: '20px', fontWeight: 'bold' }}>{vehicles.filter(v => v.status === 'Active').length} / {vehicles.length}</div>
              </div>
            </div>

            <div style={{ ...styles.card, marginBottom: 0, display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{ backgroundColor: 'var(--success-glow)', padding: '12px', borderRadius: '12px' }}>
                <CheckCircle2 color="var(--success)" size={24} />
              </div>
              <div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Deliveries Completed</div>
                <div style={{ fontSize: '20px', fontWeight: 'bold' }}>98.2%</div>
              </div>
            </div>

            <div style={{ ...styles.card, marginBottom: 0, display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{ backgroundColor: 'var(--danger-glow)', padding: '12px', borderRadius: '12px' }}>
                <AlertTriangle color="var(--danger)" size={24} />
              </div>
              <div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Active Alerts</div>
                <div style={{ fontSize: '20px', fontWeight: 'bold', color: 'var(--danger)' }}>{alerts.filter(a => a.type !== 'Info' && a.type !== 'System').length}</div>
              </div>
            </div>

            <div style={{ ...styles.card, marginBottom: 0, display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{ backgroundColor: 'var(--warning-glow)', padding: '12px', borderRadius: '12px' }}>
                <Compass color="var(--warning)" size={24} />
              </div>
              <div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Route Efficiency</div>
                <div style={{ fontSize: '20px', fontWeight: 'bold' }}>94.1%</div>
              </div>
            </div>
          </div>

          {/* Leaflet Live Map View */}
          <div style={{ flex: 1, padding: '24px', display: 'flex', gap: '20px', overflow: 'hidden' }}>
            <div style={{ ...styles.card, flex: 1, padding: 0, overflow: 'hidden', position: 'relative' }}>
              <div style={{ position: 'absolute', top: '12px', left: '50px', zIndex: 500, backgroundColor: 'var(--bg-surface)', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '12px', display: 'flex', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ display: 'inline-block', width: '10px', height: '10px', borderRadius: '50%', backgroundColor: 'var(--primary)' }}></span>
                  <span>Active Vehicle</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ display: 'inline-block', width: '10px', height: '10px', borderRadius: '50%', backgroundColor: 'var(--warning)' }}></span>
                  <span>Idle</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ display: 'inline-block', width: '10px', height: '10px', border: '1px solid #3b82f6', background: 'rgba(59,130,246,0.1)', borderRadius: '50%' }}></span>
                  <span>Geofence Zone</span>
                </div>
              </div>
              
              <div ref={mapRef} style={styles.mapContainer} />
            </div>

            {/* Quick Live Telemetry / Alerts Sidebar Panel */}
            <div style={{ width: '300px', display: 'flex', flexDirection: 'column', gap: '16px', overflowY: 'auto' }}>
              
              {/* Telemetry panel for selected vehicle */}
              {selectedVehicle ? (
                <div style={styles.card}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <h4 style={{ margin: 0 }}>Telemetry: {selectedVehicle.id}</h4>
                    <button onClick={() => setSelectedVehicle(null)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--text-muted)' }}>Close</button>
                  </div>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Engine Load</span>
                      <span style={{ fontWeight: 'bold' }}>{selectedVehicle.engineLoad}%</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Coolant Temp</span>
                      <span style={{ fontWeight: 'bold' }}>{selectedVehicle.coolantTemp}°C</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Battery Voltage</span>
                      <span style={{ fontWeight: 'bold' }}>{selectedVehicle.batteryVoltage}V</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Oil Pressure</span>
                      <span style={{ fontWeight: 'bold' }}>{selectedVehicle.oilPressure} psi</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Cargo Temp</span>
                      <span style={{ fontWeight: 'bold', color: selectedVehicle.temperature > 5 ? 'var(--danger)' : 'var(--success)' }}>
                        {selectedVehicle.temperature}°C
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{ ...styles.card, textAlign: 'center', color: 'var(--text-muted)' }}>
                  Click a vehicle on the map to visualize detailed IoT telemetry logs & sensor readings.
                </div>
              )}

              {/* Alert Feed */}
              <div style={{ ...styles.card, flex: 1, display: 'flex', flexDirection: 'column', marginBottom: 0 }}>
                <h4 style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Bell size={18} color="var(--danger)" />
                  <span>Real-Time Alerts</span>
                </h4>
                <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {alerts.map(alert => (
                    <div key={alert.id} style={{ 
                      padding: '10px', 
                      borderRadius: '8px', 
                      backgroundColor: alert.type.includes('Warning') || alert.type.includes('Alert') ? 'var(--danger-glow)' : 'var(--bg-base)', 
                      borderLeft: `4px solid ${alert.type.includes('Warning') || alert.type.includes('Alert') ? 'var(--danger)' : 'var(--primary)'}` 
                    }}>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
                        <span>{alert.type}</span>
                        <span>{new Date(alert.timestamp).toLocaleTimeString()}</span>
                      </div>
                      <div style={{ fontSize: '12px', marginTop: '4px', fontWeight: 500 }}>{alert.message}</div>
                    </div>
                  ))}
                </div>
              </div>

            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
