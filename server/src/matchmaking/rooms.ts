import crypto from 'node:crypto';
import { GameId, MatchFormat, PlayerCountry, PlayerRole, RoomState } from '@tworivals/shared';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(): string {
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return code;
}

export interface ManagedRoom {
  state: RoomState;
  format?: MatchFormat;
  fixedGameId?: GameId;
  matchCount: number;
  reconnectTimers: Partial<Record<PlayerRole, ReturnType<typeof setTimeout>>>;
  rematchVotes: Set<PlayerRole>;
  createdAtMs: number;
}

export class RoomManager {
  private readonly rooms = new Map<string, ManagedRoom>();
  private readonly codeToRoomId = new Map<string, string>();
  private readonly playerToRoomId = new Map<string, string>();

  createFriendRoom(
    hostPlayerId: string,
    hostName: string,
    format: MatchFormat,
    hostCountry?: PlayerCountry
  ): ManagedRoom {
    const roomId = crypto.randomUUID();
    let roomCode = generateRoomCode();
    while (this.codeToRoomId.has(roomCode)) {
      roomCode = generateRoomCode();
    }

    const room: ManagedRoom = {
      state: {
        roomId,
        roomCode,
        mode: 'friend',
        isBot: false,
        players: {
          A: { playerId: hostPlayerId, name: hostName, connected: true, country: hostCountry },
          B: { playerId: '', name: 'Waiting...', connected: false },
        },
        seriesScores: { A: 0, B: 0 },
        sessionScores: { A: 0, B: 0 },
        currentGameIndex: 0,
      },
      format,
      matchCount: 0,
      reconnectTimers: {},
      rematchVotes: new Set(),
      createdAtMs: Date.now(),
    };

    this.rooms.set(roomId, room);
    this.codeToRoomId.set(roomCode, roomId);
    this.playerToRoomId.set(hostPlayerId, roomId);
    return room;
  }

  createRandomRoom(
    playerA: { playerId: string; name: string; country?: PlayerCountry },
    playerB: { playerId: string; name: string; country?: PlayerCountry },
    isBot: boolean,
    fixedGameId?: GameId,
    format?: MatchFormat
  ): ManagedRoom {
    const roomId = crypto.randomUUID();
    const room: ManagedRoom = {
      state: {
        roomId,
        mode: 'random',
        isBot,
        players: {
          A: { playerId: playerA.playerId, name: playerA.name, connected: true, country: playerA.country },
          B: { playerId: playerB.playerId, name: playerB.name, connected: true, country: playerB.country },
        },
        seriesScores: { A: 0, B: 0 },
        sessionScores: { A: 0, B: 0 },
        currentGameIndex: 0,
      },
      format,
      fixedGameId,
      matchCount: 0,
      reconnectTimers: {},
      rematchVotes: new Set(),
      createdAtMs: Date.now(),
    };

    this.rooms.set(roomId, room);
    this.playerToRoomId.set(playerA.playerId, roomId);
    if (!isBot) {
      this.playerToRoomId.set(playerB.playerId, roomId);
    }
    return room;
  }

  joinFriendRoom(
    roomCode: string,
    playerId: string,
    name: string,
    country?: PlayerCountry
  ): { room?: ManagedRoom; error?: string } {
    const roomId = this.codeToRoomId.get(roomCode.toUpperCase());
    if (!roomId) return { error: 'ROOM_NOT_FOUND' };
    const room = this.rooms.get(roomId);
    if (!room) return { error: 'ROOM_NOT_FOUND' };
    if (room.state.players.A.playerId === playerId) return { error: 'ALREADY_IN_ROOM' };
    if (room.state.players.B.playerId) return { error: 'ROOM_FULL' };

    room.state.players.B = { playerId, name, connected: true, country };
    this.playerToRoomId.set(playerId, roomId);
    return { room };
  }

  getRoom(roomId: string): ManagedRoom | undefined {
    return this.rooms.get(roomId);
  }

  getRoomByPlayer(playerId: string): ManagedRoom | undefined {
    const roomId = this.playerToRoomId.get(playerId);
    return roomId ? this.rooms.get(roomId) : undefined;
  }

  getPlayerRole(room: ManagedRoom, playerId: string): PlayerRole | null {
    if (room.state.players.A.playerId === playerId) return 'A';
    if (room.state.players.B.playerId === playerId) return 'B';
    return null;
  }

  markDisconnected(
    playerId: string,
    onGraceExpired: (room: ManagedRoom, role: PlayerRole) => void
  ): { room: ManagedRoom; role: PlayerRole } | null {
    const room = this.getRoomByPlayer(playerId);
    if (!room) return null;
    const role = this.getPlayerRole(room, playerId);
    if (!role) return null;

    room.state.players[role].connected = false;
    if (room.reconnectTimers[role]) {
      clearTimeout(room.reconnectTimers[role]);
    }
    room.reconnectTimers[role] = setTimeout(() => {
      onGraceExpired(room, role);
    }, 20_000);

    return { room, role };
  }

  markReconnected(playerId: string): { room: ManagedRoom; role: PlayerRole } | null {
    const room = this.getRoomByPlayer(playerId);
    if (!room) return null;
    const role = this.getPlayerRole(room, playerId);
    if (!role) return null;

    if (room.reconnectTimers[role]) {
      clearTimeout(room.reconnectTimers[role]);
      delete room.reconnectTimers[role];
    }
    room.state.players[role].connected = true;
    return { room, role };
  }

  deleteRoom(roomId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    if (room.reconnectTimers.A) clearTimeout(room.reconnectTimers.A);
    if (room.reconnectTimers.B) clearTimeout(room.reconnectTimers.B);
    if (room.state.roomCode) {
      this.codeToRoomId.delete(room.state.roomCode);
    }
    this.playerToRoomId.delete(room.state.players.A.playerId);
    if (room.state.players.B.playerId && !room.state.isBot) {
      this.playerToRoomId.delete(room.state.players.B.playerId);
    }
    this.rooms.delete(roomId);
  }

  size(): number {
    return this.rooms.size;
  }
}
