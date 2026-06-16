const { Sequelize, DataTypes } = require('sequelize');
const path = require('path');

const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: path.join(__dirname, 'database.sqlite'),
  logging: false, // Set to console.log to see SQL queries
});

// User model
const User = sequelize.define('User', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  email: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
  },
  passwordHash: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  twoFactorSecret: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  isTwoFactorEnabled: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  rewardPoints: {
    type: DataTypes.INTEGER,
    defaultValue: 100, // starting welcome reward points
  },
  savingsStreak: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
});

// Wallet model
const Wallet = sequelize.define('Wallet', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  currency: {
    type: DataTypes.STRING(3), // INR, USD, EUR
    allowNull: false,
    defaultValue: 'USD',
  },
  balance: {
    type: DataTypes.DOUBLE,
    allowNull: false,
    defaultValue: 1000.0, // starting balance for testing
  },
});

// Transaction model
const Transaction = sequelize.define('Transaction', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  senderWalletId: {
    type: DataTypes.UUID,
    allowNull: true, // Null for deposit/refund or merchant simulated incoming
  },
  receiverWalletId: {
    type: DataTypes.UUID,
    allowNull: true, // Null for withdraw
  },
  senderName: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  receiverName: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  amount: {
    type: DataTypes.DOUBLE,
    allowNull: false,
  },
  currency: {
    type: DataTypes.STRING(3),
    allowNull: false,
  },
  convertedAmount: {
    type: DataTypes.DOUBLE,
    allowNull: true, // Amount in sender's local currency if conversion occurred
  },
  type: {
    type: DataTypes.ENUM('transfer', 'deposit', 'withdrawal', 'scheduled', 'merchant'),
    allowNull: false,
  },
  category: {
    type: DataTypes.STRING, // Food, Shopping, Bills, Investment, Entertainment, Transfer, etc.
    allowNull: false,
    defaultValue: 'Transfer',
  },
  status: {
    type: DataTypes.ENUM('pending', 'completed', 'failed', 'flagged'),
    allowNull: false,
    defaultValue: 'completed',
  },
  isSuspicious: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  suspiciousReason: {
    type: DataTypes.STRING,
    allowNull: true,
  },
});

// ScheduledPayment model
const ScheduledPayment = sequelize.define('ScheduledPayment', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  recipientEmail: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  amount: {
    type: DataTypes.DOUBLE,
    allowNull: false,
  },
  currency: {
    type: DataTypes.STRING(3),
    allowNull: false,
  },
  category: {
    type: DataTypes.STRING,
    defaultValue: 'Bills',
  },
  frequency: {
    type: DataTypes.ENUM('daily', 'weekly', 'monthly'),
    allowNull: false,
  },
  nextRunDate: {
    type: DataTypes.DATE,
    allowNull: false,
  },
  status: {
    type: DataTypes.ENUM('active', 'paused', 'completed'),
    defaultValue: 'active',
  },
});

// MerchantKey model
const MerchantKey = sequelize.define('MerchantKey', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  merchantName: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  apiKey: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
  },
  status: {
    type: DataTypes.ENUM('active', 'revoked'),
    defaultValue: 'active',
  },
});

// Setup relationships
User.hasMany(Wallet, { foreignKey: 'userId', as: 'wallets' });
Wallet.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasMany(ScheduledPayment, { foreignKey: 'userId', as: 'scheduledPayments' });
ScheduledPayment.belongsTo(User, { foreignKey: 'userId' });

User.hasMany(MerchantKey, { foreignKey: 'userId', as: 'merchantKeys' });
MerchantKey.belongsTo(User, { foreignKey: 'userId' });

module.exports = {
  sequelize,
  User,
  Wallet,
  Transaction,
  ScheduledPayment,
  MerchantKey,
};
