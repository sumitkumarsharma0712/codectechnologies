const { Transaction, Wallet, User } = require('./db');
const { Op } = require('sequelize');

// Mock Exchange rates to normalize check to USD
const EXCHANGE_RATES = {
  USD: 1.0,
  EUR: 0.92,
  INR: 83.5,
};

function convertToUSD(amount, currency) {
  const rate = EXCHANGE_RATES[currency] || 1.0;
  return amount / rate;
}

/**
 * AI-driven (Simulated ML Rule Engine) fraud analysis
 * Evaluates risk level and flags suspicious transactions.
 */
async function analyzeTransaction(senderWallet, receiverWallet, amount, currency, metadata = {}) {
  const amountInUSD = convertToUSD(amount, currency);
  const reasons = [];
  let riskScore = 0; // 0 to 100

  // Rule 1: High value single transaction (> $5000 USD is high risk)
  if (amountInUSD >= 5000) {
    riskScore += 40;
    reasons.push('High value transaction threshold exceeded ($5000+ USD value)');
  } else if (amountInUSD >= 1000) {
    riskScore += 15;
    reasons.push('Elevated transaction amount ($1000+ USD value)');
  }

  // Rule 2: Account Velocity check (too many transactions in short time)
  const oneMinuteAgo = new Date(Date.now() - 60 * 1000);
  const recentTxCount = await Transaction.count({
    where: {
      senderWalletId: senderWallet.id,
      createdAt: {
        [Op.gt]: oneMinuteAgo,
      },
    },
  });

  if (recentTxCount >= 3) {
    riskScore += 50;
    reasons.push(`High transaction velocity: ${recentTxCount + 1} transactions attempted within 1 minute`);
  }

  // Rule 3: Geo-velocity anomaly check
  // Simulate geo IP locations
  if (metadata.ipCountry && senderWallet.user && senderWallet.user.lastCountry) {
    if (metadata.ipCountry !== senderWallet.user.lastCountry) {
      riskScore += 30;
      reasons.push(`Geographic anomaly: Location mismatch (${metadata.ipCountry} vs last login ${senderWallet.user.lastCountry})`);
    }
  }

  // Rule 4: Suspicious/Blacklisted Recipient email check
  if (receiverWallet && receiverWallet.user) {
    const blacklistedDomains = ['scammer.com', 'fraudster.net', 'burnermail.io'];
    const domain = receiverWallet.user.email.split('@')[1];
    if (blacklistedDomains.includes(domain)) {
      riskScore += 60;
      reasons.push(`Blacklisted email domain matching receiver: ${domain}`);
    }
  }

  const isSuspicious = riskScore >= 50;

  return {
    isSuspicious,
    riskScore,
    reason: reasons.join('; ') || 'Normal transaction activity',
  };
}

module.exports = {
  analyzeTransaction,
  EXCHANGE_RATES,
};
