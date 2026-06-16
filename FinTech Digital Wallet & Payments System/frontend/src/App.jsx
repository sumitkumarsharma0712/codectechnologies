import React, { useState, useEffect, useRef } from 'react';
import {
  Wallet as WalletIcon,
  Send,
  PieChart,
  Calendar,
  Award,
  Settings,
  Shield,
  Bell,
  RefreshCw,
  LogOut,
  Plus,
  Trash2,
  TrendingUp,
  Cpu,
  QrCode,
  AlertTriangle,
  Wifi,
  WifiOff,
  Key
} from 'lucide-react';
import { Chart as ChartJS, ArcElement, Tooltip, Legend, CategoryScale, LinearScale, PointElement, LineElement, Title } from 'chart.js';
import { Doughnut, Line } from 'react-chartjs-2';
import io from 'socket.io-client';

ChartJS.register(ArcElement, Tooltip, Legend, CategoryScale, LinearScale, PointElement, LineElement, Title);

const API_BASE = 'http://localhost:5000/api';

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('token') || '');
  const [user, setUser] = useState(JSON.parse(localStorage.getItem('user')) || null);
  const [activeTab, setActiveTab] = useState('dashboard');
  
  // Auth Form State
  const [isRegister, setIsRegister] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authCurrency, setAuthCurrency] = useState('USD');
  const [twoFactorTempToken, setTwoFactorTempToken] = useState('');
  const [otpCode, setOtpCode] = useState('');

  // App Data State
  const [wallets, setWallets] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [analytics, setAnalytics] = useState({ categoryTotals: {}, totalSpentUSD: 0, monthlySpending: {} });
  const [schedules, setSchedules] = useState([]);
  const [rewards, setRewards] = useState({ rewardPoints: 100, savingsStreak: 1, challenges: [] });
  const [merchantKeys, setMerchantKeys] = useState([]);
  
  // Transfer Form State
  const [transferEmail, setTransferEmail] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferCurrency, setTransferCurrency] = useState('USD');
  const [transferCategory, setTransferCategory] = useState('Food');
  const [fraudWarning, setFraudWarning] = useState(null);

  // Conversion Form State
  const [convertFrom, setConvertFrom] = useState('USD');
  const [convertTo, setConvertTo] = useState('EUR');
  const [convertAmount, setConvertAmount] = useState('');

  // Scheduler Form State
  const [schedEmail, setSchedEmail] = useState('');
  const [schedAmount, setSchedAmount] = useState('');
  const [schedCurrency, setSchedCurrency] = useState('USD');
  const [schedCategory, setSchedCategory] = useState('Bills');
  const [schedFreq, setSchedFreq] = useState('monthly');
  const [schedDate, setSchedDate] = useState('');

  // Settings & Security State
  const [is2FAEnabled, setIs2FAEnabled] = useState(false);
  const [twoFASetupData, setTwoFASetupData] = useState(null);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [newMerchantName, setNewMerchantName] = useState('');

  // System States
  const [notifications, setNotifications] = useState([]);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [offlineQueue, setOfflineQueue] = useState(JSON.parse(localStorage.getItem('offline_transfers') || '[]'));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const socketRef = useRef(null);

  // Effect: Connect WebSockets
  useEffect(() => {
    if (token && user) {
      socketRef.current = io('http://localhost:5000');
      
      socketRef.current.emit('join', user.id);

      socketRef.current.on('notification', (data) => {
        addNotification(data.title, data.body, 'info');
        fetchBalances();
        fetchTransactions();
      });

      socketRef.current.on('balance-update', () => {
        fetchBalances();
      });

      socketRef.current.on('fraud-alert', (data) => {
        addNotification('AI Security Alert', `Suspicious transaction activity detected: ${data.reason}`, 'error');
      });

      return () => {
        socketRef.current.disconnect();
      };
    }
  }, [token, user]);

  // Effect: Monitor Network
  useEffect(() => {
    const goOnline = () => {
      setIsOnline(true);
      addNotification('Online Mode', 'System connected to the server. Syncing offline transactions...', 'info');
      processOfflineQueue();
    };
    const goOffline = () => {
      setIsOnline(false);
      addNotification('Offline Mode', 'Server connection lost. Any transfers will be cached locally.', 'warning');
    };

    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, [offlineQueue]);

  // Fetch all user information
  const fetchAllData = () => {
    if (!token) return;
    fetchBalances();
    fetchTransactions();
    fetchAnalytics();
    fetchSchedules();
    fetchRewards();
    fetchMerchantKeys();
  };

  useEffect(() => {
    fetchAllData();
  }, [token]);

  const addNotification = (title, body, type = 'info') => {
    const id = Date.now();
    setNotifications((prev) => [{ id, title, body, type }, ...prev].slice(0, 10));
  };

  const fetchBalances = async () => {
    try {
      const res = await fetch(`${API_BASE}/wallet/balances`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) setWallets(data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchTransactions = async () => {
    try {
      const res = await fetch(`${API_BASE}/wallet/transactions`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) setTransactions(data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAnalytics = async () => {
    try {
      const res = await fetch(`${API_BASE}/analytics/spending`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) setAnalytics(data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchSchedules = async () => {
    try {
      const res = await fetch(`${API_BASE}/scheduler`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) setSchedules(data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchRewards = async () => {
    try {
      const res = await fetch(`${API_BASE}/gamification/status`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) setRewards(data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchMerchantKeys = async () => {
    try {
      const res = await fetch(`${API_BASE}/merchant/keys`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) setMerchantKeys(data);
    } catch (err) {
      console.error(err);
    }
  };

  // --- ACTIONS ---

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: authEmail, password: authPassword })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      if (data.twoFactorRequired) {
        setTwoFactorTempToken(data.tempToken);
        addNotification('2FA Security Check', 'Please enter verification OTP to proceed.', 'warning');
      } else {
        setToken(data.token);
        setUser(data.user);
        localStorage.setItem('token', data.token);
        localStorage.setItem('user', JSON.stringify(data.user));
        addNotification('Welcome back', `Successfully signed in as ${data.user.name}`, 'success');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerify2FA = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/verify-2fa`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tempToken: twoFactorTempToken, code: otpCode })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setToken(data.token);
      setUser(data.user);
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      setTwoFactorTempToken('');
      setOtpCode('');
      addNotification('2FA Confirmed', 'Identity validated successfully', 'success');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: authName, email: authEmail, password: authPassword, defaultCurrency: authCurrency })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setSuccess('Account created successfully! Please log in.');
      setIsRegister(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setToken('');
    setUser(null);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setActiveTab('dashboard');
  };

  const handleP2PTransfer = async (e, overrideTxId = null) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    if (!isOnline) {
      // Offline Flow
      const offlineTx = {
        id: `offline-${Date.now()}`,
        recipientEmail: transferEmail,
        amount: parseFloat(transferAmount),
        currency: transferCurrency,
        category: transferCategory,
        timestamp: new Date().toISOString(),
      };
      const newQueue = [...offlineQueue, offlineTx];
      setOfflineQueue(newQueue);
      localStorage.setItem('offline_transfers', JSON.stringify(newQueue));
      addNotification('Offline Queue', 'Transaction saved locally and will auto-sync when online.', 'warning');
      setTransferEmail('');
      setTransferAmount('');
      setLoading(false);
      return;
    }

    try {
      let res, data;
      if (overrideTxId) {
        res = await fetch(`${API_BASE}/wallet/transfer/override`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ transactionId: overrideTxId })
        });
        data = await res.json();
      } else {
        res = await fetch(`${API_BASE}/wallet/transfer`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            recipientEmail: transferEmail,
            amount: parseFloat(transferAmount),
            currency: transferCurrency,
            category: transferCategory,
          })
        });
        data = await res.json();
      }

      if (res.status === 202) {
        // Flagged by AI Fraud detection
        setFraudWarning(data);
        return;
      }

      if (!res.ok) throw new Error(data.error);

      setSuccess('Transfer Completed successfully!');
      setFraudWarning(null);
      setTransferEmail('');
      setTransferAmount('');
      fetchAllData();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const processOfflineQueue = async () => {
    if (offlineQueue.length === 0) return;
    addNotification('Syncing...', `Syncing ${offlineQueue.length} pending offline transactions...`, 'info');
    let syncedCount = 0;
    
    for (const tx of offlineQueue) {
      try {
        const res = await fetch(`${API_BASE}/wallet/transfer`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            recipientEmail: tx.recipientEmail,
            amount: tx.amount,
            currency: tx.currency,
            category: tx.category,
          })
        });
        if (res.ok) syncedCount++;
      } catch (err) {
        console.error('Offline sync error: ', err);
      }
    }

    setOfflineQueue([]);
    localStorage.removeItem('offline_transfers');
    fetchAllData();
    addNotification('Sync Completed', `Successfully processed ${syncedCount} queued transactions.`, 'success');
  };

  const handleExchange = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/wallet/convert`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          fromCurrency: convertFrom,
          toCurrency: convertTo,
          amount: parseFloat(convertAmount),
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setSuccess('Currency exchanged successfully!');
      setConvertAmount('');
      fetchAllData();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateSchedule = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/scheduler`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          recipientEmail: schedEmail,
          amount: parseFloat(schedAmount),
          currency: schedCurrency,
          category: schedCategory,
          frequency: schedFreq,
          nextRunDate: schedDate,
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setSuccess('Subscription auto-payment scheduled!');
      setSchedEmail('');
      setSchedAmount('');
      setSchedDate('');
      fetchSchedules();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSchedule = async (id) => {
    try {
      const res = await fetch(`${API_BASE}/scheduler/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        addNotification('Scheduler Update', 'Auto-payment cancelled', 'info');
        fetchSchedules();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleToggle2FA = async (enable) => {
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/setup-2fa`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ enable })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      if (enable) {
        setTwoFASetupData(data);
        setIs2FAEnabled(true);
      } else {
        setTwoFASetupData(null);
        setIs2FAEnabled(false);
        addNotification('Security settings changed', 'Two Factor Authentication disabled', 'info');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateMerchantKey = async (e) => {
    e.preventDefault();
    if (!newMerchantName) return;
    try {
      const res = await fetch(`${API_BASE}/merchant/keys`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ merchantName: newMerchantName })
      });
      const data = await res.json();
      if (res.ok) {
        addNotification('Merchant API Config', 'New Live API key generated successfully', 'success');
        setNewMerchantName('');
        fetchMerchantKeys();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // --- RENDERING MODULES ---

  if (!token) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', padding: '20px' }}>
        <div className="glass-card animate-fade-in" style={{ width: '100%', maxWidth: '450px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', marginBottom: '24px' }}>
            <WalletIcon size={36} color="#6366f1" />
            <h2 style={{ fontSize: '28px', color: '#fff' }}>AuraPay</h2>
          </div>

          <p style={{ textAlign: 'center', color: 'var(--text-secondary)', marginBottom: '30px' }}>
            {twoFactorTempToken ? 'Confirm Security Verification' : 'Welcome to the Secure Digital Wallet Platform'}
          </p>

          {error && <div style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid var(--color-danger)', color: 'var(--color-danger)', padding: '12px', borderRadius: '8px', marginBottom: '20px', fontSize: '14px' }}>{error}</div>}
          {success && <div style={{ background: 'rgba(16,185,129,0.15)', border: '1px solid var(--color-success)', color: 'var(--color-success)', padding: '12px', borderRadius: '8px', marginBottom: '20px', fontSize: '14px' }}>{success}</div>}

          {twoFactorTempToken ? (
            <form onSubmit={handleVerify2FA}>
              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: 'var(--text-secondary)' }}>Enter Authenticator Code / OTP (Use 123456 to bypass)</label>
                <input type="text" className="glass-input" placeholder="e.g. 123456" value={otpCode} onChange={(e) => setOtpCode(e.target.value)} required />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
                {loading ? 'Verifying...' : 'Validate Code'}
              </button>
              <button type="button" className="btn btn-secondary" style={{ width: '100%', marginTop: '10px' }} onClick={() => setTwoFactorTempToken('')}>
                Back to Login
              </button>
            </form>
          ) : (
            <form onSubmit={isRegister ? handleRegister : handleLogin}>
              {isRegister && (
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: 'var(--text-secondary)' }}>Full Name</label>
                  <input type="text" className="glass-input" placeholder="Sumit Kumar" value={authName} onChange={(e) => setAuthName(e.target.value)} required />
                </div>
              )}
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: 'var(--text-secondary)' }}>Email Address</label>
                <input type="email" className="glass-input" placeholder="name@example.com" value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} required />
              </div>
              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: 'var(--text-secondary)' }}>Security Password</label>
                <input type="password" className="glass-input" placeholder="••••••••" value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} required />
              </div>

              {isRegister && (
                <div style={{ marginBottom: '20px' }}>
                  <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: 'var(--text-secondary)' }}>Default Currency</label>
                  <select className="glass-input" value={authCurrency} onChange={(e) => setAuthCurrency(e.target.value)}>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="INR">INR (₹)</option>
                  </select>
                </div>
              )}

              <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
                {loading ? 'Processing...' : isRegister ? 'Create Secure Account' : 'Access Wallet'}
              </button>

              <div style={{ marginTop: '20px', textAlign: 'center', fontSize: '14px' }}>
                <a href="#toggle" onClick={() => { setIsRegister(!isRegister); setError(''); setSuccess(''); }} style={{ color: 'var(--color-primary)', textDecoration: 'none', fontWeight: '500' }}>
                  {isRegister ? 'Already have an account? Sign In' : "Don't have an account? Sign Up"}
                </a>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  // Set up chart data helpers
  const categoryLabels = Object.keys(analytics.categoryTotals || {});
  const categoryValues = Object.values(analytics.categoryTotals || {});
  
  const doughnutData = {
    labels: categoryLabels.length ? categoryLabels : ['Food', 'Bills', 'Shopping'],
    datasets: [{
      data: categoryValues.length ? categoryValues : [120, 250, 80],
      backgroundColor: ['#6366f1', '#a855f7', '#14b8a6', '#f59e0b', '#ef4444', '#10b981'],
      borderWidth: 0,
    }]
  };

  const lineData = {
    labels: Object.keys(analytics.monthlySpending || {}),
    datasets: [{
      label: 'Monthly Outgoings ($ USD)',
      data: Object.values(analytics.monthlySpending || {}),
      borderColor: '#a855f7',
      backgroundColor: 'rgba(168,85,247,0.1)',
      tension: 0.4,
      fill: true,
    }]
  };

  return (
    <div className="app-container">
      {/* Sidebar */}
      <div className="sidebar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '40px' }}>
          <WalletIcon size={28} color="#6366f1" />
          <h2 style={{ fontSize: '22px', color: '#fff', fontFamily: 'var(--font-display)' }}>AuraPay</h2>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
          <button className={`btn ${activeTab === 'dashboard' ? 'btn-primary' : 'btn-secondary'}`} style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('dashboard')}>
            <WalletIcon size={18} /> Dashboard
          </button>
          <button className={`btn ${activeTab === 'transfer' ? 'btn-primary' : 'btn-secondary'}`} style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('transfer')}>
            <Send size={18} /> Send / QR
          </button>
          <button className={`btn ${activeTab === 'analytics' ? 'btn-primary' : 'btn-secondary'}`} style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('analytics')}>
            <PieChart size={18} /> Analytics
          </button>
          <button className={`btn ${activeTab === 'scheduler' ? 'btn-primary' : 'btn-secondary'}`} style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('scheduler')}>
            <Calendar size={18} /> Scheduler
          </button>
          <button className={`btn ${activeTab === 'rewards' ? 'btn-primary' : 'btn-secondary'}`} style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('rewards')}>
            <Award size={18} /> Rewards
          </button>
          <button className={`btn ${activeTab === 'merchant' ? 'btn-primary' : 'btn-secondary'}`} style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('merchant')}>
            <Key size={18} /> Merchant APIs
          </button>
          <button className={`btn ${activeTab === 'settings' ? 'btn-primary' : 'btn-secondary'}`} style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('settings')}>
            <Settings size={18} /> Settings
          </button>
        </nav>

        {/* User Badge */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingTop: '20px', borderTop: '1px solid var(--card-border)' }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '14px', fontWeight: '600' }}>{user.name}</span>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{user.email}</span>
          </div>
          <button className="btn btn-secondary" style={{ width: '100%', fontSize: '13px' }} onClick={handleLogout}>
            <LogOut size={14} /> Log Out
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="main-content">
        
        {/* Status bar & Notifications */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px' }}>
          <div>
            <h1 style={{ fontSize: '28px', color: '#fff', textTransform: 'capitalize' }}>{activeTab}</h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Real-time Digital Ledger System</p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            {/* Online/Offline Status Indicator */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', background: 'rgba(255,255,255,0.03)', padding: '6px 12px', borderRadius: '20px', border: '1px solid var(--card-border)' }}>
              {isOnline ? (
                <>
                  <Wifi size={14} color="var(--color-success)" />
                  <span style={{ color: 'var(--color-success)' }}>Connected</span>
                </>
              ) : (
                <>
                  <WifiOff size={14} color="var(--color-danger)" />
                  <span style={{ color: 'var(--color-danger)' }}>Offline (Sync Off)</span>
                </>
              )}
            </div>

            {/* Offline manual switch */}
            <button className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => setIsOnline(!isOnline)}>
              Simulate {isOnline ? 'Offline' : 'Online'}
            </button>

            {/* Notification Drawer Popover */}
            <div style={{ position: 'relative' }}>
              <button className="btn btn-secondary" style={{ padding: '10px' }}>
                <Bell size={18} />
                {notifications.length > 0 && <span style={{ position: 'absolute', top: '-2px', right: '-2px', background: 'var(--color-danger)', width: '8px', height: '8px', borderRadius: '50%' }} />}
              </button>
            </div>
          </div>
        </div>

        {/* Global Success/Error alert */}
        {error && <div style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid var(--color-danger)', color: 'var(--color-danger)', padding: '14px', borderRadius: '10px', marginBottom: '24px' }}>{error}</div>}
        {success && <div style={{ background: 'rgba(16,185,129,0.15)', border: '1px solid var(--color-success)', color: 'var(--color-success)', padding: '14px', borderRadius: '10px', marginBottom: '24px' }}>{success}</div>}
        {offlineQueue.length > 0 && (
          <div style={{ background: 'rgba(245,158,11,0.15)', border: '1px solid var(--color-warning)', color: 'var(--color-warning)', padding: '14px', borderRadius: '10px', marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>You have <strong>{offlineQueue.length}</strong> transactions queued in offline buffer.</span>
            {isOnline && <button className="btn btn-primary" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={processOfflineQueue}>Sync Now</button>}
          </div>
        )}

        {/* AI Fraud Alert Modal */}
        {fraudWarning && (
          <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.8)', zIndex: 1000, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '20px' }}>
            <div className="glass-card animate-fade-in" style={{ maxWidth: '500px', border: '1px solid var(--color-danger)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', color: 'var(--color-danger)', marginBottom: '16px' }}>
                <AlertTriangle size={32} />
                <h3 style={{ fontSize: '20px' }}>AI Anomaly Flag Triggered</h3>
              </div>
              <p style={{ fontSize: '15px', marginBottom: '16px', lineHeight: '1.5' }}>
                Our Machine Learning Security engine has flagged this transaction:
              </p>
              <div style={{ background: 'rgba(255,255,255,0.03)', padding: '12px', borderRadius: '8px', borderLeft: '4px solid var(--color-danger)', marginBottom: '20px', fontSize: '14px' }}>
                <strong>Reason:</strong> {fraudWarning.reason} <br/>
                <strong>ML Risk Score:</strong> {fraudWarning.riskScore}%
              </div>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '24px' }}>
                Pursuant to RBI security directions & PCI DSS norms, transaction velocity or multi-country transfers require explicit biometric authorization or secondary credential confirmation.
              </p>
              <div style={{ display: 'flex', gap: '12px' }}>
                <button className="btn btn-danger" style={{ flex: 1 }} onClick={(e) => handleP2PTransfer(e, fraudWarning.transactionId)}>
                  Authorize (Override Check)
                </button>
                <button className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setFraudWarning(null)}>
                  Abort Payment
                </button>
              </div>
            </div>
          </div>
        )}

        {/* --- TABS --- */}

        {activeTab === 'dashboard' && (
          <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* Wallet Balances Cards Grid */}
            <div className="grid-cols-3">
              {wallets.map((wallet) => (
                <div key={wallet.id} className="glass-card" style={{ position: 'relative', overflow: 'hidden' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
                    <span style={{ fontSize: '14px', textTransform: 'uppercase', color: 'var(--text-secondary)', fontWeight: '600' }}>{wallet.currency} Wallet</span>
                    <Cpu size={20} color="var(--color-primary)" />
                  </div>
                  <h2 style={{ fontSize: '32px', marginBottom: '8px' }}>
                    {wallet.currency === 'USD' && '$'}
                    {wallet.currency === 'EUR' && '€'}
                    {wallet.currency === 'INR' && '₹'}
                    {wallet.balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </h2>
                  <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Wallet ID: {wallet.id.substring(0, 8)}...</p>
                </div>
              ))}
            </div>

            {/* Quick Actions (Currency Exchange) & Recent Tx Grid */}
            <div className="grid-cols-2">
              {/* Internal Currency Conversion */}
              <div className="glass-card">
                <h3 style={{ marginBottom: '20px' }}>Multi-Currency Exchange</h3>
                <form onSubmit={handleExchange}>
                  <div style={{ display: 'flex', gap: '16px', marginBottom: '16px' }}>
                    <div style={{ flex: 1 }}>
                      <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>From</label>
                      <select className="glass-input" value={convertFrom} onChange={(e) => setConvertFrom(e.target.value)}>
                        <option value="USD">USD ($)</option>
                        <option value="EUR">EUR (€)</option>
                        <option value="INR">INR (₹)</option>
                      </select>
                    </div>
                    <div style={{ flex: 1 }}>
                      <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>To</label>
                      <select className="glass-input" value={convertTo} onChange={(e) => setConvertTo(e.target.value)}>
                        <option value="USD">USD ($)</option>
                        <option value="EUR">EUR (€)</option>
                        <option value="INR">INR (₹)</option>
                      </select>
                    </div>
                  </div>
                  <div style={{ marginBottom: '20px' }}>
                    <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Exchange Amount</label>
                    <input type="number" step="any" className="glass-input" placeholder="e.g. 50" value={convertAmount} onChange={(e) => setConvertAmount(e.target.value)} required />
                  </div>
                  <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>Convert Instantly</button>
                </form>
              </div>

              {/* Recent Transactions Feed */}
              <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', maxHeight: '350px' }}>
                <h3 style={{ marginBottom: '16px' }}>Transaction Ledger</h3>
                <div style={{ overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {transactions.length === 0 ? (
                    <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '20px' }}>No transactions recorded</p>
                  ) : (
                    transactions.map((tx) => (
                      <div key={tx.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.02)', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--card-border)' }}>
                        <div>
                          <div style={{ fontWeight: '500', fontSize: '14px' }}>
                            {tx.type === 'transfer' && `${tx.senderName} ➔ ${tx.receiverName}`}
                            {tx.type === 'scheduled' && `Scheduler: ${tx.receiverName}`}
                            {tx.type === 'merchant' && `Merchant: ${tx.receiverName}`}
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{new Date(tx.createdAt).toLocaleString()} | {tx.category}</div>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                          <span style={{ fontWeight: '600', color: tx.status === 'flagged' ? 'var(--color-warning)' : 'inherit' }}>
                            {tx.status === 'flagged' ? 'FLAGGED' : `${tx.amount} ${tx.currency}`}
                          </span>
                          {tx.isSuspicious && <span style={{ fontSize: '10px', color: 'var(--color-danger)', fontWeight: 'bold' }}>AI Warning</span>}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Send Tab (P2P + QR scan simulation) */}
        {activeTab === 'transfer' && (
          <div className="animate-fade-in grid-cols-2">
            {/* Transfer Form */}
            <div className="glass-card">
              <h3 style={{ marginBottom: '20px' }}>Peer-to-Peer Fund Transfer</h3>
              <form onSubmit={handleP2PTransfer}>
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Recipient Account Email</label>
                  <input type="email" className="glass-input" placeholder="recipient@example.com" value={transferEmail} onChange={(e) => setTransferEmail(e.target.value)} required />
                </div>
                <div style={{ display: 'flex', gap: '16px', marginBottom: '16px' }}>
                  <div style={{ flex: 1 }}>
                    <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Currency</label>
                    <select className="glass-input" value={transferCurrency} onChange={(e) => setTransferCurrency(e.target.value)}>
                      <option value="USD">USD ($)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="INR">INR (₹)</option>
                    </select>
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Category</label>
                    <select className="glass-input" value={transferCategory} onChange={(e) => setTransferCategory(e.target.value)}>
                      <option value="Food">Food / Dining</option>
                      <option value="Bills">Bills & Utilities</option>
                      <option value="Shopping">Shopping</option>
                      <option value="Entertainment">Entertainment</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>
                <div style={{ marginBottom: '24px' }}>
                  <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Amount</label>
                  <input type="number" step="any" className="glass-input" placeholder="e.g. 250" value={transferAmount} onChange={(e) => setTransferAmount(e.target.value)} required />
                </div>
                <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>Initiate Secure Transfer</button>
              </form>
            </div>

            {/* QR Scanner / Generator Component */}
            <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
              <QrCode size={64} color="var(--color-primary)" style={{ marginBottom: '16px' }} />
              <h3 style={{ marginBottom: '10px' }}>QR Code / UPI-like Payment</h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: '20px', maxWidth: '300px' }}>
                Your unique P2P payment code. Others can scan this to pay your wallet instantly.
              </p>
              
              <div style={{ background: '#fff', padding: '16px', borderRadius: '12px', marginBottom: '20px' }}>
                <img src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(user.email)}`} alt="Wallet Address QR" />
              </div>
              <span style={{ fontSize: '13px', color: 'var(--text-muted)', background: 'rgba(255,255,255,0.03)', padding: '6px 12px', borderRadius: '16px', border: '1px solid var(--card-border)' }}>
                Handle: {user.email}
              </span>
            </div>
          </div>
        )}

        {/* Analytics Tab */}
        {activeTab === 'analytics' && (
          <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <div className="grid-cols-2">
              <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <h3 style={{ marginBottom: '20px', alignSelf: 'flex-start' }}>Category Spending Insights (USD)</h3>
                <div style={{ width: '100%', maxWidth: '280px' }}>
                  <Doughnut data={doughnutData} options={{ plugins: { legend: { position: 'bottom', labels: { color: '#94a3b8' } } } }} />
                </div>
              </div>

              <div className="glass-card">
                <h3>Monthly Spending Trend</h3>
                <div style={{ height: '260px', marginTop: '20px' }}>
                  <Line data={lineData} options={{ responsive: true, maintainAspectRatio: false, scales: { y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#94a3b8' } }, x: { grid: { display: false }, ticks: { color: '#94a3b8' } } } }} />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Scheduler Tab */}
        {activeTab === 'scheduler' && (
          <div className="animate-fade-in grid-cols-2">
            {/* Create Schedule */}
            <div className="glass-card">
              <h3 style={{ marginBottom: '20px' }}>Setup Automatic Billing / Subscription</h3>
              <form onSubmit={handleCreateSchedule}>
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Recipient Account Email</label>
                  <input type="email" className="glass-input" placeholder="provider@utility.com" value={schedEmail} onChange={(e) => setSchedEmail(e.target.value)} required />
                </div>
                <div style={{ display: 'flex', gap: '16px', marginBottom: '16px' }}>
                  <div style={{ flex: 1 }}>
                    <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Amount</label>
                    <input type="number" step="any" className="glass-input" value={schedAmount} onChange={(e) => setSchedAmount(e.target.value)} required />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Currency</label>
                    <select className="glass-input" value={schedCurrency} onChange={(e) => setSchedCurrency(e.target.value)}>
                      <option value="USD">USD ($)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="INR">INR (₹)</option>
                    </select>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '16px', marginBottom: '20px' }}>
                  <div style={{ flex: 1 }}>
                    <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Frequency</label>
                    <select className="glass-input" value={schedFreq} onChange={(e) => setSchedFreq(e.target.value)}>
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '6px' }}>First Run Date</label>
                    <input type="date" className="glass-input" value={schedDate} onChange={(e) => setSchedDate(e.target.value)} required />
                  </div>
                </div>
                <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>Activate Auto-Pay Schedule</button>
              </form>
            </div>

            {/* List Active Schedules */}
            <div className="glass-card">
              <h3 style={{ marginBottom: '20px' }}>Scheduled Recurrences</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {schedules.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '20px' }}>No scheduled payments active</p>
                ) : (
                  schedules.map((sc) => (
                    <div key={sc.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.02)', padding: '12px 16px', borderRadius: '10px', border: '1px solid var(--card-border)' }}>
                      <div>
                        <div style={{ fontWeight: '600', fontSize: '14px' }}>{sc.recipientEmail}</div>
                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                          Freq: <span style={{ textTransform: 'capitalize' }}>{sc.frequency}</span> | Next: {new Date(sc.nextRunDate).toLocaleDateString()}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <span style={{ fontWeight: 'bold' }}>{sc.amount} {sc.currency}</span>
                        <button className="btn btn-secondary" style={{ padding: '6px', color: 'var(--color-danger)' }} onClick={() => handleDeleteSchedule(sc.id)}>
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Rewards Tab (Gamification) */}
        {activeTab === 'rewards' && (
          <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <div className="grid-cols-3">
              <div className="glass-card" style={{ textAlign: 'center' }}>
                <Award size={36} color="var(--color-primary)" style={{ margin: '0 auto 10px' }} />
                <h4 style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Reward Balance</h4>
                <h2 style={{ fontSize: '36px', marginTop: '6px', color: 'var(--color-primary)' }}>{rewards.rewardPoints} Pts</h2>
              </div>
              <div className="glass-card" style={{ textAlign: 'center' }}>
                <TrendingUp size={36} color="var(--color-accent)" style={{ margin: '0 auto 10px' }} />
                <h4 style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Savings Streak</h4>
                <h2 style={{ fontSize: '36px', marginTop: '6px', color: 'var(--color-accent)' }}>{rewards.savingsStreak} Days</h2>
              </div>
              <div className="glass-card" style={{ textAlign: 'center' }}>
                <Shield size={36} color="var(--color-success)" style={{ margin: '0 auto 10px' }} />
                <h4 style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Trust Badges</h4>
                <h2 style={{ fontSize: '36px', marginTop: '6px', color: 'var(--color-success)' }}>Secure Tier</h2>
              </div>
            </div>

            <div className="glass-card">
              <h3 style={{ marginBottom: '20px' }}>Active Savings & Ledger Challenges</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {rewards.challenges && rewards.challenges.map((c) => (
                  <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.02)', padding: '16px', borderRadius: '10px', border: '1px solid var(--card-border)' }}>
                    <div>
                      <h4 style={{ fontSize: '15px' }}>{c.title}</h4>
                      <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px' }}>{c.description}</p>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ display: 'block', fontSize: '13px', fontWeight: 'bold', color: c.done ? 'var(--color-success)' : 'var(--color-primary)', marginBottom: '4px' }}>
                        {c.done ? '✓ Completed' : `+${c.reward} Points`}
                      </span>
                      {!c.done && <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Progress: 0/1</span>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Merchant Tab */}
        {activeTab === 'merchant' && (
          <div className="animate-fade-in grid-cols-2">
            <div className="glass-card">
              <h3 style={{ marginBottom: '20px' }}>Create Merchant Live Access Key</h3>
              <form onSubmit={handleCreateMerchantKey}>
                <div style={{ marginBottom: '20px' }}>
                  <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Business / Merchant Name</label>
                  <input type="text" className="glass-input" placeholder="e.g. Acme Retailers" value={newMerchantName} onChange={(e) => setNewMerchantName(e.target.value)} required />
                </div>
                <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>Generate live API token</button>
              </form>
            </div>

            <div className="glass-card">
              <h3 style={{ marginBottom: '20px' }}>Active API Credentials</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {merchantKeys.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '20px' }}>No keys active. Generate one on the left.</p>
                ) : (
                  merchantKeys.map((key) => (
                    <div key={key.id} style={{ background: 'rgba(255,255,255,0.02)', padding: '14px', borderRadius: '10px', border: '1px solid var(--card-border)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <span style={{ fontWeight: '600', fontSize: '14px' }}>{key.merchantName}</span>
                        <span style={{ fontSize: '11px', color: 'var(--color-success)', background: 'rgba(16,185,129,0.1)', padding: '2px 8px', borderRadius: '12px' }}>Live</span>
                      </div>
                      <code style={{ fontSize: '12px', color: 'var(--color-secondary)', wordBreak: 'break-all' }}>{key.apiKey}</code>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Settings Tab */}
        {activeTab === 'settings' && (
          <div className="animate-fade-in grid-cols-2">
            {/* Two-Factor Authentication Security Card */}
            <div className="glass-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
                <Shield size={24} color="var(--color-primary)" />
                <h3>Two-Factor Authentication</h3>
              </div>
              <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '24px', lineHeight: '1.5' }}>
                Protect your digital assets by enabling Two-Factor Authentication. Requires entering a dynamic verification code generated from your authenticator app (Google Authenticator, Authy, etc.) during sign-in.
              </p>

              <div style={{ marginBottom: '24px' }}>
                {is2FAEnabled ? (
                  <div style={{ background: 'rgba(255,255,255,0.02)', padding: '16px', borderRadius: '10px', border: '1px solid var(--card-border)' }}>
                    <p style={{ fontSize: '13px', color: 'var(--color-success)', fontWeight: '600', marginBottom: '10px' }}>✓ 2FA is currently active on your account</p>
                    {twoFASetupData && (
                      <div style={{ textAlign: 'center', marginTop: '16px' }}>
                        <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '10px' }}>Scan QR in Authenticator app:</p>
                        <img src={twoFASetupData.qrCodeUrl} alt="2FA Setup QR" style={{ background: '#fff', padding: '10px', borderRadius: '8px', marginBottom: '10px' }} />
                        <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Backup Key: {twoFASetupData.secret}</p>
                      </div>
                    )}
                    <button className="btn btn-danger" style={{ width: '100%', marginTop: '16px' }} onClick={() => handleToggle2FA(false)}>Disable 2FA Security</button>
                  </div>
                ) : (
                  <button className="btn btn-primary" style={{ width: '100%' }} onClick={() => handleToggle2FA(true)}>Setup Authenticator 2FA</button>
                )}
              </div>
            </div>

            {/* Biometrics simulator toggle */}
            <div className="glass-card">
              <h3 style={{ marginBottom: '16px' }}>Biometric Login Options</h3>
              <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '24px', lineHeight: '1.5' }}>
                Simulate Face ID or fingerprint login mechanisms on compatible endpoints. Provides hardware protection bounds.
              </p>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.02)', padding: '16px', borderRadius: '10px', border: '1px solid var(--card-border)' }}>
                <div>
                  <h4 style={{ fontSize: '14px' }}>Local Biometrics Enabled</h4>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Status: {biometricEnabled ? 'Configured' : 'Inactive'}</span>
                </div>
                <button className={`btn ${biometricEnabled ? 'btn-danger' : 'btn-primary'}`} style={{ padding: '8px 16px', fontSize: '13px' }} onClick={() => {
                  setBiometricEnabled(!biometricEnabled);
                  addNotification('Biometrics Updated', biometricEnabled ? 'Face ID / Fingerprint removed' : 'Biometric fingerprint configured successfully.', 'success');
                }}>
                  {biometricEnabled ? 'Revoke Device' : 'Configure TouchID'}
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
