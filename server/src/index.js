import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import cors from 'cors';
import express from 'express';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { pool } from './db.js';
import { setIo } from './notify.js';
import adminRoutes from './routes/admin.js';
import authRoutes from './routes/auth.js';
import bookingRoutes from './routes/bookings.js';
import catalogRoutes from './routes/catalog.js';

const app = express();
const origin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

app.use(cors({ origin }));
app.use(express.json());

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, db: true });
  } catch (error) {
    res.status(500).json({ ok: false, db: false, error: error.message });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', catalogRoutes);
app.use('/api', bookingRoutes);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
    res.sendFile(path.join(clientDist, 'index.html'), (error) => (error ? next() : undefined));
  });
}

app.use((error, _req, res, _next) => {
  console.error(error);
  if (error.code === 'ER_NO_SUCH_TABLE' || error.code === 'ER_BAD_DB_ERROR' || error.code === 'ECONNREFUSED') {
    return res.status(500).json({ error: 'Database is not ready. Start MySQL, then run npm run setup.' });
  }
  return res.status(500).json({ error: 'Server error' });
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin } });
setIo(io);

io.use((socket, next) => {
  try {
    const payload = jwt.verify(socket.handshake.auth?.token, process.env.JWT_SECRET);
    socket.user = payload;
    return next();
  } catch {
    return next(new Error('unauthorized'));
  }
});

io.on('connection', async (socket) => {
  socket.join(`user:${socket.user.id}`);
  if (socket.user.role !== 'karigar') return;
  try {
    const [rows] = await pool.query(
      'SELECT category_id, city FROM karigar_profiles WHERE user_id = ?',
      [socket.user.id],
    );
    if (rows[0]) {
      socket.join(`jobs:${rows[0].category_id}:${String(rows[0].city).trim().toLowerCase()}`);
    }
  } catch (error) {
    console.error(error.message);
  }
});

const port = Number(process.env.PORT || 4000);
server.listen(port, async () => {
  console.log(`API http://localhost:${port}`);
  try {
    await pool.query('SELECT 1');
    console.log('MySQL connected');
  } catch (error) {
    console.error(`MySQL connection failed: ${error.message}`);
  }
});
