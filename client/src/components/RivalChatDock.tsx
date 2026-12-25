import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageSquare, Send, VolumeX, Volume2, X, ChevronUp } from 'lucide-react';

export interface ChatMessage {
  id: string;
  sender: 'you' | 'rival' | 'system';
  senderName: string;
  senderFlag?: string;
  text: string;
  ts: number;
}

interface Props {
  messages: ChatMessage[];
  opponentName: string;
  chatMuted: boolean;
  onToggleChatMute: () => void;
  onSendChat: (text: string) => void;
  onSendEmote: (emote: string) => void;
  quickEmotes: { id: string; label: string }[];
  emoteCooldown: boolean;
}

export function RivalChatDock({
  messages,
  opponentName,
  chatMuted,
  onToggleChatMute,
  onSendChat,
  onSendEmote,
  quickEmotes,
  emoteCooldown,
}: Props) {
  const [open, setOpen] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const seenCountRef = useRef(messages.length);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (messages.length > seenCountRef.current) {
      if (!open && !chatMuted) {
        const added = messages.slice(seenCountRef.current).filter((m) => m.sender === 'rival').length;
        if (added > 0) setUnreadCount((c) => c + added);
      }
      seenCountRef.current = messages.length;
    }
    if (open) {
      setUnreadCount(0);
      feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open, chatMuted]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draftText.trim();
    if (!clean) return;
    onSendChat(clean);
    setDraftText('');
  };

  return (
    <div className="w-full max-w-4xl mx-auto pt-3 flex flex-col items-center gap-2.5 font-inter">
      {/* Quick-Reaction Emote Strip + Chat Drawer Toggle */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {quickEmotes.map((item) => (
          <motion.button
            key={item.id}
            type="button"
            disabled={emoteCooldown}
            whileHover={!emoteCooldown ? { y: -2 } : undefined}
            whileTap={!emoteCooldown ? { scale: 0.94 } : undefined}
            onClick={() => onSendEmote(item.label)}
            className="h-9 px-3.5 rounded-full bg-[#141918] hover:bg-[#1C2321] disabled:opacity-45 border border-[#252D2B] hover:border-[#32E6C5]/55 text-xs font-semibold text-[#F3F6F5] transition-colors cursor-pointer"
          >
            {item.label}
          </motion.button>
        ))}

        <motion.button
          type="button"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => {
            setOpen((v) => !v);
            setUnreadCount(0);
          }}
          className={`relative h-9 px-3.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            open
              ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
              : 'bg-[#141918] border-[#252D2B] hover:border-[#3A4744] text-[#F3F6F5]'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Rival Chat</span>
          <ChevronUp
            className={`w-3.5 h-3.5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
          {unreadCount > 0 && !open && (
            <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-[#32E6C5] text-[#0B1210] text-[10px] font-black tabular-nums">
              {unreadCount}
            </span>
          )}
        </motion.button>
      </div>

      {/* Expandable Compact Chat Panel (Slide-Up on Mobile & Desktop) */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            className="w-full max-w-md bg-[#141918] border border-[#252D2B] rounded-[16px] p-3.5 shadow-2xl flex flex-col gap-2.5"
          >
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#32E6C5]" />
                <span className="font-grotesk text-xs font-extrabold uppercase tracking-wider text-[#F3F6F5]">
                  Chat vs {opponentName}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onToggleChatMute}
                  title={chatMuted ? 'Unmute Chat' : 'Mute Chat'}
                  aria-label={chatMuted ? 'Unmute chat' : 'Mute chat'}
                  className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                    chatMuted
                      ? 'bg-[#251312] border-[#F26457]/60 text-[#F26457]'
                      : 'bg-[#101413] border-[#222A28] text-[#8C9895] hover:text-[#F3F6F5]'
                  }`}
                >
                  {chatMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close chat"
                  className="w-7 h-7 rounded-lg bg-[#101413] border border-[#222A28] text-[#8C9895] hover:text-[#F3F6F5] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Recessed Message Feed */}
            <div className="h-40 overflow-y-auto rounded-[12px] bg-[#101413] border border-[#222A28] p-2.5 space-y-1.5 text-xs">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-3 gap-1">
                  <span className="text-[#32E6C5] font-bold text-xs">Chat Ready</span>
                  <span className="text-[#8C9895] text-[11px] leading-snug">
                    Say glhf below or tap a quick reaction pill above to break the ice.
                  </span>
                </div>
              ) : (
                messages.map((msg) => {
                  if (msg.sender === 'system') {
                    return (
                      <div key={msg.id} className="text-[11px] text-[#8C9895] italic px-1">
                        • {msg.text}
                      </div>
                    );
                  }
                  const isYou = msg.sender === 'you';
                  return (
                    <div key={msg.id} className="leading-relaxed px-1 break-words">
                      <span
                        className={`font-bold mr-1.5 ${
                          isYou ? 'text-[#32E6C5]' : 'text-[#E8A838]'
                        }`}
                      >
                        {msg.senderFlag ? `${msg.senderFlag} ` : ''}
                        {isYou ? 'You' : msg.senderName}:
                      </span>
                      <span className="text-[#F3F6F5]">{msg.text}</span>
                    </div>
                  );
                })
              )}
              <div ref={feedEndRef} />
            </div>

            {/* Single-line Chat Input with Accessible Label */}
            <form onSubmit={handleSubmit} className="space-y-1">
              <label htmlFor="rival-chat-input" className="block text-[10px] font-bold uppercase tracking-wider text-[#8C9895] px-0.5">
                Message {opponentName}
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="rival-chat-input"
                  type="text"
                  maxLength={200}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder={chatMuted ? 'Chat muted (unmute to receive)...' : 'Type a message...'}
                  className="flex-1 h-9 px-3 rounded-[10px] bg-[#101413] border border-[#222A28] focus:border-[#32E6C5] focus:outline-none text-xs text-[#F3F6F5] placeholder:text-[#8C9895]"
                />
                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.95 }}
                  disabled={!draftText.trim()}
                  title={!draftText.trim() ? 'Type a message first to send' : 'Send message'}
                  aria-label="Send message"
                  className="h-9 px-3 rounded-[10px] bg-[#32E6C5] hover:bg-[#49ebd0] disabled:opacity-40 text-[#0B1210] font-bold text-xs flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                >
                  <Send className="w-3.5 h-3.5" />
                </motion.button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
