import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';

import projectsRouter from './routes/projects';
import assetsRouter from './routes/assets';
import generationRouter from './routes/generation';
import exportRouter from './routes/export';
import workflowRouter from './routes/workflow';
import settingsRouter from './routes/settings';
import { errorHandler } from './middleware/errorHandler';

const app = express();
const server = http.createServer(app);

const io = new SocketIOServer(server, {
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
  },
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api/projects', projectsRouter);
app.use('/api/assets', assetsRouter);
app.use('/api/generation', generationRouter);
app.use('/api/export', exportRouter);
app.use('/api/projects', workflowRouter);
app.use('/api/settings', settingsRouter);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Error handler (must be after routes)
app.use(errorHandler);

// Socket.io connection handler
io.on('connection', (socket) => {
  const projectId = socket.handshake.query.projectId as string | undefined;

  console.log(`[Socket.io] Client connected: ${socket.id}`);

  if (projectId) {
    socket.join(`project:${projectId}`);
    console.log(`[Socket.io] Client ${socket.id} joined room project:${projectId}`);
  }

  socket.on('disconnect', (reason) => {
    console.log(`[Socket.io] Client disconnected: ${socket.id}, reason: ${reason}`);
  });
});

// Start server
const PORT = parseInt(process.env.PORT || '3001', 10);

server.listen(PORT, () => {
  console.log(`[Server] Animation Storyboard API running on port ${PORT}`);
  console.log(`[Server] Environment: ${process.env.NODE_ENV || 'development'}`);
});

export { io };
export default server;
