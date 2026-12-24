import { GameId, MatchFormat, PlayerCountry, PlayerRole } from '@tworivals/shared';

export interface QueueEntry {
  playerId: string;
  name: string;
  country?: PlayerCountry;
  socketId: string;
  joinedAtMs: number;
  gameId?: GameId;
  botTimer?: ReturnType<typeof setTimeout>;
  tickInterval?: ReturnType<typeof setInterval>;
}

export class MatchmakingQueue {
  private readonly queue: QueueEntry[] = [];

  enqueue(
    entry: Omit<QueueEntry, 'joinedAtMs'>,
    onMatchHuman: (a: QueueEntry, b: QueueEntry) => void,
    onBotFallback: (a: QueueEntry) => void,
    onTick: (a: QueueEntry, elapsedSec: number, waitingCount: number) => void,
    isSocketAlive?: (socketId: string) => boolean
  ): void {
    this.remove(entry.playerId);

    const fullEntry: QueueEntry = {
      ...entry,
      joinedAtMs: Date.now(),
    };

    // Prune any disconnected entries first and look for a live human match for the same mode/gameId
    let matchIdx = -1;
    for (let i = 0; i < this.queue.length; i++) {
      const candidate = this.queue[i];
      if (isSocketAlive && !isSocketAlive(candidate.socketId)) {
        this.clearTimers(candidate);
        this.queue.splice(i, 1);
        i--;
        continue;
      }
      if (candidate.playerId !== fullEntry.playerId && candidate.gameId === fullEntry.gameId) {
        matchIdx = i;
        break;
      }
    }

    if (matchIdx !== -1) {
      const [opponent] = this.queue.splice(matchIdx, 1);
      this.clearTimers(opponent);
      onMatchHuman(opponent, fullEntry);
      return;
    }

    this.queue.push(fullEntry);

    fullEntry.tickInterval = setInterval(() => {
      const elapsedSec = Math.floor((Date.now() - fullEntry.joinedAtMs) / 1000);
      onTick(fullEntry, elapsedSec, this.getWaitingCount(fullEntry.gameId));
    }, 1000);

    fullEntry.botTimer = setTimeout(() => {
      const removed = this.remove(fullEntry.playerId);
      if (removed) {
        onBotFallback(removed);
      }
    }, 15000);

    onTick(fullEntry, 0, this.getWaitingCount(fullEntry.gameId));
  }

  getWaitingCount(gameId?: GameId): number {
    return this.queue.filter((e) => e.gameId === gameId).length;
  }

  remove(playerId: string): QueueEntry | null {
    const idx = this.queue.findIndex((e) => e.playerId === playerId);
    if (idx === -1) return null;
    const [entry] = this.queue.splice(idx, 1);
    this.clearTimers(entry);
    return entry;
  }

  private clearTimers(entry: QueueEntry): void {
    if (entry.botTimer) clearTimeout(entry.botTimer);
    if (entry.tickInterval) clearInterval(entry.tickInterval);
  }

  size(): number {
    return this.queue.length;
  }
}
