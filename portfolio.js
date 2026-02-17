import express from 'express';
import { User } from '../models/User.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

// Get portfolio summary
router.get('/summary', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    
    const portfolioValue = user.positions.reduce((total, pos) => {
      return total + (pos.quantity * (pos.currentPrice || pos.avgPrice));
    }, 0);
    
    const totalPnl = user.positions.reduce((total, pos) => {
      const currentValue = pos.quantity * (pos.currentPrice || pos.avgPrice);
      const investedValue = pos.quantity * pos.avgPrice;
      return total + (currentValue - investedValue);
    }, 0);
    
    const totalPnlPercent = portfolioValue > 0 
      ? (totalPnl / (portfolioValue - totalPnl)) * 100 
      : 0;
    
    res.json({
      balance: user.balance,
      portfolioValue,
      totalValue: user.balance + portfolioValue,
      totalPnl,
      totalPnlPercent,
      positionCount: user.positions.length,
      openOrders: user.orders.filter(o => o.status === 'pending').length
    });
  } catch (error) {
    console.error('[Portfolio] Summary error:', error);
    res.status(500).json({ error: 'Failed to get portfolio summary' });
  }
});

// Get all positions
router.get('/positions', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    res.json({ positions: user.positions });
  } catch (error) {
    console.error('[Portfolio] Positions error:', error);
    res.status(500).json({ error: 'Failed to get positions' });
  }
});

// Add/update position
router.post('/positions', authMiddleware, async (req, res) => {
  try {
    const { symbol, name, quantity, avgPrice, category, currentPrice } = req.body;
    
    if (!symbol || !quantity || !avgPrice) {
      return res.status(400).json({ error: 'Symbol, quantity and avgPrice required' });
    }
    
    const user = await User.findById(req.userId);
    
    // Check if position exists
    const existingIndex = user.positions.findIndex(p => p.symbol === symbol);
    
    if (existingIndex >= 0) {
      // Update existing position
      const existing = user.positions[existingIndex];
      const totalQty = existing.quantity + quantity;
      const totalCost = (existing.quantity * existing.avgPrice) + (quantity * avgPrice);
      existing.avgPrice = totalCost / totalQty;
      existing.quantity = totalQty;
      if (currentPrice) existing.currentPrice = currentPrice;
    } else {
      // Add new position
      user.positions.push({
        symbol,
        name: name || symbol,
        quantity,
        avgPrice,
        currentPrice: currentPrice || avgPrice,
        category: category || 'Stocks'
      });
    }
    
    await user.save();
    
    console.log(`[Portfolio] Position updated for ${req.user.email}: ${symbol}`);
    
    res.json({
      message: 'Position updated',
      positions: user.positions
    });
  } catch (error) {
    console.error('[Portfolio] Add position error:', error);
    res.status(500).json({ error: 'Failed to add position' });
  }
});

// Update position price
router.patch('/positions/:symbol/price', authMiddleware, async (req, res) => {
  try {
    const { symbol } = req.params;
    const { currentPrice } = req.body;
    
    const user = await User.findById(req.userId);
    
    const position = user.positions.find(p => p.symbol === symbol);
    if (!position) {
      return res.status(404).json({ error: 'Position not found' });
    }
    
    position.currentPrice = currentPrice;
    await user.save();
    
    res.json({ message: 'Price updated', position });
  } catch (error) {
    console.error('[Portfolio] Update price error:', error);
    res.status(500).json({ error: 'Failed to update price' });
  }
});

// Close position
router.delete('/positions/:symbol', authMiddleware, async (req, res) => {
  try {
    const { symbol } = req.params;
    
    const user = await User.findById(req.userId);
    user.positions = user.positions.filter(p => p.symbol !== symbol);
    await user.save();
    
    console.log(`[Portfolio] Position closed for ${req.user.email}: ${symbol}`);
    
    res.json({ message: 'Position closed', positions: user.positions });
  } catch (error) {
    console.error('[Portfolio] Close position error:', error);
    res.status(500).json({ error: 'Failed to close position' });
  }
});

// Get all orders
router.get('/orders', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    res.json({ orders: user.orders.sort((a, b) => b.createdAt - a.createdAt) });
  } catch (error) {
    console.error('[Portfolio] Orders error:', error);
    res.status(500).json({ error: 'Failed to get orders' });
  }
});

// Create order
router.post('/orders', authMiddleware, async (req, res) => {
  try {
    const { symbol, name, type, quantity, price, total, status } = req.body;
    
    if (!symbol || !type || !quantity || !price) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    
    const user = await User.findById(req.userId);
    
    // Check balance for buy orders
    if (type === 'buy' && total > user.balance) {
      return res.status(400).json({ error: 'Insufficient balance' });
    }
    
    // Create order
    const order = {
      symbol,
      name: name || symbol,
      type,
      quantity,
      price,
      total: total || quantity * price,
      status: status || 'completed'
    };
    
    user.orders.push(order);
    
    // Update balance
    if (type === 'buy') {
      user.balance -= total || quantity * price;
    } else {
      user.balance += total || quantity * price;
    }
    
    // Update position
    if (status === 'completed' || !status) {
      const existingIndex = user.positions.findIndex(p => p.symbol === symbol);
      
      if (type === 'buy') {
        if (existingIndex >= 0) {
          const existing = user.positions[existingIndex];
          const totalQty = existing.quantity + quantity;
          const totalCost = (existing.quantity * existing.avgPrice) + (quantity * price);
          existing.avgPrice = totalCost / totalQty;
          existing.quantity = totalQty;
        } else {
          user.positions.push({
            symbol,
            name: name || symbol,
            quantity,
            avgPrice: price,
            currentPrice: price,
            category: 'Stocks'
          });
        }
      } else if (type === 'sell') {
        if (existingIndex >= 0) {
          const existing = user.positions[existingIndex];
          existing.quantity -= quantity;
          if (existing.quantity <= 0) {
            user.positions.splice(existingIndex, 1);
          }
        }
      }
    }
    
    await user.save();
    
    console.log(`[Portfolio] Order created for ${req.user.email}: ${type} ${quantity} ${symbol}`);
    
    res.status(201).json({
      message: 'Order created',
      order: user.orders[user.orders.length - 1],
      balance: user.balance,
      positions: user.positions
    });
  } catch (error) {
    console.error('[Portfolio] Create order error:', error);
    res.status(500).json({ error: 'Failed to create order' });
  }
});

// Update balance
router.patch('/balance', authMiddleware, async (req, res) => {
  try {
    const { amount, operation } = req.body;
    
    const user = await User.findById(req.userId);
    
    if (operation === 'add') {
      user.balance += amount;
    } else if (operation === 'subtract') {
      if (user.balance < amount) {
        return res.status(400).json({ error: 'Insufficient balance' });
      }
      user.balance -= amount;
    } else if (operation === 'set') {
      user.balance = amount;
    }
    
    await user.save();
    
    res.json({ message: 'Balance updated', balance: user.balance });
  } catch (error) {
    console.error('[Portfolio] Balance update error:', error);
    res.status(500).json({ error: 'Failed to update balance' });
  }
});

export default router;
