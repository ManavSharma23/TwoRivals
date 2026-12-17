import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { Server, Socket } from 'socket.io';
import { ClientEventSchemas } from '@tworivals/shared';
import { env } from './config/env.js';
import { generateGuestName, signSessionToken, verifySessionToken } from './security/session.js';
import { IpConnectionTracker, TokenBucketLimiter } from './security/rateLimit.js';
import { verifyTurnstileToken } from './security/turnstile.js';
import { MatchmakingQueue } from './matchmaking/queue.js';
import { ManagedRoom, RoomManager } from './matchmaking/rooms.js';
import { MatchOrchestrator } from './matchmaking/orchestrator.js';

const app = express();
app.disable('x-powered-by');
const applyNoCacheHeaders = (res: express.Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');
};
app.use('/api', (_req, res, next) => {
  applyNoCacheHeaders(res);
  next();
});
app.use(
  helmet({
    frameguard: { action: 'deny' },
    noSniff: true,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'", env.CORS_ORIGIN, 'ws:', 'wss:'],
      },
    },
  })
);
app.use(cors({ origin: env.CORS_ORIGIN, methods: ['GET', 'POST'] }));
app.use(express.json({ limit: '16kb' }));

app.get('/healthz', (_req, res) => {
  applyNoCacheHeaders(res);
  res.status(200).json({ status: 'ok', uptime: process.uptime() });
});

const serverDir = path.dirname(fileURLToPath(import.meta.url));
const clientDistDir = path.resolve(serverDir, '../../client/dist');
const clientIndexHtml = path.join(clientDistDir, 'index.html');
if (env.NODE_ENV === 'production' && fs.existsSync(clientIndexHtml)) {
  app.use(
    express.static(clientDistDir, {
      etag: true,
      lastModified: true,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) {
          applyNoCacheHeaders(res);
        }
      },
    })
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/socket.io') || req.path.startsWith('/api')) {
      next();
      return;
    }
    applyNoCacheHeaders(res);
    res.sendFile(clientIndexHtml);
  });
} else if (env.NODE_ENV === 'development') {
  app.get('/', (_req, res) => {
    applyNoCacheHeaders(res);
    res.redirect(env.CORS_ORIGIN || 'http://localhost:5173');
  });
}

const httpServer = http.createServer(app);

const io = new Server(httpServer, {
  maxHttpBufferSize: 16384,
  pingInterval: 15000,
  pingTimeout: 15000,
  cors: {
    origin: env.CORS_ORIGIN,
    methods: ['GET', 'POST'],
  },
});

const ipTracker = new IpConnectionTracker(8);
const moveLimiter = new TokenBucketLimiter(12, 2000);
const queueLimiter = new TokenBucketLimiter(4, 10000);
const queue = new MatchmakingQueue();
const rooms = new RoomManager();
const playerSockets = new Map<string, string>();
const orchestrator = new MatchOrchestrator(emitToPlayer);

function getClientIp(socket: Socket): string {
  const xff = socket.handshake.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.length > 0) {
    return xff.split(',')[0].trim();
  }
  return socket.handshake.address || 'unknown';
}

function emitToPlayer(playerId: string, event: string, payload: unknown): void {
  const sid = playerSockets.get(playerId);
  if (sid) {
    io.to(sid).emit(event, payload);
  }
}

function notifyMatchFound(room: ManagedRoom): void {
  const { roomId, mode, isBot, players } = room.state;
  emitToPlayer(players.A.playerId, 'match_found', {
    roomId,
    opponentName: players.B.name,
    isBot,
    yourRole: 'A',
    mode,
  });
  if (!isBot && players.B.playerId) {
    emitToPlayer(players.B.playerId, 'match_found', {
      roomId,
      opponentName: players.A.name,
      isBot: false,
      yourRole: 'B',
      mode,
    });
  }
  orchestrator.startDraft(room);
}

io.use((socket, next) => {
  const ip = getClientIp(socket);
  if (!ipTracker.canConnect(ip)) {
    return next(new Error('TOO_MANY_CONNECTIONS'));
  }

  const rawToken = socket.handshake.auth?.token;
  let playerId = typeof rawToken === 'string' ? verifySessionToken(rawToken) : null;
  let token = rawToken as string;

  if (!playerId) {
    playerId = crypto.randomUUID();
    token = signSessionToken(playerId);
  }

  socket.data.playerId = playerId;
  socket.data.token = token;
  socket.data.guestName = generateGuestName(playerId);
  socket.data.clientIp = ip;
  ipTracker.add(ip);
  next();
});

