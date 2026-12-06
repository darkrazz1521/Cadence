const URL_SPLIT_REGEX = /(https?:\/\/[^\s<>"']+)/gi;

function splitTrailingPunctuation(rawUrl) {
  let clean = rawUrl;
  let trailing = '';

  while (clean.length > 0 && /[.,!?;:'"]$/.test(clean)) {
    trailing = clean.slice(-1) + trailing;
    clean = clean.slice(0, -1);
  }

  // Balance closing parenthesis if unmatched inside the URL itself
  while (clean.endsWith(')')) {
    const opens = (clean.match(/\(/g) || []).length;
    const closes = (clean.match(/\)/g) || []).length;
    if (closes > opens) {
      trailing = ')' + trailing;
      clean = clean.slice(0, -1);
    } else {
      break;
    }
  }

  return { clean, trailing };
}

function isSafeHttpUrl(candidate) {
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function LinkifiedText({ text, linkClassName = '' }) {
  if (!text) return null;

  const parts = String(text).slice(0, 2000).split(URL_SPLIT_REGEX);
  const resolvedLinkClass =
    linkClassName ||
    'font-medium text-[#E11D48] underline decoration-rose-300 underline-offset-2 hover:text-[#BE185D] break-all';

  return parts.map((part, idx) => {
    if (!part) return null;
    if (/^https?:\/\//i.test(part)) {
      const { clean, trailing } = splitTrailingPunctuation(part);
      if (isSafeHttpUrl(clean)) {
        return (
          <span key={`url_${idx}`}>
            <a
              href={clean}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className={resolvedLinkClass}
            >
              {clean}
            </a>
            {trailing}
          </span>
        );
      }
    }
    return <span key={`txt_${idx}`}>{part}</span>;
  });
}
