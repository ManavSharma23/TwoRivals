import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DraftState,
  GameId,
  MatchFormat,
  PlayerRole,
  ReactionId,
  SeriesProgress,
  SeriesScores,
} from '@tworivals/shared';
import { socket, saveToken } from './lib/socket';
import { sound } from './lib/sound';
import { LobbyPage } from './components/LobbyPage';
import { QueueOverlay } from './components/QueueOverlay';
import { DraftBoard } from './components/DraftBoard';
import { GameArena } from './components/GameArena';
import { SeriesModal } from './components/SeriesModal';

interface MatchInfo {
  roomId: string;
  opponentName: string;
  isBot: boolean;
  yourRole: PlayerRole;
  mode: 'random' | 'friend';
}

export default function App() {
  const [guestName, setGuestName] = useState<string>('Connecting...');
  const [onlineCount, setOnlineCount] = useState<number>(0);
  const [queueWaiting, setQueueWaiting] = useState(false);
  const [queueElapsed, setQueueElapsed] = useState(0);
  const [queueCount, setQueueCount] = useState(1);
  const [queuedGameId, setQueuedGameId] = useState<GameId | null>(null);
  const [createdRoomCode, setCreatedRoomCode] = useState<string | null>(null);
  const [match, setMatch] = useState<MatchInfo | null>(null);
  const [draft, setDraft] = useState<DraftState | null>(null);
  const [activeGame, setActiveGame] = useState<{
    gameId: GameId;
    publicState: any;
    seriesScores: SeriesScores;
    seriesProgress?: SeriesProgress | null;
    lastWinner?: PlayerRole | 'draw' | null;
  } | null>(null);
  const [seriesWinner, setSeriesWinner] = useState<PlayerRole | null>(null);
  const pendingSeriesWinnerRef = useRef<PlayerRole | null>(null);
  const seriesFallbackTimerRef = useRef<number | null>(null);

  const flushPendingSeriesWinner = useCallback(() => {
    if (seriesFallbackTimerRef.current !== null) {
      window.clearTimeout(seriesFallbackTimerRef.current);
      seriesFallbackTimerRef.current = null;
    }
    const sw = pendingSeriesWinnerRef.current;
    if (sw) {
      pendingSeriesWinnerRef.current = null;
      setSeriesWinner(sw);
    }
  }, []);
  const [lastReaction, setLastReaction] = useState<string | null>(null);
  const [turnDeadlineMs, setTurnDeadlineMs] = useState<number | null>(null);
  const [opponentStatus, setOpponentStatus] = useState<{
    status: 'active' | 'reconnecting' | 'left';
    graceSec?: number;
  }>({ status: 'active' });
  const [rematchVotes, setRematchVotes] = useState<PlayerRole[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (opponentStatus.status !== 'reconnecting') return;
    const id = window.setInterval(() => {
      setOpponentStatus((prev) =>
        prev.status === 'reconnecting'
          ? { ...prev, graceSec: Math.max(0, (prev.graceSec ?? 1) - 1) }
          : prev
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [opponentStatus.status]);

  useEffect(() => {
    socket.connect();

    socket.on('session_init', (data: { playerId: string; token: string; guestName: string }) => {
      saveToken(data.token);
      setGuestName(data.guestName);
    });

    socket.on('online_count', (data: { count: number }) => setOnlineCount(data.count));

    socket.on('queue_status', (data: { waiting: boolean; elapsedSec: number; waitingCount?: number }) => {
      setQueueWaiting(data.waiting);
      setQueueElapsed(data.elapsedSec);
      if (typeof data.waitingCount === 'number') setQueueCount(data.waitingCount);
    });

    socket.on('room_created', (data: { roomCode: string; roomId: string }) => {
      setCreatedRoomCode(data.roomCode);
      setErrorMsg(null);
    });

    socket.on('match_found', (data: MatchInfo) => {
      setQueueWaiting(false);
      setQueuedGameId(null);
      setCreatedRoomCode(null);
      setErrorMsg(null);
      setSeriesWinner(null);
      setActiveGame(null);
      setTurnDeadlineMs(null);
      setOpponentStatus({ status: 'active' });
      setRematchVotes([]);
      setMatch(data);
    });

    socket.on('draft_update', (data: DraftState) => {
      setDraft(data);
    });

    socket.on(
      'game_start',
      (data: {
        gameId: GameId;
        seriesScores: SeriesScores;
        seriesProgress?: SeriesProgress;
        publicState: any;
        deadlineMs?: number;
      }) => {
        if (seriesFallbackTimerRef.current !== null) {
          window.clearTimeout(seriesFallbackTimerRef.current);
          seriesFallbackTimerRef.current = null;
        }
        pendingSeriesWinnerRef.current = null;
        setSeriesWinner(null);
        setDraft(null);
        setRematchVotes([]);
        setOpponentStatus({ status: 'active' });
        setTurnDeadlineMs(data.deadlineMs ?? null);
        setActiveGame({
          gameId: data.gameId,
          publicState: data.publicState,
          seriesScores: data.seriesScores,
          seriesProgress: data.seriesProgress ?? null,
          lastWinner: null,
        });
      }
    );

    socket.on('state_update', (data: { gameId: GameId; publicState: any; deadlineMs?: number }) => {
      if (typeof data.deadlineMs === 'number') setTurnDeadlineMs(data.deadlineMs);
      setActiveGame((prev) =>
        prev ? { ...prev, gameId: data.gameId, publicState: data.publicState } : null
      );
    });

    socket.on(
      'game_over',
      (data: {
        gameId?: GameId;
        winner: PlayerRole | 'draw';
        seriesScores: SeriesScores;
        seriesWinner: PlayerRole | null;
        seriesProgress?: SeriesProgress;
      }) => {
        setActiveGame((prev) =>
          prev
            ? {
                ...prev,
                seriesScores: data.seriesScores,
                seriesProgress: data.seriesProgress ?? prev.seriesProgress,
                lastWinner: data.winner,
              }
            : null
        );
        if (data.seriesWinner) {
          pendingSeriesWinnerRef.current = data.seriesWinner;
          if (seriesFallbackTimerRef.current !== null) {
            window.clearTimeout(seriesFallbackTimerRef.current);
          }
          seriesFallbackTimerRef.current = window.setTimeout(() => {
            flushPendingSeriesWinner();
          }, 5000);
        }
      }
    );

    socket.on('reaction_received', (data: { reactionId: string }) => {
      setLastReaction(data.reactionId);
      setTimeout(() => setLastReaction(null), 2500);
    });

    socket.on('rematch_status', (data: { votedBy?: PlayerRole[] }) => {
      setRematchVotes(data.votedBy ?? []);
    });

    socket.on('opponent_status', (data: { status: string; graceRemainingSec?: number }) => {
      if (data.status === 'reconnecting') {
        setOpponentStatus({ status: 'reconnecting', graceSec: data.graceRemainingSec ?? 20 });
      } else if (data.status === 'reconnected') {
        setOpponentStatus({ status: 'active' });
      } else if (data.status === 'left') {
        sound.win();
        setOpponentStatus({ status: 'left' });
      }
    });

    socket.on('error', (data: { code: string; message: string }) => {
      setErrorMsg(data.message);
    });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, []);

  if (match) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6 bg-[#0D1110] text-[#F3F6F5] font-inter">
        {activeGame ? (
          <GameArena
            gameId={activeGame.gameId}
            publicState={activeGame.publicState}
            yourRole={match.yourRole}
            opponentName={match.opponentName}
            seriesScores={activeGame.seriesScores}
            seriesProgress={activeGame.seriesProgress}
            seriesWinner={seriesWinner}
            lastGameWinner={activeGame.lastWinner}
            lastReaction={lastReaction}
            turnDeadlineMs={turnDeadlineMs}
            opponentStatus={opponentStatus}
            isBot={match.isBot}
            onMove={(move) => socket.emit('make_move', { roomId: match.roomId, move })}
            onReaction={(reactionId: ReactionId) =>
              socket.emit('send_reaction', { roomId: match.roomId, reactionId })
            }
            onRevealComplete={flushPendingSeriesWinner}
            onSeriesRematch={() => socket.emit('rematch_vote', { roomId: match.roomId })}
            onNextSeriesGame={() => socket.emit('next_series_game', { roomId: match.roomId })}
            onSimOutcome={(outcome) =>
              socket.emit('series_sim_outcome', { roomId: match.roomId, outcome })
            }
            onLeave={() => {
              if (seriesFallbackTimerRef.current !== null) {
                window.clearTimeout(seriesFallbackTimerRef.current);
                seriesFallbackTimerRef.current = null;
              }
              pendingSeriesWinnerRef.current = null;
              socket.emit('leave_room', { roomId: match.roomId });
              setMatch(null);
              setActiveGame(null);
              setDraft(null);
              setOpponentStatus({ status: 'active' });
            }}
          />
        ) : draft ? (
          <DraftBoard
            draft={draft}
            yourRole={match.yourRole}
            opponentName={match.opponentName}
            onVoteFormat={(format) =>
              socket.emit('vote_format', { roomId: match.roomId, format })
            }
            onDraftAction={(gameId) =>
              socket.emit('draft_action', { roomId: match.roomId, gameId })
            }
            onDraftControl={(action) =>
              socket.emit('draft_control', { roomId: match.roomId, action })
            }
          />
        ) : (
          <div className="text-navy-300">Preparing match...</div>
        )}

        {opponentStatus.status === 'left' && (
          <div className="animate-modal-fade-in fixed inset-0 bg-[#0D1110]/85 backdrop-blur-sm flex items-center justify-center p-6 z-50 font-inter">
            <div className="animate-modal-card-in max-w-sm w-full bg-[#141918] border border-[#246E61] rounded-[20px] p-6 text-center space-y-4">
              <h2 className="font-grotesk text-2xl font-extrabold text-[#32E6C5]">
                Opponent left, you win!
              </h2>
              <p className="text-xs text-[#8C9895]">
                {match.opponentName} forfeited the match by leaving the room.
              </p>
              <button
                type="button"
                onClick={() => {
                  setMatch(null);
                  setActiveGame(null);
                  setDraft(null);
                  setSeriesWinner(null);
                  setOpponentStatus({ status: 'active' });
                }}
                className="w-full h-11 rounded-[12px] bg-[#32E6C5] hover:bg-[#49ebd0] text-[#0B1210] text-sm font-bold transition-colors cursor-pointer"
              >
                Back to lobby
              </button>
            </div>
          </div>
        )}

        {seriesWinner && activeGame && (
          <SeriesModal
            seriesWinner={seriesWinner}
            yourRole={match.yourRole}
            opponentName={match.opponentName}
            seriesScores={activeGame.seriesScores}
            seriesProgress={activeGame.seriesProgress}
            revealedWord={
              activeGame.gameId === 'wordle_race'
                ? activeGame.publicState?.targetWord
                : undefined
            }
            isBot={match.isBot}
            rematchVotes={rematchVotes}
            onRematch={() => {
              sound.click();
              if (match.isBot) setSeriesWinner(null);
              socket.emit('rematch_vote', { roomId: match.roomId });
            }}
            onNextStranger={() => {
              socket.emit('leave_room', { roomId: match.roomId });
              setMatch(null);
              setActiveGame(null);
              setSeriesWinner(null);
              setOpponentStatus({ status: 'active' });
            }}
          />
        )}
      </div>
    );
  }

  return (
    <>
      <LobbyPage
        guestName={guestName}
        onlineCount={onlineCount}
        createdRoomCode={createdRoomCode}
        errorMsg={errorMsg}
        onJoinQueue={(preferBot, gameId, format) => {
          setErrorMsg(null);
          setQueuedGameId(gameId ?? null);
          socket.emit('join_queue', { preferBot, gameId, format });
        }}
        onCreateRoom={(format: MatchFormat) => {
          setErrorMsg(null);
          socket.emit('create_room', { format });
        }}
        onJoinRoom={(roomCode: string) => {
          setErrorMsg(null);
          socket.emit('join_room', { roomCode });
        }}
      />
      {queueWaiting && (
        <QueueOverlay
          elapsedSec={queueElapsed}
          waitingCount={queueCount}
          gameId={queuedGameId}
          onCancel={() => {
            setQueuedGameId(null);
            socket.emit('cancel_queue', {});
          }}
          onPlayBotNow={() => {
            const targetGame = queuedGameId ?? undefined;
            setQueuedGameId(null);
            socket.emit('cancel_queue', {});
            socket.emit('join_queue', { preferBot: true, gameId: targetGame });
          }}
        />
      )}
    </>
  );
}
