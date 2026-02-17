import express from 'express';
import { User } from '../models/User.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

// Get all bots
router.get('/', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    res.json({ bots: user.bots });
  } catch (error) {
    console.error('[Bots] Get bots error:', error);
    res.status(500).json({ error: 'Failed to get bots' });
  }
});

// Create bot
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { name, symbol, strategy, config } = req.body;
    
    if (!name || !symbol || !strategy) {
      return res.status(400).json({ error: 'Name, symbol and strategy required' });
    }
    
    const user = await User.findById(req.userId);
    
    const bot = {
      name,
      symbol: symbol.toUpperCase(),
      strategy,
      status: 'stopped',
      config: config || {},
      trades: [],
      totalPnl: 0
    };
    
    user.bots.push(bot);
    await user.save();
    
    console.log(`[Bots] Bot created for ${req.user.email}: ${name}`);
    
    res.status(201).json({
      message: 'Bot created',
      bot: user.bots[user.bots.length - 1]
    });
  } catch (error) {
    console.error('[Bots] Create bot error:', error);
    res.status(500).json({ error: 'Failed to create bot' });
  }
});

// Update bot
router.patch('/:botId', authMiddleware, async (req, res) => {
  try {
    const { botId } = req.params;
    const updates = req.body;
    
    const user = await User.findById(req.userId);
    
    const bot = user.bots.id(botId);
    if (!bot) {
      return res.status(404).json({ error: 'Bot not found' });
    }
    
    // Update allowed fields
    if (updates.name) bot.name = updates.name;
    if (updates.config) bot.config = { ...bot.config, ...updates.config };
    if (updates.status && ['running', 'paused', 'stopped'].includes(updates.status)) {
      bot.status = updates.status;
    }
    
    await user.save();
    
    res.json({ message: 'Bot updated', bot });
  } catch (error) {
    console.error('[Bots] Update bot error:', error);
    res.status(500).json({ error: 'Failed to update bot' });
  }
});

// Delete bot
router.delete('/:botId', authMiddleware, async (req, res) => {
  try {
    const { botId } = req.params;
    
    const user = await User.findById(req.userId);
    user.bots = user.bots.filter(b => b._id.toString() !== botId);
    await user.save();
    
    console.log(`[Bots] Bot deleted for ${req.user.email}: ${botId}`);
    
    res.json({ message: 'Bot deleted', bots: user.bots });
  } catch (error) {
    console.error('[Bots] Delete bot error:', error);
    res.status(500).json({ error: 'Failed to delete bot' });
  }
});

// Add trade to bot
router.post('/:botId/trades', authMiddleware, async (req, res) => {
  try {
    const { botId } = req.params;
    const { type, price, quantity, pnl } = req.body;
    
    const user = await User.findById(req.userId);
    
    const bot = user.bots.id(botId);
    if (!bot) {
      return res.status(404).json({ error: 'Bot not found' });
    }
    
    bot.trades.push({
      type,
      price,
      quantity,
      pnl: pnl || 0,
      timestamp: new Date()
    });
    
    // Update total P&L
    bot.totalPnl = bot.trades.reduce((total, trade) => total + (trade.pnl || 0), 0);
    
    await user.save();
    
    res.json({ message: 'Trade added', bot });
  } catch (error) {
    console.error('[Bots] Add trade error:', error);
    res.status(500).json({ error: 'Failed to add trade' });
  }
});

// Get bot statistics
router.get('/:botId/stats', authMiddleware, async (req, res) => {
  try {
    const { botId } = req.params;
    
    const user = await User.findById(req.userId);
    
    const bot = user.bots.id(botId);
    if (!bot) {
      return res.status(404).json({ error: 'Bot not found' });
    }
    
    const trades = bot.trades;
    const winningTrades = trades.filter(t => (t.pnl || 0) > 0);
    const losingTrades = trades.filter(t => (t.pnl || 0) < 0);
    
    const stats = {
      totalTrades: trades.length,
      winningTrades: winningTrades.length,
      losingTrades: losingTrades.length,
      winRate: trades.length > 0 ? (winningTrades.length / trades.length) * 100 : 0,
      totalPnl: bot.totalPnl,
      avgPnl: trades.length > 0 ? bot.totalPnl / trades.length : 0,
      bestTrade: trades.length > 0 ? Math.max(...trades.map(t => t.pnl || 0)) : 0,
      worstTrade: trades.length > 0 ? Math.min(...trades.map(t => t.pnl || 0)) : 0
    };
    
    res.json({ stats });
  } catch (error) {
    console.error('[Bots] Stats error:', error);
    res.status(500).json({ error: 'Failed to get bot stats' });
  }
});

export default router;
