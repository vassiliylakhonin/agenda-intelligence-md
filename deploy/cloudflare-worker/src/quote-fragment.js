// Callers normalize punctuation/case/whitespace as their own contract specifies.
// Literal matching must not start or end inside a word or alter a number.
const WORD_EDGE = /[\p{L}\p{M}\p{N}\p{Pc}]/u;
const STARTS_WORD = /^[\p{L}\p{M}\p{N}\p{Pc}]/u;
const ENDS_WORD = /[\p{L}\p{M}\p{N}\p{Pc}]$/u;

export function containsQuoteFragment(source, quote) {
  if (!quote) return false;
  const startsWord = STARTS_WORD.test(quote);
  const endsWord = ENDS_WORD.test(quote);
  const startsDigit = /^[0-9]/u.test(quote);
  const endsDigit = /[0-9]$/u.test(quote);
  for (let from = 0; ; ) {
    const index = source.indexOf(quote, from);
    if (index === -1) return false;
    const end = index + quote.length;
    from = index + 1;
    // Two UTF-16 code units cover a Unicode code point; take just the adjacent
    // point so punctuation or letters farther away cannot influence the match.
    const previous = /.$/u.exec(source.slice(Math.max(0, index - 2), index))?.[0] ?? '';
    const next = /^./u.exec(source.slice(end, end + 2))?.[0] ?? '';
    if ((startsWord && WORD_EDGE.test(previous)) || (endsWord && WORD_EDGE.test(next))) continue;

    const left = source.slice(Math.max(0, index - 2), index);
    const right = source.slice(end, end + 5);
    // Like decimals, joined signs and digit grouping can change the meaning of
    // otherwise literal substrings. Don't treat ", 500" as a grouped number.
    if (startsDigit && (/[+−-]$/u.test(left) || /[0-9][,.]$/u.test(left) ||
        (/[0-9] $/u.test(left) && /^[0-9]{3}(?![0-9])/u.test(source.slice(index, index + 4))))) continue;
    if (endsDigit && (/^[,.][0-9]/u.test(right) || /^ [0-9]{3}(?![0-9])/u.test(right))) continue;
    return true;
  }
}
