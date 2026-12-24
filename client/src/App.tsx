import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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
import { soundEngine } from './lib/soundEngine';
import { LobbyPage } from './components/LobbyPage';
import { QueueOverlay } from './components/QueueOverlay';
import { DraftChoreography } from './components/DraftChoreography';
import { GameArena } from './components/GameArena';
import { SeriesModal } from './components/SeriesModal';
import { SeriesTransitionOverlay } from './components/SeriesTransitionOverlay';

interface MatchInfo {
  roomId: string;
  opponentName: string;
  isBot: boolean;
  yourRole: PlayerRole;
  mode: 'random' | 'friend';
}

export default function App() {
  const [guestName, setGuestName] = useState<string>('Connecting...');
  const [connState, setConnState] = useState<'connecting' | 'connected' | 'reconnecting'>(() =>
    socket.connected ? 'connected' : 'connecting'
  );
  const [slowWakeUp, setSlowWakeUp] = useState(false);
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
  const [botDraftFlow, setBotDraftFlow] = useState(false);
  const [incomingChat, setIncomingChat] = useState<{
    senderName: string;
    text: string;
    ts: number;
  } | null>(null);
  const [incomingEmote, setIncomingEmote] = useState<{
    emote: string;
    ts: number;
  } | null>(null);
  const [seriesTransition, setSeriesTransition] = useState<{
    mode: 'lets_go' | 'intermission';
    progress: SeriesProgress;
  } | null>(null);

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
    if (connState === 'connected') {
      setSlowWakeUp(false);
      return;
    }
    const id = window.setTimeout(() => setSlowWakeUp(true), 4000);
    return () => window.clearTimeout(id);
  }, [connState]);

  useEffect(() => {
    socket.connect();

    socket.on('connect', () => {
      setConnState('connected');
      setSlowWakeUp(false);
    });

    socket.on('disconnect', () => {
      setConnState('reconnecting');
    });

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
      if (seriesFallbackTimerRef.current !== null) {
        window.clearTimeout(seriesFallbackTimerRef.current);
        seriesFallbackTimerRef.current = null;
      }
      pendingSeriesWinnerRef.current = null;
      setSeriesWinner(null);
      setRematchVotes([]);
      setActiveGame(null);
      setSeriesTransition(null);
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
        setBotDraftFlow(false);
        setRematchVotes([]);
        setOpponentStatus({ status: 'active' });
        setTurnDeadlineMs(data.deadlineMs ?? null);
        if (data.seriesProgress?.isDraftSeries) {
          setSeriesTransition({
            mode: data.seriesProgress.currentGameIndex === 0 && data.seriesProgress.history.length === 0
              ? 'lets_go'
              : 'intermission',
            progress: data.seriesProgress,
          });
        } else {
          setSeriesTransition(null);
        }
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
        const usesDedicatedEndScreen =
          data.gameId === 'gods_trump_clash' ||
          data.gameId === 'chess' ||
          data.gameId === 'wordle_race';
        if (data.seriesWinner && (!usesDedicatedEndScreen || data.seriesProgress?.isDraftSeries)) {
          pendingSeriesWinnerRef.current = data.seriesWinner;
          if (!usesDedicatedEndScreen) {
            if (seriesFallbackTimerRef.current !== null) {
              window.clearTimeout(seriesFallbackTimerRef.current);
            }
            seriesFallbackTimerRef.current = window.setTimeout(() => {
              flushPendingSeriesWinner();
            }, 5000);
          }
        }
      }
    );

    socket.on('reaction_received', (data: { reactionId: string }) => {
      setLastReaction(data.reactionId);
      setTimeout(() => setLastReaction(null), 2500);
    });

    socket.on('room:chat', (data: { senderName: string; text: string; ts: number }) => {
      setIncomingChat({ senderName: data.senderName, text: data.text, ts: data.ts ?? Date.now() });
    });

    socket.on('room:emote', (data: { emote: string }) => {
      setIncomingEmote({ emote: data.emote, ts: Date.now() });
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

  const viewKey =
    botDraftFlow && (!match || !activeGame)
      ? 'bot-draft'
      : match
        ? activeGame
          ? `match-game-${activeGame.gameId}`
          : draft
            ? 'match-draft'
            : 'match-prep'
        : 'lobby';

  return (
    <>
      <AnimatePresence>
        {connState !== 'connected' && (
          <motion.div
            key="server-conn-banner"
            initial={{ opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -14 }}
            transition={{ duration: 0.2 }}
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed top-3 left-1/2 -translate-x-1/2 z-[200] px-4 py-2 rounded-full bg-[#101816]/95 backdrop-blur-md border border-[#246E61]/80 shadow-xl flex items-center gap-2.5 text-xs font-semibold text-[#F3F6F5] max-w-[92vw]"
          >
            <span
              className="w-3.5 h-3.5 rounded-full border-2 border-[#32E6C5]/30 border-t-[#32E6C5] animate-spin shrink-0"
              aria-hidden="true"
            />
            <span className="truncate">
              {connState === 'reconnecting'
                ? slowWakeUp
                  ? 'Reconnecting — waking up free game server...'
                  : 'Reconnecting...'
                : slowWakeUp
                  ? 'Waking up free game server — first load can take ~30 seconds...'
                  : 'Connecting to TwoRivals server...'}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
      {botDraftFlow && (!match || !activeGame) ? (
        <motion.div
          key={viewKey}
          initial={{ opacity: 0, y: 12, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10, scale: 0.985 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        >
          <DraftChoreography
            initialMode="bot_format_select"
            draft={draft}
            yourRole={match?.yourRole ?? 'A'}
            opponentName={match?.opponentName ?? 'AtlasBot'}
            isBot={true}
            onSelectBotFormat={(fmt) => {
              setErrorMsg(null);
              socket.emit('join_queue', { preferBot: true, format: fmt });
            }}
            onVoteFormat={(format) => {
              if (match) socket.emit('vote_format', { roomId: match.roomId, format });
            }}
            onDraftAction={(gameId) => {
              if (match) socket.emit('draft_action', { roomId: match.roomId, gameId });
            }}
            onDraftControl={(action) => {
              if (match) socket.emit('draft_control', { roomId: match.roomId, action });
            }}
            onLeave={() => {
              if (match) socket.emit('leave_room', { roomId: match.roomId });
              setBotDraftFlow(false);
              setMatch(null);
              setActiveGame(null);
              setDraft(null);
              setSeriesTransition(null);
              setOpponentStatus({ status: 'active' });
            }}
          />
        </motion.div>
      ) : match ? (
        <motion.div
          key={viewKey}
          initial={{ opacity: 0, y: 12, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10, scale: 0.985 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className={
            (!activeGame && draft && draft.phase !== 'format_vote') ||
            activeGame?.gameId === 'rps' ||
            activeGame?.gameId === 'tic_tac_toe' ||
            activeGame?.gameId === 'chess' ||
            activeGame?.gameId === 'wordle_race'
              ? 'min-h-[100dvh] w-full bg-[#0D1110] text-[#F3F6F5] font-inter'
              : 'min-h-screen flex flex-col items-center justify-center p-4 sm:p-6 bg-[#0D1110] text-[#F3F6F5] font-inter'
          }
          style={{
            backgroundImage: 'radial-gradient(rgba(243, 246, 245, 0.04) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        >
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
              rematchVotes={rematchVotes}
              lastReaction={lastReaction}
              incomingChat={incomingChat}
              incomingEmote={incomingEmote}
              turnDeadlineMs={turnDeadlineMs}
              opponentStatus={opponentStatus}
              isBot={match.isBot}
              onMove={(move) => socket.emit('make_move', { roomId: match.roomId, move })}
              onReaction={(reactionId: ReactionId) =>
                socket.emit('send_reaction', { roomId: match.roomId, reactionId })
              }
              onSendChat={(text) =>
                socket.emit('room:chat', { roomId: match.roomId, text })
              }
              onSendEmote={(emote) =>
                socket.emit('room:emote', { roomId: match.roomId, emote })
              }
              onRevealComplete={flushPendingSeriesWinner}
              onSeriesRematch={() => socket.emit('rematch_vote', { roomId: match.roomId })}
              onNextSeriesGame={() => {
                soundEngine.whoosh();
                socket.emit('next_series_game', { roomId: match.roomId });
              }}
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
                setBotDraftFlow(false);
                setSeriesTransition(null);
                setOpponentStatus({ status: 'active' });
              }}
            />
          ) : draft ? (
            <DraftChoreography
              initialMode="online_veto"
              draft={draft}
              yourRole={match.yourRole}
              opponentName={match.opponentName}
              isBot={match.isBot}
              onSelectBotFormat={() => {}}
              onVoteFormat={(format) =>
                socket.emit('vote_format', { roomId: match.roomId, format })
              }
              onDraftAction={(gameId) =>
                socket.emit('draft_action', { roomId: match.roomId, gameId })
              }
              onDraftControl={(action) =>
                socket.emit('draft_control', { roomId: match.roomId, action })
              }
              onLeave={() => {
                socket.emit('leave_room', { roomId: match.roomId });
                setMatch(null);
                setActiveGame(null);
                setDraft(null);
                setBotDraftFlow(false);
                setSeriesTransition(null);
                setOpponentStatus({ status: 'active' });
              }}
            />
          ) : (
            <div className="text-sm font-semibold text-[#8C9895]">Preparing match…</div>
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

          {seriesTransition && (
            <SeriesTransitionOverlay
              mode={seriesTransition.mode}
              progress={seriesTransition.progress}
              yourRole={match.yourRole}
              opponentName={match.opponentName}
              onComplete={() => setSeriesTransition(null)}
            />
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
        </motion.div>
      ) : (
        <motion.div
          key={viewKey}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        >
          <LobbyPage
            guestName={guestName}
            onlineCount={onlineCount}
            createdRoomCode={createdRoomCode}
            errorMsg={errorMsg}
            onStartBotDraft={() => {
              soundEngine.whoosh();
              setErrorMsg(null);
              setBotDraftFlow(true);
            }}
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
        </motion.div>
      )}
    </AnimatePresence>
    </>
  );
}
