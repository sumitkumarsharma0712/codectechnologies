const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const { sequelize, ScheduledPayment, Wallet, Transaction, User } = require('./db');
const routes = require('./routes');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

app.use(cors());
app.use(express.json());

// Expose io instance to express app context
app.io = io;

app.use('/api', routes);

// WebSocket Setup
io.on('connection', (socket) => {
  // Client joins room based on their userId
  socket.on('join', (userId) => {
    socket.join(userId);
    // console.log(`User ${userId} joined their notification channel.`);
  });

  socket.on('disconnect', () => {
    // console.log('Client disconnected from WebSockets');
  });
});

// Scheduled Payments Executable Runner (Simulated Cron daemon)
// Scans database for scheduled payments that are due
async function runPaymentScheduler() {
  try {
    const now = new Date();
    const pendingPayments = await ScheduledPayment.findAll({
      where: {
        status: 'active',
        nextRunDate: {
          [sequelize.Sequelize.Op.lte]: now,
        },
      },
    });

    for (const payment of pendingPayments) {
      const user = await User.findByPk(payment.userId);
      const recipient = await User.findOne({ where: { email: payment.recipientEmail } });

      if (!recipient) {
        payment.status = 'completed'; // or failed
        await payment.save();
        continue;
      }

      const senderWallet = await Wallet.findOne({ where: { userId: user.id, currency: payment.currency } });
      const receiverWallet = await Wallet.findOne({ where: { userId: recipient.id, currency: payment.currency } });

      if (senderWallet && receiverWallet && senderWallet.balance >= payment.amount) {
        // Perform transfer
        senderWallet.balance -= payment.amount;
        receiverWallet.balance += payment.amount;

        await senderWallet.save();
        await receiverWallet.save();

        // Log transaction
        await Transaction.create({
          senderWalletId: senderWallet.id,
          receiverWalletId: receiverWallet.id,
          senderName: user.name,
          receiverName: recipient.name,
          amount: payment.amount,
          currency: payment.currency,
          type: 'scheduled',
          category: payment.category || 'Bills',
          status: 'completed',
        });

        // Trigger real-time notifications
        io.to(user.id).emit('notification', {
          title: 'Auto-Pay Executed',
          body: `Successfully sent ${payment.amount} ${payment.currency} to ${recipient.name} (Scheduled)`,
          type: 'scheduled',
        });
        io.to(recipient.id).emit('notification', {
          title: 'Payment Received (Auto-Pay)',
          body: `Received ${payment.amount} ${payment.currency} from ${user.name} via Auto-Pay`,
          type: 'scheduled',
        });
        io.to(user.id).emit('balance-update', {
          walletId: senderWallet.id,
          balance: senderWallet.balance,
        });
        io.to(recipient.id).emit('balance-update', {
          walletId: receiverWallet.id,
          balance: receiverWallet.balance,
        });
      } else {
        // Failed scheduled payment due to low balance
        await Transaction.create({
          senderWalletId: senderWallet ? senderWallet.id : null,
          receiverWalletId: receiverWallet ? receiverWallet.id : null,
          senderName: user.name,
          receiverName: recipient.name,
          amount: payment.amount,
          currency: payment.currency,
          type: 'scheduled',
          category: payment.category || 'Bills',
          status: 'failed',
        });

        io.to(user.id).emit('notification', {
          title: 'Auto-Pay Failed',
          body: `Insufficient funds to transfer ${payment.amount} ${payment.currency} to ${recipient.name}`,
          type: 'scheduled',
        });
      }

      // Update nextRunDate based on frequency
      let nextRun = new Date(payment.nextRunDate);
      if (payment.frequency === 'daily') {
        nextRun.setDate(nextRun.getDate() + 1);
      } else if (payment.frequency === 'weekly') {
        nextRun.setDate(nextRun.getDate() + 7);
      } else if (payment.frequency === 'monthly') {
        nextRun.setMonth(nextRun.getMonth() + 1);
      }
      payment.nextRunDate = nextRun;
      await payment.save();
    }
  } catch (err) {
    console.error('Error running scheduler daemon: ', err);
  }
}

// Start Scheduler runner check interval (e.g. every 10 seconds for demo responsive sync)
setInterval(runPaymentScheduler, 10000);

const PORT = process.env.PORT || 5000;
sequelize.sync().then(() => {
  server.listen(PORT, () => {
    console.log(`Secure Wallet backend running on port ${PORT}`);
  });
});