io.on('connection', (socket) => {
  const { playerId, token, guestName, clientIp } = socket.data as {
    playerId: string;
    token: string;
    guestName: string;
    clientIp: string;
  };

  playerSockets.set(playerId, socket.id);
  socket.emit('session_init', { playerId, token, guestName });
  io.emit('online_count', { count: io.of('/').sockets.size });

  const reconnected = rooms.markReconnected(playerId);
  if (reconnected) {
    const { room, role } = reconnected;
    const oppRole = role === 'A' ? 'B' : 'A';
    const opp = room.state.players[oppRole];
    if (!room.state.isBot && opp.playerId) {
      emitToPlayer(opp.playerId, 'opponent_status', { status: 'reconnected' });
    }
    socket.emit('match_found', {
      roomId: room.state.roomId,
      opponentName: opp.name,
      isBot: room.state.isBot,
      yourRole: role,
      mode: room.state.mode,
    });
    orchestrator.syncPlayerState(room, role);
  }

  socket.on('join_queue', async (raw) => {
    if (!queueLimiter.consume(socket.id)) {
      socket.emit('error', { code: 'RATE_LIMITED', message: 'Too many queue requests' });
      return;
    }
    const parsed = ClientEventSchemas.join_queue.safeParse(raw);
    if (!parsed.success) {
      socket.emit('error', { code: 'INVALID_PAYLOAD', message: 'Invalid join_queue payload' });
      return;
    }
    const ok = await verifyTurnstileToken(parsed.data.turnstileToken, clientIp);
    if (!ok) {
      socket.emit('error', { code: 'TURNSTILE_FAILED', message: 'Human verification failed' });
      return;
    }

    // Clean up any stale room the player previously occupied before re-queuing
    const staleRoom = rooms.getRoomByPlayer(playerId);
    if (staleRoom) {
      const staleRole = rooms.getPlayerRole(staleRoom, playerId);
      if (staleRole) {
        const oppRole = staleRole === 'A' ? 'B' : 'A';
        const opp = staleRoom.state.players[oppRole];
        if (!staleRoom.state.isBot && opp.playerId) {
          emitToPlayer(opp.playerId, 'opponent_status', { status: 'left', winner: oppRole });
        }
      }
      orchestrator.cleanup(staleRoom.state.roomId);
      rooms.deleteRoom(staleRoom.state.roomId);
    }

    if (parsed.data.preferBot) {
      queue.remove(playerId);
      const room = rooms.createRandomRoom(
        { playerId, name: guestName },
        { playerId: `bot-${crypto.randomUUID()}`, name: 'AtlasBot' },
        true,
        parsed.data.gameId,
        parsed.data.format
      );
      notifyMatchFound(room);
      return;
    }

    queue.enqueue(
      { playerId, name: guestName, socketId: socket.id, gameId: parsed.data.gameId },
      (a, b) => {
        const room = rooms.createRandomRoom(
          { playerId: a.playerId, name: a.name },
          { playerId: b.playerId, name: b.name },
          false,
          a.gameId
        );
        notifyMatchFound(room);
      },
      (a) => {
        const room = rooms.createRandomRoom(
          { playerId: a.playerId, name: a.name },
          { playerId: `bot-${crypto.randomUUID()}`, name: 'AtlasBot' },
          true,
          a.gameId
        );
        notifyMatchFound(room);
      },
      (a, elapsedSec, waitingCount) => {
        emitToPlayer(a.playerId, 'queue_status', { waiting: true, elapsedSec, waitingCount });
      },
      (sid) => io.sockets.sockets.has(sid)
    );
  });

  socket.on('cancel_queue', (raw) => {
    const parsed = ClientEventSchemas.cancel_queue.safeParse(raw ?? {});
    if (!parsed.success) {
      socket.emit('error', { code: 'INVALID_PAYLOAD', message: 'Invalid cancel_queue payload' });
      return;
    }
    queue.remove(playerId);
    socket.emit('queue_status', { waiting: false, elapsedSec: 0 });
  });

  socket.on('create_room', async (raw) => {
    if (!queueLimiter.consume(socket.id)) {
      socket.emit('error', { code: 'RATE_LIMITED', message: 'Too many room requests' });
      return;
    }
    const parsed = ClientEventSchemas.create_room.safeParse(raw);
    if (!parsed.success) {
      socket.emit('error', { code: 'INVALID_PAYLOAD', message: 'Invalid create_room payload' });
      return;
    }
    const ok = await verifyTurnstileToken(parsed.data.turnstileToken, clientIp);
    if (!ok) {
      socket.emit('error', { code: 'TURNSTILE_FAILED', message: 'Human verification failed' });
      return;
    }

    const room = rooms.createFriendRoom(playerId, guestName, parsed.data.format);
    socket.emit('room_created', { roomCode: room.state.roomCode!, roomId: room.state.roomId });
  });

  socket.on('join_room', (raw) => {
    const parsed = ClientEventSchemas.join_room.safeParse(raw);
    if (!parsed.success) {
      socket.emit('error', { code: 'INVALID_PAYLOAD', message: 'Invalid room code' });
      return;
    }
    const res = rooms.joinFriendRoom(parsed.data.roomCode, playerId, guestName);
    if (res.error || !res.room) {
      socket.emit('error', { code: res.error ?? 'JOIN_FAILED', message: 'Could not join room' });
      return;
    }
    notifyMatchFound(res.room);
  });

  socket.on('vote_format', (raw) => {
    const parsed = ClientEventSchemas.vote_format.safeParse(raw);
    if (!parsed.success) return;
    const room = rooms.getRoom(parsed.data.roomId);
    if (!room) return;
    const role = rooms.getPlayerRole(room, playerId);
    if (!role) return;
    orchestrator.handleVoteFormat(room, role, parsed.data.format);
  });

  socket.on('draft_action', (raw) => {
    const parsed = ClientEventSchemas.draft_action.safeParse(raw);
    if (!parsed.success) {
      socket.emit('error', { code: 'INVALID_PAYLOAD', message: 'Invalid draft_action' });
      return;
    }
    const room = rooms.getRoom(parsed.data.roomId);
    if (!room) return;
    const role = rooms.getPlayerRole(room, playerId);
    if (!role) return;
    const err = orchestrator.handleDraftAction(room, role, parsed.data.gameId);
    if (err) socket.emit('error', { code: err, message: err });
  });

  socket.on('draft_control', (raw) => {
    const parsed = ClientEventSchemas.draft_control.safeParse(raw);
    if (!parsed.success) return;
    const room = rooms.getRoom(parsed.data.roomId);
    if (!room) return;
    const role = rooms.getPlayerRole(room, playerId);
    if (!role) return;
    orchestrator.handleDraftControl(room, role, parsed.data.action);
  });

  socket.on('next_series_game', (raw) => {
    const parsed = ClientEventSchemas.next_series_game.safeParse(raw);
    if (!parsed.success) return;
    const room = rooms.getRoom(parsed.data.roomId);
    if (!room) return;
    const role = rooms.getPlayerRole(room, playerId);
    if (!role) return;
    orchestrator.advanceSeriesGame(room);
  });

  socket.on('series_sim_outcome', (raw) => {
    const parsed = ClientEventSchemas.series_sim_outcome.safeParse(raw);
    if (!parsed.success) return;
    const room = rooms.getRoom(parsed.data.roomId);
    if (!room) return;
    const role = rooms.getPlayerRole(room, playerId);
    if (!role) return;
    const err = orchestrator.simulateBotGameOutcome(room, role, parsed.data.outcome);
    if (err) socket.emit('error', { code: err, message: err });
  });

  socket.on('make_move', (raw) => {
    if (!moveLimiter.consume(socket.id)) {
      socket.emit('error', { code: 'RATE_LIMITED', message: 'Too many moves' });
      return;
    }
    const parsed = ClientEventSchemas.make_move.safeParse(raw);
    if (!parsed.success) {
      socket.emit('error', { code: 'INVALID_PAYLOAD', message: 'Invalid move payload' });
      return;
    }
    const room = rooms.getRoom(parsed.data.roomId);
    if (!room) return;
    const role = rooms.getPlayerRole(room, playerId);
    if (!role) return;
    const err = orchestrator.handleMove(room, role, parsed.data.move);
    if (err) socket.emit('error', { code: err, message: err });
  });

  socket.on('send_reaction', (raw) => {
    if (!moveLimiter.consume(socket.id)) return;
    const parsed = ClientEventSchemas.send_reaction.safeParse(raw);
    if (!parsed.success) return;
    const room = rooms.getRoom(parsed.data.roomId);
    if (!room) return;
    const role = rooms.getPlayerRole(room, playerId);
    if (!role) return;
    const oppRole = role === 'A' ? 'B' : 'A';
    const opp = room.state.players[oppRole];
    if (!room.state.isBot && opp.playerId) {
      emitToPlayer(opp.playerId, 'reaction_received', {
        from: role,
        reactionId: parsed.data.reactionId,
      });
    }
  });

  socket.on('room:chat', (raw) => {
    if (!moveLimiter.consume(socket.id)) return;
    const parsed = ClientEventSchemas['room:chat'].safeParse(raw);
    if (!parsed.success) return;
    const room = rooms.getRoom(parsed.data.roomId);
    if (!room) return;
    const role = rooms.getPlayerRole(room, playerId);
    if (!role) return;
    const oppRole = role === 'A' ? 'B' : 'A';
    const opp = room.state.players[oppRole];
    if (!room.state.isBot && opp.playerId) {
      emitToPlayer(opp.playerId, 'room:chat', {
        from: role,
        senderName: room.state.players[role].name,
        text: parsed.data.text,
        ts: Date.now(),
      });
    }
  });

  socket.on('room:emote', (raw) => {
    if (!moveLimiter.consume(socket.id)) return;
    const parsed = ClientEventSchemas['room:emote'].safeParse(raw);
    if (!parsed.success) return;
    const room = rooms.getRoom(parsed.data.roomId);
    if (!room) return;
    const role = rooms.getPlayerRole(room, playerId);
    if (!role) return;
    const oppRole = role === 'A' ? 'B' : 'A';
    const opp = room.state.players[oppRole];
    if (!room.state.isBot && opp.playerId) {
      emitToPlayer(opp.playerId, 'room:emote', {
        from: role,
        emote: parsed.data.emote,
      });
    }
  });

  socket.on('rematch_vote', (raw) => {
    const parsed = ClientEventSchemas.rematch_vote.safeParse(raw);
    if (!parsed.success) return;
    const room = rooms.getRoom(parsed.data.roomId);
    if (!room) return;
    const role = rooms.getPlayerRole(room, playerId);
    if (!role) return;
    room.rematchVotes.add(role);

    if (room.state.isBot || (room.rematchVotes.has('A') && room.rematchVotes.has('B'))) {
      room.rematchVotes.clear();
      room.matchCount += 1;
      room.state.seriesScores = { A: 0, B: 0 };
      room.state.currentGameIndex = 0;
      emitToPlayer(room.state.players.A.playerId, 'rematch_status', { votedBy: [] });
      if (!room.state.isBot && room.state.players.B.playerId) {
        emitToPlayer(room.state.players.B.playerId, 'rematch_status', { votedBy: [] });
      }
      orchestrator.startDraft(room);
    } else {
      const votedBy = Array.from(room.rematchVotes);
      emitToPlayer(room.state.players.A.playerId, 'rematch_status', { votedBy });
      if (room.state.players.B.playerId) {
        emitToPlayer(room.state.players.B.playerId, 'rematch_status', { votedBy });
      }
    }
  });

  socket.on('leave_room', (raw) => {
    const parsed = ClientEventSchemas.leave_room.safeParse(raw);
    if (!parsed.success) return;
    const room = rooms.getRoom(parsed.data.roomId);
    if (!room) return;
    const role = rooms.getPlayerRole(room, playerId);
    if (!role) return;
    const oppRole = role === 'A' ? 'B' : 'A';
    const opp = room.state.players[oppRole];
    if (!room.state.isBot && opp.playerId) {
      emitToPlayer(opp.playerId, 'opponent_status', { status: 'left', winner: oppRole });
    }
    orchestrator.cleanup(room.state.roomId);
    rooms.deleteRoom(room.state.roomId);
  });

  socket.on('disconnect', () => {
    ipTracker.remove(clientIp);
    moveLimiter.clear(socket.id);
    queueLimiter.clear(socket.id);
    queue.remove(playerId);

    const disc = rooms.markDisconnected(playerId, (room, role) => {
      const oppRole = role === 'A' ? 'B' : 'A';
      const opp = room.state.players[oppRole];
      if (!room.state.isBot && opp.playerId) {
        emitToPlayer(opp.playerId, 'opponent_status', { status: 'left', winner: oppRole });
      }
      orchestrator.cleanup(room.state.roomId);
      rooms.deleteRoom(room.state.roomId);
    });

    if (disc) {
      const { room, role } = disc;
      const oppRole = role === 'A' ? 'B' : 'A';
      const opp = room.state.players[oppRole];
      if (!room.state.isBot && opp.playerId) {
        emitToPlayer(opp.playerId, 'opponent_status', { status: 'reconnecting', graceRemainingSec: 20 });
      }
    }

    if (playerSockets.get(playerId) === socket.id) {
      playerSockets.delete(playerId);
    }
    io.emit('online_count', { count: io.of('/').sockets.size });
  });
});

if (env.NODE_ENV !== 'test') {
  httpServer.listen(env.PORT, () => {
    console.log(`[TwoRivals] Server listening on port ${env.PORT} (${env.NODE_ENV})`);
  });
}

function shutdown() {
  console.log('[TwoRivals] SIGTERM/SIGINT received, shutting down gracefully...');
  io.close(() => {
    httpServer.close(() => {
      process.exit(0);
    });
  });
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

export { app, httpServer, io, moveLimiter, queueLimiter, rooms, emitToPlayer };
