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

const TAG_REGEX = /(?:^|\s)#([a-z-]+)(?=$|\s|[.,!?;:])/gi;
const DURATION_REGEX =
  /(?:^|\s)(\d+(?:\.\d+)?)\s*(hours|hour|hrs|hr|h|minutes|minute|mins|min|m)(?=$|\s|[.,!?;:])/i;
const TIME_12H_REGEX = /(?:^|\s)@?(\d{1,2})(?::([0-5]\d))?\s*(am|pm)(?=$|\s|[.,!?;:])/i;
const TIME_24H_REGEX = /(?:^|\s)@?([01]?\d|2[0-3]):([0-5]\d)(?=$|\s|[.,!?;:])/;

function pad2(n) {
  return String(n).padStart(2, '0');
}

/**
 * Parses natural shorthand tokens (e.g. "DSA Practice 5pm 60m #study") non-destructively.
 */
export function parseQuickAddInput(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return {
      hasTokens: false,
      cleanTitle: '',
      startHHMM: null,
      durationMinutes: null,
      category: null,
    };
  }

  let working = rawText;
  let category = null;
  let durationMinutes = null;
  let startHHMM = null;

  // 1. Category tags (#study, #engineering, #deep-work, etc.)
  working = working.replace(TAG_REGEX, (fullMatch, rawTag) => {
    const mapped = CATEGORY_TAG_MAP[rawTag.toLowerCase()];
    if (mapped) {
      category = mapped;
      return ' ';
    }
    return fullMatch;
  });

  // 2. Time tokens (12-hour e.g. 5pm / 5:30pm / @9am first, then 24-hour e.g. 14:00)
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

  // 3. Duration tokens (45m, 60min, 1.5h, 2hr)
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
  const hasTokens = Boolean(category || startHHMM || durationMinutes);

  return {
    hasTokens,
    cleanTitle: normalizedTitle || rawText.trim(),
    startHHMM,
    durationMinutes,
    category,
  };
}
