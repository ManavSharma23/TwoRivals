import { GameId } from '@tworivals/shared';

export interface QueueEntry {
  playerId: string;
  name: string;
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
    onTick: (a: QueueEntry, elapsedSec: number) => void
  ): void {
    this.remove(entry.playerId);

    const fullEntry: QueueEntry = {
      ...entry,
      joinedAtMs: Date.now(),
    };

    const matchIdx = this.queue.findIndex((e) => e.gameId === fullEntry.gameId);
    if (matchIdx !== -1) {
      const [opponent] = this.queue.splice(matchIdx, 1);
      this.clearTimers(opponent);
      onMatchHuman(opponent, fullEntry);
      return;
    }

    fullEntry.tickInterval = setInterval(() => {
      const elapsedSec = Math.floor((Date.now() - fullEntry.joinedAtMs) / 1000);
      onTick(fullEntry, elapsedSec);
    }, 1000);

    fullEntry.botTimer = setTimeout(() => {
      const removed = this.remove(fullEntry.playerId);
      if (removed) {
        onBotFallback(removed);
      }
    }, 15000);

    this.queue.push(fullEntry);
    onTick(fullEntry, 0);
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
