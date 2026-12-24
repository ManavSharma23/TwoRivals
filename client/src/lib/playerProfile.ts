import { sanitizeDisplayText } from '@tworivals/shared';

const PROFILE_KEY = 'tworivals:profile';

export interface PlayerProfile {
  nickname: string;
  wins: number;
  losses: number;
  draws: number;
  matches: number;
  currentStreak: number;
  bestStreak: number;
}

const DEFAULT_PROFILE: PlayerProfile = {
  nickname: '',
  wins: 0,
  losses: 0,
  draws: 0,
  matches: 0,
  currentStreak: 0,
  bestStreak: 0,
};

export function getPlayerProfile(): PlayerProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE };
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    return {
      nickname: typeof parsed.nickname === 'string' ? sanitizeDisplayText(parsed.nickname, 20) : '',
      wins: typeof parsed.wins === 'number' && parsed.wins >= 0 ? parsed.wins : 0,
      losses: typeof parsed.losses === 'number' && parsed.losses >= 0 ? parsed.losses : 0,
      draws: typeof parsed.draws === 'number' && parsed.draws >= 0 ? parsed.draws : 0,
      matches: typeof parsed.matches === 'number' && parsed.matches >= 0 ? parsed.matches : 0,
      currentStreak:
        typeof parsed.currentStreak === 'number' && parsed.currentStreak >= 0
          ? parsed.currentStreak
          : 0,
      bestStreak:
        typeof parsed.bestStreak === 'number' && parsed.bestStreak >= 0 ? parsed.bestStreak : 0,
    };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

function savePlayerProfile(profile: PlayerProfile): PlayerProfile {
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    /* ignore storage limits */
  }
  return profile;
}

export function setPlayerNickname(name: string): PlayerProfile {
  const cur = getPlayerProfile();
  return savePlayerProfile({
    ...cur,
    nickname: sanitizeDisplayText(name, 20),
  });
}

export function recordMatchOutcome(outcome: 'win' | 'loss' | 'draw'): PlayerProfile {
  const cur = getPlayerProfile();
  const nextStreak = outcome === 'win' ? cur.currentStreak + 1 : outcome === 'loss' ? 0 : cur.currentStreak;
  return savePlayerProfile({
    ...cur,
    wins: cur.wins + (outcome === 'win' ? 1 : 0),
    losses: cur.losses + (outcome === 'loss' ? 1 : 0),
    draws: cur.draws + (outcome === 'draw' ? 1 : 0),
    matches: cur.matches + 1,
    currentStreak: nextStreak,
    bestStreak: Math.max(cur.bestStreak, nextStreak),
  });
}
