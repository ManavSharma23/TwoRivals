import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  DraftState,
  GameId,
  MatchFormat,
  PlayerCountry,
  PlayerRole,
  ReactionId,
  SeriesProgress,
  SeriesScores,
} from '@tworivals/shared';
import { socket, saveToken } from './lib/socket';
import {
  getPlayerProfile,
  PlayerProfile,
  recordMatchOutcome,
} from './lib/playerProfile';
import { sound } from './lib/sound';
import { soundEngine } from './lib/soundEngine';
import { LobbyPage } from './components/LobbyPage';
import { QueueOverlay } from './components/QueueOverlay';
import { DraftChoreography } from './components/DraftChoreography';
import { GameArena } from './components/GameArena';
import { SeriesModal } from './components/SeriesModal';
import { SeriesTransitionOverlay } from './components/SeriesTransitionOverlay';
import type { ChatMessage } from './components/RivalChatDock';

interface MatchInfo {
  roomId: string;
  opponentName: string;
  yourCountry?: PlayerCountry | null;
  opponentCountry?: PlayerCountry | null;
  sessionScores?: SeriesScores;
  isBot: boolean;
  yourRole: PlayerRole;
  mode: 'random' | 'friend';
}

export default function App() {
  const [guestName, setGuestName] = useState<string>('Connecting...');
  const [playerCountry, setPlayerCountry] = useState<PlayerCountry | null>(null);
  const [profile, setProfile] = useState<PlayerProfile>(() => getPlayerProfile());
  const [connState, setConnState] = useState<'connecting' | 'connected' | 'reconnecting'>(() =>
    socket.connected ? 'connected' : 'connecting'
  );
  const [slowWakeUp, setSlowWakeUp] = useState(false);
  const [onlineCount, setOnlineCount] = useState<number>(0);
  const [activeMatches, setActiveMatches] = useState<number>(0);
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
    from?: string;
    senderName: string;
    senderFlag?: string;
    text: string;
    ts: number;
  } | null>(null);
  const [roomChatLog, setRoomChatLog] = useState<ChatMessage[]>([]);
  const [incomingEmote, setIncomingEmote] = useState<{
    emote: string;
    ts: number;
  } | null>(null);
  const [seriesTransition, setSeriesTransition] = useState<{
    mode: 'lets_go' | 'intermission';
    progress: SeriesProgress;
  } | null>(null);
  const yourRoleRef = useRef<PlayerRole | null>(null);
  const autoJoinedUrlCodeRef = useRef(false);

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
      if (!autoJoinedUrlCodeRef.current) {
        try {
          const urlParams = new URLSearchParams(window.location.search);
          const code = (urlParams.get('room') ?? '').trim().toUpperCase();
          if (/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {
            autoJoinedUrlCodeRef.current = true;
            socket.emit('join_room', { roomCode: code });
            urlParams.delete('room');
            const nextSearch = urlParams.toString();
            const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`;
            window.history.replaceState({}, '', cleanUrl);
          }
        } catch {
          /* ignore URL parsing issues */
        }
      }
    });

    socket.on('disconnect', () => {
      setConnState('reconnecting');
    });

    socket.on(
      'session_init',
      (data: { playerId: string; token: string; guestName: string; country?: PlayerCountry }) => {
        saveToken(data.token);
        setGuestName(data.guestName);
        if (data.country) setPlayerCountry(data.country);
      }
    );

    socket.on('online_count', (data: { count: number; activeMatches?: number }) => {
      setOnlineCount(data.count);
      if (typeof data.activeMatches === 'number') setActiveMatches(data.activeMatches);
    });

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
      setRoomChatLog([]);
      yourRoleRef.current = data.yourRole;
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
        sessionScores?: SeriesScores;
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
        if (data.sessionScores) {
          setMatch((prev) => (prev ? { ...prev, sessionScores: data.sessionScores } : null));
        }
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
        sessionScores?: SeriesScores;
        seriesWinner: PlayerRole | null;
        seriesProgress?: SeriesProgress;
      }) => {
        const role = yourRoleRef.current ?? 'A';
        if (data.seriesWinner || data.winner) {
          const outcome =
            data.winner === 'draw' ? 'draw' : data.winner === role ? 'win' : 'loss';
          setProfile(recordMatchOutcome(outcome));
        }
        if (data.sessionScores) {
          setMatch((prev) => (prev ? { ...prev, sessionScores: data.sessionScores } : null));
        }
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

    socket.on(
      'room:chat',
      (data: { from?: string; senderName: string; senderFlag?: string; text: string; ts: number }) => {
        const msgObj: ChatMessage = {
          id: `${Date.now()}-${Math.random()}`,
          sender: data.from === 'system' ? 'system' : 'rival',
          senderName: data.senderName,
          senderFlag: data.senderFlag,
          text: data.text,
          ts: data.ts ?? Date.now(),
        };
        setRoomChatLog((prev) => [...prev.slice(-49), msgObj]);
        setIncomingChat({
          from: data.from,
          senderName: data.senderName,
          senderFlag: data.senderFlag,
          text: data.text,
          ts: data.ts ?? Date.now(),
        });
      }
    );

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
              ? 'min-h-[100dvh] w-full overflow-x-hidden bg-[#0D1110] text-[#F3F6F5] font-inter'
              : 'min-h-[100dvh] overflow-x-hidden flex flex-col items-center justify-center p-3 sm:p-6 bg-[#0D1110] text-[#F3F6F5] font-inter'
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
              yourCountry={match.yourCountry ?? playerCountry}
              opponentCountry={match.opponentCountry}
              seriesScores={activeGame.seriesScores}
              sessionScores={match.sessionScores}
              seriesProgress={activeGame.seriesProgress}
              seriesWinner={seriesWinner}
              lastGameWinner={activeGame.lastWinner}
              rematchVotes={rematchVotes}
              lastReaction={lastReaction}
              incomingChat={incomingChat}
              initialMessages={roomChatLog}
              incomingEmote={incomingEmote}
              turnDeadlineMs={turnDeadlineMs}
              opponentStatus={opponentStatus}
              isBot={match.isBot}
              onMove={(move) => socket.emit('make_move', { roomId: match.roomId, move })}
              onReaction={(reactionId: ReactionId) =>
                socket.emit('send_reaction', { roomId: match.roomId, reactionId })
              }
              onSendChat={(text) => {
                setRoomChatLog((prev) => [
                  ...prev.slice(-49),
                  {
                    id: `${Date.now()}-${Math.random()}`,
                    sender: 'you',
                    senderName: 'You',
                    senderFlag: (match.yourCountry ?? playerCountry)?.countryFlag,
                    text,
                    ts: Date.now(),
                  },
                ]);
                socket.emit('room:chat', { roomId: match.roomId, text });
              }}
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
              yourCountry={match.yourCountry ?? playerCountry}
              opponentCountry={match.opponentCountry}
              messages={roomChatLog}
              onSendChat={(text) => {
                setRoomChatLog((prev) => [
                  ...prev.slice(-49),
                  {
                    id: `${Date.now()}-${Math.random()}`,
                    sender: 'you',
                    senderName: 'You',
                    senderFlag: (match.yourCountry ?? playerCountry)?.countryFlag,
                    text,
                    ts: Date.now(),
                  },
                ]);
                socket.emit('room:chat', { roomId: match.roomId, text });
              }}
              onSendEmote={(emote) => socket.emit('room:emote', { roomId: match.roomId, emote })}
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
              sessionScores={match.sessionScores}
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
            activeMatches={activeMatches}
            playerCountry={playerCountry}
            profile={profile}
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
