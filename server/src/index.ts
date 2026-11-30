import { createServer } from 'node:http';
import { Server as SocketServer } from 'socket.io';
import { createApp } from './app.js';
import { config } from './config/index.js';
import { prisma } from './config/prisma.js';
import { closeRedis } from './config/redis.js';
import { verifySupabaseToken } from './middleware/auth.js';
import { logger } from './utils/logger.js';

const app = createApp();
const httpServer = createServer(app);

const io = new SocketServer(httpServer, {
  cors: {
    origin: config.frontendUrl,
    credentials: true,
  },
});

// BOLA guard: every socket must present a valid access token, and is pinned
// to its own school room. Unauthenticated clients never reach join:school.
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (typeof token !== 'string' || token.length === 0) {
      return next(new Error('unauthorized'));
    }

    const user = await verifySupabaseToken(token);
    if (!user?.schoolId) {
      return next(new Error('unauthorized'));
    }

    socket.data.userId = user.id;
    socket.data.schoolId = user.schoolId;
    socket.data.roles = user.roles;
    next();
  } catch {
    next(new Error('unauthorized'));
  }
});

io.on('connection', (socket) => {
  socket.on('join:school', (requested: string) => {
    // SUPER_ADMIN may select a school; everyone else is pinned to their own.
    const isSuperAdmin = socket.data.roles?.includes('SUPER_ADMIN') ?? false;
    const schoolId =
      isSuperAdmin && typeof requested === 'string' && requested.length > 0
        ? requested
        : socket.data.schoolId;

    if (typeof schoolId === 'string' && schoolId.length > 0) {
      socket.join(`school:${schoolId}`);
    }
  });

  socket.on('disconnect', () => {
    logger.debug(`Socket disconnected: ${socket.id}`);
  });
});

export function emitToSchool(schoolId: string, event: string, payload: unknown): void {
  io.to(`school:${schoolId}`).emit(event, payload);
}

const server = httpServer.listen(config.port, () => {
  logger.info(`School Management API listening on http://localhost:${config.port} (${config.nodeEnv})`);
});

async function shutdown(signal: string): Promise<void> {
  logger.info(`${signal} received, shutting down`);
  io.close();
  server.close(async () => {
    await prisma.$disconnect();
    await closeRedis();
    process.exit(0);
  });
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

export { app, io, httpServer, server };
