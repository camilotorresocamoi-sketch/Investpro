import express from 'express';
import { User } from '../models/User.js';
import { generateToken, authMiddleware } from '../middleware/auth.js';

const router = express.Router();

// Register
router.post('/register', async (req, res) => {
  try {
    const { email, password, name } = req.body;
    
    // Validation
    if (!email || !password || !name) {
      return res.status(400).json({ 
        error: 'Email, password and name are required' 
      });
    }
    
    if (password.length < 6) {
      return res.status(400).json({ 
        error: 'Password must be at least 6 characters' 
      });
    }
    
    // Check if user exists
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(409).json({ 
        error: 'User already exists with this email' 
      });
    }
    
    // Create user
    const user = new User({
      email: email.toLowerCase(),
      password,
      name,
      balance: 100000, // Starting balance
      positions: [],
      orders: [],
      bots: [],
      watchlist: [
        { symbol: 'AAPL', name: 'Apple Inc.', category: 'Stocks' },
        { symbol: 'MSFT', name: 'Microsoft Corporation', category: 'Stocks' },
        { symbol: 'GOOGL', name: 'Alphabet Inc.', category: 'Stocks' },
        { symbol: 'AMZN', name: 'Amazon.com Inc.', category: 'Stocks' },
        { symbol: 'TSLA', name: 'Tesla Inc.', category: 'Stocks' },
        { symbol: 'NVDA', name: 'NVIDIA Corporation', category: 'Stocks' },
        { symbol: 'META', name: 'Meta Platforms Inc.', category: 'Stocks' },
        { symbol: 'BTC-USD', name: 'Bitcoin USD', category: 'Crypto' },
        { symbol: 'ETH-USD', name: 'Ethereum USD', category: 'Crypto' },
        { symbol: 'SPY', name: 'SPDR S&P 500 ETF', category: 'ETFs' },
      ]
    });
    
    await user.save();
    
    // Generate token
    const token = generateToken(user._id);
    
    console.log(`[Auth] User registered: ${email}`);
    
    res.status(201).json({
      message: 'User registered successfully',
      token,
      user: {
        id: user._id,
        email: user.email,
        name: user.name,
        balance: user.balance
      }
    });
  } catch (error) {
    console.error('[Auth] Registration error:', error);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// Login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ 
        error: 'Email and password are required' 
      });
    }
    
    // Find user
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(401).json({ 
        error: 'Invalid credentials' 
      });
    }
    
    // Check password
    const isValid = await user.comparePassword(password);
    if (!isValid) {
      return res.status(401).json({ 
        error: 'Invalid credentials' 
      });
    }
    
    // Update last login
    user.lastLogin = new Date();
    await user.save();
    
    // Generate token
    const token = generateToken(user._id);
    
    console.log(`[Auth] User logged in: ${email}`);
    
    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        email: user.email,
        name: user.name,
        balance: user.balance
      }
    });
  } catch (error) {
    console.error('[Auth] Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Get profile
router.get('/profile', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId)
      .select('-password')
      .populate('positions')
      .populate('orders')
      .populate('bots');
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    res.json({
      user: {
        id: user._id,
        email: user.email,
        name: user.name,
        balance: user.balance,
        positions: user.positions,
        orders: user.orders,
        bots: user.bots,
        alerts: user.alerts,
        watchlist: user.watchlist,
        settings: user.settings,
        portfolioValue: user.portfolioValue,
        totalPnl: user.totalPnl,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    console.error('[Auth] Profile error:', error);
    res.status(500).json({ error: 'Failed to get profile' });
  }
});

// Update profile
router.patch('/profile', authMiddleware, async (req, res) => {
  try {
    const { name, settings } = req.body;
    const updates = {};
    
    if (name) updates.name = name;
    if (settings) updates.settings = { ...req.user.settings, ...settings };
    
    const user = await User.findByIdAndUpdate(
      req.userId,
      updates,
      { new: true }
    ).select('-password');
    
    res.json({
      message: 'Profile updated',
      user
    });
  } catch (error) {
    console.error('[Auth] Profile update error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

// Change password
router.post('/change-password', authMiddleware, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    
    if (!currentPassword || !newPassword || newPassword.length < 6) {
      return res.status(400).json({ 
        error: 'Current password and new password (min 6 chars) required' 
      });
    }
    
    const user = await User.findById(req.userId);
    
    const isValid = await user.comparePassword(currentPassword);
    if (!isValid) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }
    
    user.password = newPassword;
    await user.save();
    
    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    console.error('[Auth] Password change error:', error);
    res.status(500).json({ error: 'Failed to change password' });
  }
});

// Verify token
router.get('/verify', authMiddleware, async (req, res) => {
  res.json({ 
    valid: true, 
    user: {
      id: req.user._id,
      email: req.user.email,
      name: req.user.name
    }
  });
});

export default router;
