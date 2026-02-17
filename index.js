import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';
import fetch from 'node-fetch';

// Import routes
import authRoutes from './routes/auth.js';
import portfolioRoutes from './routes/portfolio.js';
import botRoutes from './routes/bots.js';
import watchlistRoutes from './routes/watchlist.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;

// ============================================
// CONFIGURACIÓN
// ============================================
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb+srv://Investpro:Investpro@cluster0.ozbpae2.mongodb.net/investpro?retryWrites=true&w=majority&appName=Cluster0';
const ALPHA_VANTAGE_API_KEY = process.env.ALPHA_VANTAGE_API_KEY || 'EYXQCBNGSHR4SR06';
const USE_REAL_API = true;

// ============================================
// MIDDLEWARE
// ============================================
app.use(cors());
app.use(express.json());

// ============================================
// CONEXIÓN A MONGODB
// ============================================
let dbConnected = false;

async function connectDB() {
  try {
    if (MONGODB_URI.includes('username:password')) {
      console.log('[MongoDB] ⚠️  URI no configurada. Usando modo sin persistencia.');
      return false;
    }
    
    await mongoose.connect(MONGODB_URI);
    dbConnected = true;
    console.log('[MongoDB] ✅ Conectado exitosamente');
    return true;
  } catch (error) {
    console.error('[MongoDB] ❌ Error de conexión:', error.message);
    console.log('[MongoDB] ⚠️  Continuando sin persistencia de datos');
    return false;
  }
}

// ============================================
// RUTAS API
// ============================================

// Health check
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    database: dbConnected ? 'connected' : 'disconnected',
    realApiEnabled: USE_REAL_API
  });
});

// Auth routes
app.use('/api/auth', authRoutes);

// Portfolio routes
app.use('/api/portfolio', portfolioRoutes);

// Bot routes
app.use('/api/bots', botRoutes);

// Watchlist routes
app.use('/api/watchlist', watchlistRoutes);

// ============================================
// ALPHA VANTAGE API PROXY
// ============================================

// Cache para precios
const priceCache = new Map();
const CACHE_TTL = 60000; // 1 minuto

// Rate limiting
let lastCallTime = 0;
const MIN_CALL_INTERVAL = 12000; // 12 segundos

async function makeApiCall(url) {
  const now = Date.now();
  const timeSinceLastCall = now - lastCallTime;
  
  if (timeSinceLastCall < MIN_CALL_INTERVAL) {
    await new Promise(resolve => setTimeout(resolve, MIN_CALL_INTERVAL - timeSinceLastCall));
  }
  
  lastCallTime = Date.now();
  
  const response = await fetch(url);
  return response.json();
}

// Get quote
app.get('/api/quote/:symbol', async (req, res) => {
  try {
    const { symbol } = req.params;
    const upperSymbol = symbol.toUpperCase();
    
    // Check cache
    const cached = priceCache.get(upperSymbol);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      return res.json(cached.data);
    }
    
    const url = `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(upperSymbol)}&apikey=${ALPHA_VANTAGE_API_KEY}`;
    
    const data = await makeApiCall(url);
    
    if (data['Global Quote'] && data['Global Quote']['05. price']) {
      const quote = data['Global Quote'];
      const result = {
        symbol: upperSymbol,
        price: parseFloat(quote['05. price']),
        change: parseFloat(quote['09. change'] || '0'),
        changePercent: parseFloat((quote['10. change percent'] || '0%').replace('%', '')),
        volume: parseInt(quote['06. volume'] || '0'),
        dataSource: 'alphavantage',
        timestamp: Date.now()
      };
      
      priceCache.set(upperSymbol, { data: result, timestamp: Date.now() });
      return res.json(result);
    }
    
    // Fallback
    res.json({
      symbol: upperSymbol,
      price: 100 + Math.random() * 100,
      change: (Math.random() - 0.5) * 5,
      changePercent: (Math.random() - 0.5) * 3,
      volume: Math.floor(Math.random() * 10000000),
      dataSource: 'fallback',
      timestamp: Date.now()
    });
  } catch (error) {
    console.error('[API] Quote error:', error);
    res.status(500).json({ error: 'Failed to fetch quote' });
  }
});

// Get multiple quotes
app.post('/api/quotes', async (req, res) => {
  try {
    const { symbols } = req.body;
    const quotes = [];
    
    for (const symbol of symbols) {
      const upperSymbol = symbol.toUpperCase();
      
      // Check cache
      const cached = priceCache.get(upperSymbol);
      if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
        quotes.push(cached.data);
        continue;
      }
      
      try {
        const url = `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(upperSymbol)}&apikey=${ALPHA_VANTAGE_API_KEY}`;
        const data = await makeApiCall(url);
        
        if (data['Global Quote'] && data['Global Quote']['05. price']) {
          const quote = data['Global Quote'];
          const result = {
            symbol: upperSymbol,
            price: parseFloat(quote['05. price']),
            change: parseFloat(quote['09. change'] || '0'),
            changePercent: parseFloat((quote['10. change percent'] || '0%').replace('%', '')),
            volume: parseInt(quote['06. volume'] || '0'),
            dataSource: 'alphavantage',
            timestamp: Date.now()
          };
          priceCache.set(upperSymbol, { data: result, timestamp: Date.now() });
          quotes.push(result);
        }
      } catch (e) {
        console.warn(`[API] Failed to fetch ${symbol}:`, e.message);
      }
    }
    
    res.json(quotes);
  } catch (error) {
    console.error('[API] Quotes error:', error);
    res.status(500).json({ error: 'Failed to fetch quotes' });
  }
});

