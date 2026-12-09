const CATEGORY_TAG_MAP = {
  'deep-work': 'Deep Work',
  deepwork: 'Deep Work',
  deep: 'Deep Work',
  study: 'Study',
  engineering: 'Engineering',
  eng: 'Engineering',
  dev: 'Engineering',
  code: 'Engineering',
  planning: 'Planning',
  plan: 'Planning',
  personal: 'Personal',
  life: 'Personal',
};

const STOPWATCH_WORD_REGEX = /(?:^|\s)stopwatch(?=$|\s|[.,!?;:])/i;
const TAG_REGEX = /(?:^|\s)#([a-z0-9-]+)(?=$|\s|[.,!?;:])/gi;
const PRIORITY_REGEX = /(?:^|\s)!(p[123])(?=$|\s|[.,!?;:])/i;
const ENERGY_BANG_REGEX = /(?:^|\s)!(deep|light)(?=$|\s|[.,!?;:])/i;
const DURATION_REGEX =
  /(?:^|\s)(\d+(?:\.\d+)?)\s*(hours|hour|hrs|hr|h|minutes|minute|mins|min|m)(?=$|\s|[.,!?;:])/i;
const TIME_12H_REGEX = /(?:^|\s)@?(\d{1,2})(?::([0-5]\d))?\s*(am|pm)(?=$|\s|[.,!?;:])/i;
const TIME_24H_REGEX = /(?:^|\s)@?([01]?\d|2[0-3]):([0-5]\d)(?=$|\s|[.,!?;:])/;

function pad2(n) {
  return String(n).padStart(2, '0');
}

/**
 * Parses natural shorthand tokens (e.g. "DSA Practice 5pm 60m #study !p1 !deep") non-destructively.
 */
export function parseQuickAddInput(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return {
      hasTokens: false,
      cleanTitle: '',
      startHHMM: null,
      durationMinutes: null,
      timerMode: null,
      category: null,
      priority: null,
      energy: null,
    };
  }

  let working = rawText.slice(0, 1000);
  let category = null;
  let durationMinutes = null;
  let timerMode = null;
  let startHHMM = null;
  let priority = null;
  let energy = null;

  // 1. Priority (!p1, !p2, !p3) & Energy (!deep, !light) tokens
  const priorityMatch = working.match(PRIORITY_REGEX);
  if (priorityMatch) {
    priority = priorityMatch[1].toLowerCase();
    working = working.replace(priorityMatch[0], ' ');
  }

  const energyMatch = working.match(ENERGY_BANG_REGEX);
  if (energyMatch) {
    energy = energyMatch[1].toLowerCase();
    working = working.replace(energyMatch[0], ' ');
  }

  // 2. Hash tags (#study, #engineering, #light, #p1, #open, #stopwatch, etc.)
  working = working.replace(TAG_REGEX, (fullMatch, rawTag) => {
    const lower = rawTag.toLowerCase();
    if (lower === 'open' || lower === 'stopwatch') {
      timerMode = 'stopwatch';
      return ' ';
    }
    if (lower === 'p1' || lower === 'p2' || lower === 'p3') {
      priority = lower;
      return ' ';
    }
    if (lower === 'light') {
      energy = 'light';
      return ' ';
    }
    if (lower === 'deep') {
      energy = energy || 'deep';
      category = CATEGORY_TAG_MAP[lower];
      return ' ';
    }
    const mapped = CATEGORY_TAG_MAP[lower];
    if (mapped) {
      category = mapped;
      return ' ';
    }
    return fullMatch;
  });

  // 2b. Standalone `stopwatch` keyword token
  if (STOPWATCH_WORD_REGEX.test(working)) {
    timerMode = 'stopwatch';
    working = working.replace(STOPWATCH_WORD_REGEX, ' ');
  }

  // 3. Time tokens (12-hour e.g. 5pm / 5:30pm / @9am first, then 24-hour e.g. 14:00)
  const match12h = working.match(TIME_12H_REGEX);
  if (match12h) {
    const rawHour = Number(match12h[1]);
    const mins = Number(match12h[2] || 0);
    const meridiem = match12h[3].toLowerCase();
    if (rawHour >= 1 && rawHour <= 12 && mins >= 0 && mins <= 59) {
      let hour24 = rawHour % 12;
      if (meridiem === 'pm') hour24 += 12;
      startHHMM = `${pad2(hour24)}:${pad2(mins)}`;
      working = working.replace(match12h[0], ' ');
    }
  } else {
    const match24h = working.match(TIME_24H_REGEX);
    if (match24h) {
      const hour24 = Number(match24h[1]);
      const mins = Number(match24h[2]);
      startHHMM = `${pad2(hour24)}:${pad2(mins)}`;
      working = working.replace(match24h[0], ' ');
    }
  }

  // 4. Duration tokens (45m, 60min, 1.5h, 2hr)
  const durMatch = working.match(DURATION_REGEX);
  if (durMatch) {
    const value = Number(durMatch[1]);
    const unit = durMatch[2].toLowerCase();
    if (Number.isFinite(value) && value > 0) {
      const rawMins = unit.startsWith('h') ? Math.round(value * 60) : Math.round(value);
      durationMinutes = Math.max(1, Math.min(1440, rawMins));
      working = working.replace(durMatch[0], ' ');
    }
  }

  const normalizedTitle = working.replace(/\s+/g, ' ').trim();
  const hasTokens = Boolean(
    category || startHHMM || durationMinutes || timerMode || priority || energy
  );

  return {
    hasTokens,
    cleanTitle: normalizedTitle || rawText.trim(),
    startHHMM,
    durationMinutes,
    timerMode,
    category,
    priority,
    energy,
  };
}
