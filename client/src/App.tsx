import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DraftState,
  GameId,
  MatchFormat,
  PlayerRole,
  ReactionId,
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
  const [queuedGameId, setQueuedGameId] = useState<GameId | null>(null);
  const [createdRoomCode, setCreatedRoomCode] = useState<string | null>(null);
  const [match, setMatch] = useState<MatchInfo | null>(null);
  const [draft, setDraft] = useState<DraftState | null>(null);
  const [activeGame, setActiveGame] = useState<{
    gameId: GameId;
    publicState: any;
    seriesScores: SeriesScores;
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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    socket.connect();

    socket.on('session_init', (data: { playerId: string; token: string; guestName: string }) => {
      saveToken(data.token);
      setGuestName(data.guestName);
    });

    socket.on('online_count', (data: { count: number }) => setOnlineCount(data.count));

    socket.on('queue_status', (data: { waiting: boolean; elapsedSec: number }) => {
      setQueueWaiting(data.waiting);
      setQueueElapsed(data.elapsedSec);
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
      setMatch(data);
    });

    socket.on('draft_update', (data: DraftState) => {
      setDraft(data);
    });

    socket.on(
      'game_start',
      (data: { gameId: GameId; seriesScores: SeriesScores; publicState: any }) => {
        if (seriesFallbackTimerRef.current !== null) {
          window.clearTimeout(seriesFallbackTimerRef.current);
          seriesFallbackTimerRef.current = null;
        }
        pendingSeriesWinnerRef.current = null;
        setSeriesWinner(null);
        setDraft(null);
        setActiveGame({
          gameId: data.gameId,
          publicState: data.publicState,
          seriesScores: data.seriesScores,
        });
      }
    );

    socket.on('state_update', (data: { gameId: GameId; publicState: any }) => {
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
      }) => {
        setActiveGame((prev) => (prev ? { ...prev, seriesScores: data.seriesScores } : null));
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

    socket.on('opponent_status', (data: { status: string }) => {
      if (data.status === 'left') {
        setMatch(null);
        setDraft(null);
        setActiveGame(null);
        setSeriesWinner(null);
        setErrorMsg('Opponent left the match.');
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
            lastReaction={lastReaction}
            onMove={(move) => socket.emit('make_move', { roomId: match.roomId, move })}
            onReaction={(reactionId: ReactionId) =>
              socket.emit('send_reaction', { roomId: match.roomId, reactionId })
            }
            onRevealComplete={flushPendingSeriesWinner}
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
          />
        ) : (
          <div className="text-navy-300">Preparing match...</div>
        )}

        {seriesWinner && activeGame && (
          <SeriesModal
            seriesWinner={seriesWinner}
            yourRole={match.yourRole}
            opponentName={match.opponentName}
            seriesScores={activeGame.seriesScores}
            revealedWord={
              activeGame.gameId === 'wordle_race'
                ? activeGame.publicState?.targetWord
                : undefined
            }
            onRematch={() => {
              sound.click();
              setSeriesWinner(null);
              socket.emit('rematch_vote', { roomId: match.roomId });
            }}
            onNextStranger={() => {
              socket.emit('leave_room', { roomId: match.roomId });
              setMatch(null);
              setActiveGame(null);
              setSeriesWinner(null);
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
        onJoinQueue={(preferBot, gameId) => {
          setErrorMsg(null);
          setQueuedGameId(gameId ?? null);
          socket.emit('join_queue', { preferBot, gameId });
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
