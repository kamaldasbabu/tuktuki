import express from 'express';
import http from 'http';
import cors from 'cors';
import dotenv from 'dotenv';
import pg from 'pg';
import { pool } from './db.js';
import { prisma } from './prisma.js';
import { ensureSchemas } from './services/schemaService.js';
import {
  requireAuth,
  requireNotInMaintenance,
  requireServiceAccess
} from './middleware/authMiddleware.js';
import { initSocketServer } from './socket.js';

// Module Routers
import authRoutes from './routes/authRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import diaryRoutes from './routes/diaryRoutes.js';
import transactionRoutes from './routes/transactionRoutes.js';
import eventRoutes from './routes/eventRoutes.js';
import goalRoutes from './routes/goalRoutes.js';
import settingRoutes from './routes/settingRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import videoRoutes from './routes/videoRoutes.js';
import connectionRoutes from './routes/connectionRoutes.js';
// Return PostgreSQL DATE columns (OID 1082) as raw 'YYYY-MM-DD' strings
// Prevents local-midnight -> UTC conversion (-1 day shift in IST)
pg.types.setTypeParser(1082, (val) => val);

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow server-to-server / Postman (no origin) or any configured frontend origin
      if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    }
  })
);
app.use(express.json({ limit: '5mb' }));

// Attach Socket.IO WebSocket server to the same HTTP server & port
const httpServer = http.createServer(app);
const io = initSocketServer(httpServer, allowedOrigins);
app.set('io', io);

// Health Check
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', database: 'connected', orm: 'prisma-ready' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Mount Modular API Routes
app.use('/api/auth', authRoutes);
app.use('/api/tasks', requireAuth, requireServiceAccess('tasks'), taskRoutes);
app.use('/api/diary', requireAuth, requireServiceAccess('diary'), diaryRoutes);
app.use('/api/transactions', requireAuth, requireServiceAccess('spend'), transactionRoutes);
app.use('/api/events', requireAuth, requireServiceAccess('events'), eventRoutes);
app.use('/api/goals', requireAuth, requireServiceAccess('planner'), goalRoutes);
app.use('/api/settings', requireAuth, requireNotInMaintenance, settingRoutes);
app.use('/api/chat', requireAuth, requireServiceAccess('chat'), chatRoutes);
app.use('/api/video', requireAuth, requireServiceAccess('video_call'), videoRoutes);
app.use('/api/connections', requireAuth, requireNotInMaintenance, connectionRoutes);
// Start HTTP + WebSocket Server
httpServer.listen(PORT, async () => {
  await ensureSchemas();
  console.log(`LifeLog API + WebSocket running at http://localhost:${PORT}`);
});