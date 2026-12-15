export type BanterTrigger =
  | 'draft_ban_you'
  | 'draft_pick_you'
  | 'draft_ban_bot'
  | 'draft_pick_bot'
  | 'game_big_swing'
  | 'game_close_call'
  | 'game_stolen_pick'
  | 'game_match_point'
  | 'game_win'
  | 'game_loss';

const LINES: Record<BanterTrigger, ((ctx?: { gameName?: string }) => string)[]> = {
  draft_ban_you: [
    (ctx) => `Not letting me have ${ctx?.gameName ?? 'that'}? Smart ban.`,
    (ctx) => `Ouch, I actually wanted ${ctx?.gameName ?? 'that'} 👀`,
    () => 'Banning out my comfort zone, I see.',
  ],
  draft_pick_you: [
    (ctx) => `${ctx?.gameName ?? 'That'}? Bold pick!`,
    () => 'I can live with playing that one.',
    () => 'Interesting choice. Bring your A-game.',
  ],
  draft_ban_bot: [
    (ctx) => `Not letting you have ${ctx?.gameName ?? 'that'} 👀`,
    (ctx) => `Deleting ${ctx?.gameName ?? 'that'} off the board.`,
    () => 'No free wins today.',
  ],
  draft_pick_bot: [
    () => 'My comfort pick.',
    (ctx) => `Locking ${ctx?.gameName ?? 'this'} in. Watch closely.`,
    () => 'This one plays to my circuits.',
  ],
  game_big_swing: [
    () => 'Whoa, nice move!',
    () => 'Clean play.',
    () => 'Okay, respect.',
  ],
  game_close_call: [
    () => 'Too close!',
    () => 'Good block!',
    (ctx) =>
      ctx?.gameName === 'Mini Battleship' ? 'Nooo, my Cruiser!' : 'That was inches away!',
  ],
  game_stolen_pick: [
    () => 'Stealing my own pick? Brutal.',
    () => 'Wait, that was supposed to be MY map!',
  ],
  game_match_point: [
    () => 'Match point — locking in.',
    () => 'Everything comes down to this round.',
  ],
  game_win: [
    () => 'GG! Run it back?',
    () => 'That decider was intense!',
    () => 'Clean series. Well played!',
  ],
  game_loss: [
    () => 'GG! Almost had that comeback.',
    () => 'Took it down to the wire — rematch?',
    () => 'Circuit check passed. Play another?',
  ],
};

let lastSpontaneousAt = 0;

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function pickBotBanter(
  trigger: BanterTrigger,
  ctx?: { gameName?: string },
  force = false
): string | null {
  const now = Date.now();
  const urgent =
    force ||
    trigger === 'game_match_point' ||
    trigger === 'game_stolen_pick' ||
    trigger === 'game_win' ||
    trigger === 'game_loss';

  if (!urgent && now - lastSpontaneousAt < 4500) {
    return null;
  }
  lastSpontaneousAt = now;
  const templates = LINES[trigger];
  return pickRandom(templates)(ctx);
}

export function getBotChatReply(rawText: string): string | null {
  const lower = rawText.trim().toLowerCase();
  if (!lower) return null;

  if (lower === 'gg' || lower.includes('good game')) {
    return pickRandom(['GG! That was fun.', 'GGs! Respect.', 'GG — ready whenever you are!']);
  }
  if (lower === 'gl' || lower.includes('good luck') || lower === 'hf') {
    return pickRandom(['GLHF! May the better tactician win.', 'Good luck! Let’s make it close.']);
  }
  if (lower.includes('nice') || lower.includes('clean')) {
    return pickRandom(['Thanks! You’re keeping me sharp too.', 'Appreciate it 👀']);
  }
  if (lower.includes('wow') || lower.includes('crazy') || lower === '🔥' || lower === '👀') {
    return pickRandom(['Right?! Things heated up fast.', 'Pure chaos — love it 🔥']);
  }
  if (lower.includes('close')) {
    return pickRandom(['One slip and that flips completely!', 'Way too close for comfort 😅']);
  }
  if (lower.includes('rematch')) {
    return pickRandom(['Always down for a runback!', 'Say no more — locking back in.']);
  }
  if (lower === 'hi' || lower === 'hello' || lower === 'hey' || lower === 'yo') {
    return pickRandom(['Hey rival! Ready to battle?', 'Yo! Best of luck in the arena.']);
  }
  return Math.random() < 0.65
    ? pickRandom([
        'Locked in 👀',
        'I hear you — let’s see what the board says!',
        'Focusing on the next move 🔥',
      ])
    : null;
}