// Get historical data
app.get('/api/historical/:symbol', async (req, res) => {
  try {
    const { symbol } = req.params;
    const upperSymbol = symbol.toUpperCase();
    
    const url = `https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=${encodeURIComponent(upperSymbol)}&apikey=${ALPHA_VANTAGE_API_KEY}`;
    
    const data = await makeApiCall(url);
    
    const timeSeriesKey = 'Time Series (Daily)';
    if (data[timeSeriesKey]) {
      const dates = Object.keys(data[timeSeriesKey]).sort();
      const historicalData = dates.map(date => ({
        date,
        timestamp: new Date(date).getTime(),
        open: parseFloat(data[timeSeriesKey][date]['1. open']),
        high: parseFloat(data[timeSeriesKey][date]['2. high']),
        low: parseFloat(data[timeSeriesKey][date]['3. low']),
        close: parseFloat(data[timeSeriesKey][date]['4. close']),
        volume: parseInt(data[timeSeriesKey][date]['5. volume'])
      }));
      
      return res.json(historicalData);
    }
    
    // Generate fallback data
    const fallbackData = [];
    let price = 100;
    for (let i = 365; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      price = price * (1 + (Math.random() - 0.5) * 0.02);
      fallbackData.push({
        date: date.toISOString().split('T')[0],
        timestamp: date.getTime(),
        open: price * 0.99,
        high: price * 1.01,
        low: price * 0.98,
        close: price,
        volume: Math.floor(Math.random() * 10000000)
      });
    }
    
    res.json(fallbackData);
  } catch (error) {
    console.error('[API] Historical error:', error);
    res.status(500).json({ error: 'Failed to fetch historical data' });
  }
});

// Search symbols
app.get('/api/search', async (req, res) => {
  try {
    const { q } = req.query;
    
    if (!q || q.length < 2) {
      return res.json([]);
    }
    
    const url = `https://www.alphavantage.co/query?function=SYMBOL_SEARCH&keywords=${encodeURIComponent(q)}&apikey=${ALPHA_VANTAGE_API_KEY}`;
    
    const data = await makeApiCall(url);
    
    if (data.bestMatches) {
      return res.json(data.bestMatches.map(match => ({
        symbol: match['1. symbol'],
        name: match['2. name'],
        type: match['3. type'],
        region: match['4. region']
      })));
    }
    
    // Fallback
    const mockSymbols = [
      { symbol: 'AAPL', name: 'Apple Inc.', type: 'Equity' },
      { symbol: 'MSFT', name: 'Microsoft Corporation', type: 'Equity' },
      { symbol: 'GOOGL', name: 'Alphabet Inc.', type: 'Equity' },
      { symbol: 'AMZN', name: 'Amazon.com Inc.', type: 'Equity' },
      { symbol: 'TSLA', name: 'Tesla Inc.', type: 'Equity' },
      { symbol: 'NVDA', name: 'NVIDIA Corporation', type: 'Equity' },
      { symbol: 'META', name: 'Meta Platforms Inc.', type: 'Equity' },
    ];
    
    const lowerQuery = q.toLowerCase();
    const results = mockSymbols.filter(s => 
      s.symbol.toLowerCase().includes(lowerQuery) || 
      s.name.toLowerCase().includes(lowerQuery)
    );
    
    res.json(results);
  } catch (error) {
    console.error('[API] Search error:', error);
    res.status(500).json({ error: 'Failed to search' });
  }
});

// ============================================
// STATIC FILES (PRODUCTION)
// ============================================
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../dist')));
  
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '../dist/index.html'));
  });
}

// ============================================
// START SERVER
// ============================================
async function startServer() {
  await connectDB();
  
  app.listen(PORT, () => {
    console.log(`
╔══════════════════════════════════════════════════════════╗
║           InvestPro Backend Server                       ║
║                                                          ║
║   Database: ${dbConnected ? '✅ MongoDB Conectado' : '⚠️  Sin persistencia'}              ║
║   Alpha Vantage: ✅ API Configurada                      ║
║                                                          ║
║   API Endpoints:                                         ║
║   • POST /api/auth/register      - Registro              ║
║   • POST /api/auth/login         - Login                 ║
║   • GET  /api/auth/profile       - Perfil                ║
║   • GET  /api/portfolio/summary  - Resumen portfolio     ║
║   • GET  /api/portfolio/positions- Posiciones            ║
║   • POST /api/portfolio/orders   - Crear orden           ║
║   • GET  /api/bots               - Bots                  ║
║   • GET  /api/watchlist          - Watchlist             ║
║   • GET  /api/quote/:symbol      - Precio en tiempo real ║
║   • GET  /api/health             - Health check          ║
║                                                          ║
║   Server: http://localhost:${PORT}                        ║
╚══════════════════════════════════════════════════════════╝
    `);
  });
}

startServer();
