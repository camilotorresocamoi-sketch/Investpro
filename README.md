# InvestPro Backend

Backend API para InvestPro - Plataforma de inversión con MongoDB Atlas.

## Tecnologías
- Node.js + Express
- MongoDB + Mongoose
- JWT Authentication
- Alpha Vantage API

## Deploy en Render
1. Conecta este repositorio en Render
2. Configura las variables de entorno:
   - `MONGODB_URI`
   - `ALPHA_VANTAGE_API_KEY`
   - `JWT_SECRET`

## Endpoints
- `POST /api/auth/register` - Registro
- `POST /api/auth/login` - Login
- `GET /api/quote/:symbol` - Precios en tiempo real
