import express from 'express';
import { User } from '../models/User.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

// Get watchlist
router.get('/', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    res.json({ watchlist: user.watchlist });
  } catch (error) {
    console.error('[Watchlist] Get error:', error);
    res.status(500).json({ error: 'Failed to get watchlist' });
  }
});

// Add to watchlist
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { symbol, name, category } = req.body;
    
    if (!symbol) {
      return res.status(400).json({ error: 'Symbol required' });
    }
    
    const user = await User.findById(req.userId);
    
    // Check if already exists
    if (user.watchlist.find(w => w.symbol === symbol)) {
      return res.status(409).json({ error: 'Symbol already in watchlist' });
    }
    
    user.watchlist.push({
      symbol: symbol.toUpperCase(),
      name: name || symbol,
      category: category || 'Stocks'
    });
    
    await user.save();
    
    console.log(`[Watchlist] Added for ${req.user.email}: ${symbol}`);
    
    res.status(201).json({
      message: 'Added to watchlist',
      watchlist: user.watchlist
    });
  } catch (error) {
    console.error('[Watchlist] Add error:', error);
    res.status(500).json({ error: 'Failed to add to watchlist' });
  }
});

// Remove from watchlist
router.delete('/:symbol', authMiddleware, async (req, res) => {
  try {
    const { symbol } = req.params;
    
    const user = await User.findById(req.userId);
    user.watchlist = user.watchlist.filter(w => w.symbol !== symbol);
    await user.save();
    
    console.log(`[Watchlist] Removed for ${req.user.email}: ${symbol}`);
    
    res.json({ message: 'Removed from watchlist', watchlist: user.watchlist });
  } catch (error) {
    console.error('[Watchlist] Remove error:', error);
    res.status(500).json({ error: 'Failed to remove from watchlist' });
  }
});

// Get alerts
router.get('/alerts', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    res.json({ alerts: user.alerts.filter(a => a.active) });
  } catch (error) {
    console.error('[Alerts] Get error:', error);
    res.status(500).json({ error: 'Failed to get alerts' });
  }
});

// Create alert
router.post('/alerts', authMiddleware, async (req, res) => {
  try {
    const { symbol, condition, targetPrice } = req.body;
    
    if (!symbol || !condition || !targetPrice) {
      return res.status(400).json({ error: 'Symbol, condition and targetPrice required' });
    }
    
    const user = await User.findById(req.userId);
    
    user.alerts.push({
      symbol: symbol.toUpperCase(),
      condition,
      targetPrice,
      active: true
    });
    
    await user.save();
    
    console.log(`[Alerts] Created for ${req.user.email}: ${symbol} ${condition} $${targetPrice}`);
    
    res.status(201).json({
      message: 'Alert created',
      alerts: user.alerts.filter(a => a.active)
    });
  } catch (error) {
    console.error('[Alerts] Create error:', error);
    res.status(500).json({ error: 'Failed to create alert' });
  }
});

// Delete alert
router.delete('/alerts/:alertId', authMiddleware, async (req, res) => {
  try {
    const { alertId } = req.params;
    
    const user = await User.findById(req.userId);
    const alert = user.alerts.id(alertId);
    
    if (alert) {
      alert.active = false;
      await user.save();
    }
    
    res.json({ message: 'Alert deleted', alerts: user.alerts.filter(a => a.active) });
  } catch (error) {
    console.error('[Alerts] Delete error:', error);
    res.status(500).json({ error: 'Failed to delete alert' });
  }
});

export default router;
