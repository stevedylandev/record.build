import { Hono } from 'hono'
import { cors } from 'hono/cors'
import type { Env } from './types'
import auth from './routes/auth'
import records from './routes/records'

const app = new Hono<{ Bindings: Env }>()

app.use('*', async (c, next) => {
  const corsMiddleware = cors({
    origin: (origin) => {
      const allowedOrigins = [
        c.env.CLIENT_URL,
        'http://localhost:5173',
        'http://localhost:3000',
      ]
      return allowedOrigins.includes(origin) ? origin : allowedOrigins[0]
    },
    credentials: true,
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    allowHeaders: ['Content-Type'],
  })
  return corsMiddleware(c, next)
})

app.get('/', (c) => {
  return c.json({
    name: 'record.build API',
    version: '0.0.1',
  })
})

app.get('/health', (c) => {
  return c.json({ status: 'ok' })
})

// Mount routes
app.route('/auth', auth)
app.route('/records', records)

export default app
