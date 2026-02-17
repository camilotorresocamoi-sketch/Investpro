import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const positionSchema = new mongoose.Schema({
  symbol: { type: String, required: true },
  name: { type: String, required: true },
  quantity: { type: Number, required: true },
  avgPrice: { type: Number, required: true },
  currentPrice: { type: Number, default: 0 },
  category: { type: String, default: 'Stocks' },
  openedAt: { type: Date, default: Date.now }
});

const orderSchema = new mongoose.Schema({
  symbol: { type: String, required: true },
  name: { type: String, required: true },
  type: { type: String, enum: ['buy', 'sell'], required: true },
  quantity: { type: Number, required: true },
  price: { type: Number, required: true },
  total: { type: Number, required: true },
  status: { type: String, enum: ['pending', 'completed', 'cancelled'], default: 'completed' },
  createdAt: { type: Date, default: Date.now }
});

const botSchema = new mongoose.Schema({
  name: { type: String, required: true },
  symbol: { type: String, required: true },
  strategy: { 
    type: String, 
    enum: ['dca', 'grid', 'momentum', 'mean_reversion', 'breakout'],
    required: true 
  },
  status: { type: String, enum: ['running', 'paused', 'stopped'], default: 'stopped' },
  config: {
    amount: { type: Number, default: 100 },
    interval: { type: String, default: '1d' },
    takeProfit: { type: Number, default: 10 },
    stopLoss: { type: Number, default: 5 },
    upperPrice: { type: Number, default: 0 },
    lowerPrice: { type: Number, default: 0 },
    gridLevels: { type: Number, default: 5 }
  },
  trades: [{
    type: { type: String, enum: ['buy', 'sell'] },
    price: Number,
    quantity: Number,
    timestamp: { type: Date, default: Date.now },
    pnl: Number
  }],
  totalPnl: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now }
});

const alertSchema = new mongoose.Schema({
  symbol: { type: String, required: true },
  condition: { type: String, enum: ['above', 'below'], required: true },
  targetPrice: { type: Number, required: true },
  active: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now }
});

const userSchema = new mongoose.Schema({
  email: { 
    type: String, 
    required: true, 
    unique: true,
    lowercase: true,
    trim: true
  },
  password: { 
    type: String, 
    required: true,
    minlength: 6
  },
  name: { 
    type: String, 
    required: true,
    trim: true
  },
  balance: { 
    type: Number, 
    default: 100000 
  },
  positions: [positionSchema],
  orders: [orderSchema],
  bots: [botSchema],
  alerts: [alertSchema],
  watchlist: [{
    symbol: { type: String, required: true },
    name: { type: String, required: true },
    category: { type: String, default: 'Stocks' },
    addedAt: { type: Date, default: Date.now }
  }],
  settings: {
    theme: { type: String, enum: ['light', 'dark', 'system'], default: 'dark' },
    notifications: { type: Boolean, default: true },
    language: { type: String, default: 'es' }
  },
  lastLogin: { type: Date },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

// Hash password before saving
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  
  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Compare password method
userSchema.methods.comparePassword = async function(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// Update timestamp on save
userSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

// Virtual for portfolio value
userSchema.virtual('portfolioValue').get(function() {
  return this.positions.reduce((total, pos) => {
    return total + (pos.quantity * (pos.currentPrice || pos.avgPrice));
  }, 0);
});

// Virtual for total P&L
userSchema.virtual('totalPnl').get(function() {
  return this.positions.reduce((total, pos) => {
    const currentValue = pos.quantity * (pos.currentPrice || pos.avgPrice);
    const investedValue = pos.quantity * pos.avgPrice;
    return total + (currentValue - investedValue);
  }, 0);
});

export const User = mongoose.model('User', userSchema);
