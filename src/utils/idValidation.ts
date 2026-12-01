export const CUSTOM_USER_ID_MIN = 5;
export const CUSTOM_USER_ID_MAX = 16;
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;

export const CUSTOM_USER_ID_REGEX = /^[A-Z0-9]{5,16}$/;
export const USERNAME_REGEX = /^[a-zA-Z0-9]{3,20}$/;
export const USERNAME_LOWER_REGEX = /^[a-z0-9]{3,20}$/;
export const SYMBOL_OR_SPACE_REGEX = /[^a-zA-Z0-9]/;

export interface IdValidationResult {
  valid: boolean;
  normalized: string;
  error: string | null;
}

export function stripToAlphanumeric(value: string): string {
  return value.replace(/[^a-zA-Z0-9]/g, '');
}

export function validateCustomUserId(raw: string): IdValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      valid: false,
      normalized: '',
      error: 'Enter your memorable User ID using letters and numbers only.',
    };
  }
  if (SYMBOL_OR_SPACE_REGEX.test(trimmed)) {
    return {
      valid: false,
      normalized: trimmed.toUpperCase(),
      error: 'Symbols and spaces are not allowed. Use letters and numbers only (A-Z, 0-9).',
    };
  }
  const normalized = trimmed.toUpperCase();
  if (normalized.length < CUSTOM_USER_ID_MIN) {
    return {
      valid: false,
      normalized,
      error: `User ID must be at least ${CUSTOM_USER_ID_MIN} characters long.`,
    };
  }
  if (normalized.length > CUSTOM_USER_ID_MAX) {
    return {
      valid: false,
      normalized,
      error: `User ID cannot exceed ${CUSTOM_USER_ID_MAX} characters.`,
    };
  }
  if (!CUSTOM_USER_ID_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Use only English letters (A-Z) and digits (0-9).',
    };
  }
  return {valid: true, normalized, error: null};
}

export function validateUsername(raw: string): IdValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      valid: false,
      normalized: '',
      error: 'Enter a unique username using letters and numbers only.',
    };
  }
  if (SYMBOL_OR_SPACE_REGEX.test(trimmed)) {
    return {
      valid: false,
      normalized: trimmed.toLowerCase(),
      error: 'Symbols and spaces are not allowed in username (no @, _, -, or dots).',
    };
  }
  if (trimmed.length < USERNAME_MIN) {
    return {
      valid: false,
      normalized: trimmed.toLowerCase(),
      error: `Username must be at least ${USERNAME_MIN} characters long.`,
    };
  }
  if (trimmed.length > USERNAME_MAX) {
    return {
      valid: false,
      normalized: trimmed.toLowerCase(),
      error: `Username cannot exceed ${USERNAME_MAX} characters.`,
    };
  }
  if (!USERNAME_REGEX.test(trimmed)) {
    return {
      valid: false,
      normalized: trimmed.toLowerCase(),
      error: 'Use only letters and numbers (no special symbols).',
    };
  }
  return {valid: true, normalized: trimmed.toLowerCase(), error: null};
}

const MEMORABLE_WORDS = ['NOVA', 'ARIA', 'STAR', 'SKY', 'AURA', 'LUNA', 'APEX', 'GOLD'];
const MEMORABLE_NUMS = ['108', '777', '2026', '999', '247', '369', '555', '808'];

export function generateMemorableUserIds(seedName?: string): string[] {
  const cleanSeed = stripToAlphanumeric(seedName || '')
    .toUpperCase()
    .slice(0, 6);
  const candidates = new Set<string>();

  if (cleanSeed.length >= 2) {
    for (const num of MEMORABLE_NUMS) {
      const candidate = `${cleanSeed}${num}`.slice(0, CUSTOM_USER_ID_MAX);
      if (CUSTOM_USER_ID_REGEX.test(candidate)) {
        candidates.add(candidate);
      }
      if (candidates.size >= 4) break;
    }
  }

  let guard = 0;
  while (candidates.size < 6 && guard < 40) {
    guard++;
    const word = MEMORABLE_WORDS[Math.floor(Math.random() * MEMORABLE_WORDS.length)];
    const num = MEMORABLE_NUMS[Math.floor(Math.random() * MEMORABLE_NUMS.length)];
    const candidate = `${word}${num}`;
    if (CUSTOM_USER_ID_REGEX.test(candidate)) {
      candidates.add(candidate);
    }
  }

  return Array.from(candidates);
}

export function generateMemorableUsernames(seedName?: string): string[] {
  const cleanSeed = stripToAlphanumeric(seedName || '')
    .toLowerCase()
    .slice(0, 10);
  const suffixes = ['2026', '777', '108', 'star', 'club', 'pro'];
  const list = new Set<string>();

  if (cleanSeed.length >= 3 && USERNAME_REGEX.test(cleanSeed)) {
    list.add(cleanSeed);
  }
  const base = cleanSeed.length >= 2 ? cleanSeed : 'member';
  for (const s of suffixes) {
    const candidate = `${base}${s}`.slice(0, USERNAME_MAX);
    if (USERNAME_REGEX.test(candidate)) {
      list.add(candidate);
    }
    if (list.size >= 4) break;
  }

  return Array.from(list);
}
