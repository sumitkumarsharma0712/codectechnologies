const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const crypto = require('crypto');
const { User, Wallet, Transaction, ScheduledPayment, MerchantKey } = require('./db');
const { analyzeTransaction, EXCHANGE_RATES } = require('./fraudEngine');

const router = express.Router();
const JWT_SECRET = 'super-secret-wallet-key-12345';

// Helper: JWT verification middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Access token required' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid or expired token' });
    req.user = user;
    next();
  });
};

// --- AUTHENTICATION ---

// Register
router.post('/auth/register', async (req, res) => {
  try {
    const { name, email, password, defaultCurrency } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }

    const existingUser = await User.findOne({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email,
      passwordHash,
      rewardPoints: 100, // Welcome points
      savingsStreak: 1,
    });

    // Create default currency wallet and secondary wallets for multi-currency support
    const currencies = ['USD', 'EUR', 'INR'];
    const chosenDefault = currencies.includes(defaultCurrency) ? defaultCurrency : 'USD';

    for (const cur of currencies) {
      await Wallet.create({
        userId: user.id,
        currency: cur,
        balance: cur === chosenDefault ? 2000.0 : 100.0, // Give some starting balance for testing
      });
    }

    res.status(201).json({ message: 'User registered successfully. Welcome bonus applied.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Login
router.post('/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ where: { email } });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(400).json({ error: 'Invalid email or password' });
    }

    // Save location for simulated IP/Geo checks
    const countries = ['US', 'IN', 'FR', 'DE', 'GB'];
    user.lastCountry = countries[Math.floor(Math.random() * countries.length)];
    await user.save();

    if (user.isTwoFactorEnabled) {
      return res.json({
        twoFactorRequired: true,
        tempToken: jwt.sign({ userId: user.id, partial: true }, JWT_SECRET, { expiresIn: '5m' }),
      });
    }

    const token = jwt.sign({ userId: user.id, email: user.email }, JWT_SECRET, { expiresIn: '24h' });
    res.json({ token, user: { id: user.id, name: user.name, email: user.email } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Verify 2FA
router.post('/auth/verify-2fa', async (req, res) => {
  try {
    const { tempToken, code } = req.body;
    const decoded = jwt.verify(tempToken, JWT_SECRET);
    if (!decoded.partial) return res.status(400).json({ error: 'Invalid login state' });

    const user = await User.findByPk(decoded.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    // Mock 2FA code verification (expects '123456' for simulated simplicity or matching last 6 characters of secret)
    const isValid = code === '123456' || code === user.twoFactorSecret.substring(0, 6);
    if (!isValid) return res.status(400).json({ error: 'Invalid verification OTP' });

    const token = jwt.sign({ userId: user.id, email: user.email }, JWT_SECRET, { expiresIn: '24h' });
    res.json({ token, user: { id: user.id, name: user.name, email: user.email } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Enable/Disable 2FA Setup
router.post('/auth/setup-2fa', authenticateToken, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const { enable } = req.body;
    if (enable) {
      const secret = crypto.randomBytes(10).toString('hex').toUpperCase();
      user.twoFactorSecret = secret;
      user.isTwoFactorEnabled = true;
      await user.save();
      return res.json({
        enabled: true,
        secret,
        qrCodeUrl: `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=otpauth://totp/FinTechWallet:${user.email}?secret=${secret}&issuer=FinTechWallet`,
      });
    } else {
      user.isTwoFactorEnabled = false;
      user.twoFactorSecret = null;
      await user.save();
      return res.json({ enabled: false });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- WALLET OPERATIONS ---

// Get Wallets & Balance
router.get('/wallet/balances', authenticateToken, async (req, res) => {
  try {
    const wallets = await Wallet.findAll({ where: { userId: req.user.userId } });
    res.json(wallets);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get Wallet Transactions
router.get('/wallet/transactions', authenticateToken, async (req, res) => {
  try {
    const wallets = await Wallet.findAll({ where: { userId: req.user.userId } });
    const walletIds = wallets.map((w) => w.id);

    const transactions = await Transaction.findAll({
      where: {
        [Op.or]: [
          { senderWalletId: { [Op.in]: walletIds } },
          { receiverWalletId: { [Op.in]: walletIds } },
        ],
      },
      order: [['createdAt', 'DESC']],
      limit: 50,
    });
    res.json(transactions);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Convert currency inside own wallets
router.post('/wallet/convert', authenticateToken, async (req, res) => {
  try {
    const { fromCurrency, toCurrency, amount } = req.body;
    if (!fromCurrency || !toCurrency || !amount || amount <= 0) {
      return res.status(400).json({ error: 'Invalid conversion params' });
    }

    const fromWallet = await Wallet.findOne({ where: { userId: req.user.userId, currency: fromCurrency } });
    const toWallet = await Wallet.findOne({ where: { userId: req.user.userId, currency: toCurrency } });

    if (!fromWallet || !toWallet) {
      return res.status(404).json({ error: 'Source or destination wallet not found' });
    }

    if (fromWallet.balance < amount) {
      return res.status(400).json({ error: 'Insufficient funds' });
    }

    // Convert
    const rateFrom = EXCHANGE_RATES[fromCurrency];
    const rateTo = EXCHANGE_RATES[toCurrency];
    const amountInUSD = amount / rateFrom;
    const convertedAmount = amountInUSD * rateTo;

    fromWallet.balance -= amount;
    toWallet.balance += convertedAmount;

    await fromWallet.save();
    await toWallet.save();

    // Log internally as transaction
    await Transaction.create({
      senderWalletId: fromWallet.id,
      receiverWalletId: toWallet.id,
      senderName: 'Self-Exchange',
      receiverName: 'Self-Exchange',
      amount: amount,
      currency: fromCurrency,
      convertedAmount: convertedAmount,
      type: 'transfer',
      category: 'Investment',
      status: 'completed',
    });

    res.json({
      message: 'Currency converted successfully',
      fromBalance: fromWallet.balance,
      toBalance: toWallet.balance,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- PEER-TO-PEER TRANSFER ---
router.post('/wallet/transfer', authenticateToken, async (req, res) => {
  try {
    const { recipientEmail, amount, currency, category, ipCountry, forceComplete } = req.body;
    if (!recipientEmail || !amount || !currency || amount <= 0) {
      return res.status(400).json({ error: 'Missing transfer parameters' });
    }

    const sender = await User.findByPk(req.user.userId);
    const senderWallet = await Wallet.findOne({ where: { userId: sender.id, currency } });
    if (!senderWallet) {
      return res.status(400).json({ error: `You do not have a wallet for ${currency}` });
    }

    if (senderWallet.balance < amount) {
      return res.status(400).json({ error: 'Insufficient balance' });
    }

    const receiver = await User.findOne({ where: { email: recipientEmail } });
    if (!receiver) {
      return res.status(404).json({ error: 'Recipient email not registered' });
    }

    if (receiver.id === sender.id) {
      return res.status(400).json({ error: 'Cannot transfer to yourself' });
    }

    const receiverWallet = await Wallet.findOne({ where: { userId: receiver.id, currency } });
    if (!receiverWallet) {
      return res.status(400).json({ error: `Recipient does not hold a wallet for ${currency}` });
    }

    // Run Fraud Engine Check
    const fraudCheck = await analyzeTransaction(senderWallet, receiverWallet, amount, currency, {
      ipCountry: ipCountry || sender.lastCountry,
    });

    if (fraudCheck.isSuspicious && !forceComplete) {
      // Create transaction in pending/flagged status
      const flagTx = await Transaction.create({
        senderWalletId: senderWallet.id,
        receiverWalletId: receiverWallet.id,
        senderName: sender.name,
        receiverName: receiver.name,
        amount,
        currency,
        type: 'transfer',
        category: category || 'Transfer',
        status: 'flagged',
        isSuspicious: true,
        suspiciousReason: fraudCheck.reason,
      });

      // Broadcast warning to WebSockets if available
      if (req.app.io) {
        req.app.io.to(sender.id).emit('fraud-alert', {
          transactionId: flagTx.id,
          reason: fraudCheck.reason,
          riskScore: fraudCheck.riskScore,
        });
      }

      return res.status(202).json({
        warning: 'Transaction flagged as highly suspicious by AI Fraud Detection.',
        reason: fraudCheck.reason,
        riskScore: fraudCheck.riskScore,
        transactionId: flagTx.id,
        requiresOverride: true,
      });
    }

    // Process Transaction
    senderWallet.balance -= amount;
    receiverWallet.balance += amount;

    await senderWallet.save();
    await receiverWallet.save();

    const tx = await Transaction.create({
      senderWalletId: senderWallet.id,
      receiverWalletId: receiverWallet.id,
      senderName: sender.name,
      receiverName: receiver.name,
      amount,
      currency,
      type: 'transfer',
      category: category || 'Transfer',
      status: 'completed',
      isSuspicious: fraudCheck.isSuspicious,
      suspiciousReason: fraudCheck.reason,
    });

    // Gamification points allocation
    sender.rewardPoints += 15; // 15 points per transfer
    sender.savingsStreak += 1; // Increase saving streak
    await sender.save();

    // Trigger push notification update via WS to receiver
    if (req.app.io) {
      req.app.io.to(receiver.id).emit('notification', {
        title: 'Payment Received',
        body: `You received ${amount} ${currency} from ${sender.name}`,
        type: 'transfer',
      });
      req.app.io.to(sender.id).emit('balance-update', {
        walletId: senderWallet.id,
        balance: senderWallet.balance,
      });
      req.app.io.to(receiver.id).emit('balance-update', {
        walletId: receiverWallet.id,
        balance: receiverWallet.balance,
      });
    }

    res.json({
      message: 'Transfer completed successfully',
      transaction: tx,
      rewardPoints: sender.rewardPoints,
      savingsStreak: sender.savingsStreak,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Force complete suspicious transaction
router.post('/wallet/transfer/override', authenticateToken, async (req, res) => {
  try {
    const { transactionId } = req.body;
    const tx = await Transaction.findByPk(transactionId);
    if (!tx || tx.status !== 'flagged') {
      return res.status(404).json({ error: 'Transaction not eligible for override' });
    }

    const senderWallet = await Wallet.findByPk(tx.senderWalletId);
    const receiverWallet = await Wallet.findByPk(tx.receiverWalletId);

    if (senderWallet.balance < tx.amount) {
      tx.status = 'failed';
      await tx.save();
      return res.status(400).json({ error: 'Insufficient funds at actual check' });
    }

    // Complete transaction
    senderWallet.balance -= tx.amount;
    receiverWallet.balance += tx.amount;

    await senderWallet.save();
    await receiverWallet.save();

    tx.status = 'completed';
    await tx.save();

    const sender = await User.findByPk(senderWallet.userId);
    const receiver = await User.findByPk(receiverWallet.userId);

    if (req.app.io) {
      req.app.io.to(receiver.id).emit('notification', {
        title: 'Payment Received (Secured)',
        body: `You received ${tx.amount} ${tx.currency} from ${sender.name}`,
        type: 'transfer',
      });
    }

    res.json({
      message: 'Transaction authorized and completed',
      transaction: tx,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- PAYMENT SCHEDULER ---

// View Schedule
router.get('/scheduler', authenticateToken, async (req, res) => {
  try {
    const schedules = await ScheduledPayment.findAll({ where: { userId: req.user.userId } });
    res.json(schedules);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create Schedule
router.post('/scheduler', authenticateToken, async (req, res) => {
  try {
    const { recipientEmail, amount, currency, category, frequency, nextRunDate } = req.body;
    if (!recipientEmail || !amount || !currency || !frequency || !nextRunDate) {
      return res.status(400).json({ error: 'Missing schedule settings' });
    }

    const schedule = await ScheduledPayment.create({
      userId: req.user.userId,
      recipientEmail,
      amount,
      currency,
      category: category || 'Bills',
      frequency,
      nextRunDate: new Date(nextRunDate),
      status: 'active',
    });

    res.status(201).json(schedule);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete Schedule
router.delete('/scheduler/:id', authenticateToken, async (req, res) => {
  try {
    const schedule = await ScheduledPayment.findOne({ where: { id: req.params.id, userId: req.user.userId } });
    if (!schedule) return res.status(404).json({ error: 'Scheduled payment not found' });
    await schedule.destroy();
    res.json({ message: 'Scheduled payment deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- ANALYTICS ---
router.get('/analytics/spending', authenticateToken, async (req, res) => {
  try {
    const wallets = await Wallet.findAll({ where: { userId: req.user.userId } });
    const walletIds = wallets.map((w) => w.id);

    // Get all completed outgoings
    const outgoings = await Transaction.findAll({
      where: {
        senderWalletId: { [Op.in]: walletIds },
        status: 'completed',
        // Exclude self exchanges for correct spending calculation
        senderName: { [Op.ne]: 'Self-Exchange' },
      },
    });

    // Group by category, normalize to USD
    const categoryTotals = {};
    let totalSpentUSD = 0;

    outgoings.forEach((tx) => {
      const amtUSD = tx.amount / (EXCHANGE_RATES[tx.currency] || 1.0);
      const category = tx.category || 'Other';
      categoryTotals[category] = (categoryTotals[category] || 0) + amtUSD;
      totalSpentUSD += amtUSD;
    });

    // Monthly breakdown simulation
    const monthlySpending = {
      Jan: 120, Feb: 180, Mar: 250, Apr: 190, May: 310, Jun: totalSpentUSD,
    };

    res.json({
      categoryTotals,
      totalSpentUSD,
      monthlySpending,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- GAMIFICATION / REWARDS ---
router.get('/gamification/status', authenticateToken, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.userId, {
      attributes: ['rewardPoints', 'savingsStreak'],
    });

    // Mock savings challenge completion
    const challenges = [
      { id: '1', title: 'Start Saver', description: 'Complete a currency exchange to save.', reward: 50, done: true },
      { id: '2', title: 'Active Sender', description: 'Conduct 3 P2P transfers.', reward: 100, done: false },
      { id: '3', title: 'Anomaly Free', description: 'Maintain clear transaction record with zero fraud flags for a week.', reward: 200, done: true },
    ];

    res.json({
      rewardPoints: user.rewardPoints,
      savingsStreak: user.savingsStreak,
      challenges,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- MERCHANT API KEY & PAYMENTS ---

// Get API keys
router.get('/merchant/keys', authenticateToken, async (req, res) => {
  try {
    const keys = await MerchantKey.findAll({ where: { userId: req.user.userId } });
    res.json(keys);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Generate API key
router.post('/merchant/keys', authenticateToken, async (req, res) => {
  try {
    const { merchantName } = req.body;
    if (!merchantName) return res.status(400).json({ error: 'Merchant name required' });

    const key = crypto.randomBytes(24).toString('hex');
    const merchantKey = await MerchantKey.create({
      userId: req.user.userId,
      merchantName,
      apiKey: `pk_live_${key}`,
    });
    res.status(201).json(merchantKey);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Merchant Pay API (External payment validation)
router.post('/merchant/checkout', async (req, res) => {
  try {
    const authHeader = req.headers['authorization'];
    const apiKey = authHeader && authHeader.split(' ')[1];
    if (!apiKey) return res.status(401).json({ error: 'Merchant API Key required' });

    const keyRecord = await MerchantKey.findOne({ where: { apiKey, status: 'active' } });
    if (!keyRecord) return res.status(403).json({ error: 'Invalid or revoked Merchant API Key' });

    const { customerEmail, amount, currency, orderId } = req.body;
    const customer = await User.findOne({ where: { email: customerEmail } });
    if (!customer) return res.status(404).json({ error: 'Customer not found' });

    const wallet = await Wallet.findOne({ where: { userId: customer.id, currency } });
    if (!wallet || wallet.balance < amount) {
      return res.status(400).json({ error: 'Insufficient wallet balance for merchant checkout' });
    }

    // Process payment
    wallet.balance -= amount;
    await wallet.save();

    // Find merchant's wallet to receive payment
    const merchantWallet = await Wallet.findOne({ where: { userId: keyRecord.userId, currency } });
    if (merchantWallet) {
      merchantWallet.balance += amount;
      await merchantWallet.save();
    }

    const tx = await Transaction.create({
      senderWalletId: wallet.id,
      receiverWalletId: merchantWallet ? merchantWallet.id : null,
      senderName: customer.name,
      receiverName: keyRecord.merchantName,
      amount,
      currency,
      type: 'merchant',
      category: 'Shopping',
      status: 'completed',
    });

    res.json({
      success: true,
      transactionId: tx.id,
      message: `Checkout successful. ${amount} ${currency} paid to ${keyRecord.merchantName}`,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
