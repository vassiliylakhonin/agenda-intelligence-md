"""Deterministic lexical and quote-grounding primitives.

This module owns text normalization, multilingual stopwords, conservative
numeric fact canonicalization, quote diagnostics, and passage selection. The
public service contract remains in :mod:`agenda_intelligence.services`.
"""

from __future__ import annotations

import csv
import difflib
import io
import math
import re
import unicodedata
from collections import Counter
from dataclasses import dataclass
from datetime import date
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation, localcontext
from typing import Iterable, Mapping, Optional

_GROUNDED_CHECK_STOPWORDS = frozenset(
    "a about after all also an and any are as at be been but by can could did do does for from had has "
    "have how if in into is it its may more most no not of on or other our over per should so some such "
    "than that the their them then there these they this to under was were what when where which while "
    "who will with would".split()
)

_GROUNDED_CHECK_STOPWORDS |= frozenset(
    "а без более бы был была были было быть в вам вас весь во вот все всего всех вы где да даже для до "
    "его ее если есть ещё же за здесь и из или им их к как когда кто ли либо мне может мы на над надо "
    "наш не него нее нет ни но ну о об один она они оно от по под при про раз с со так такой там те тем "
    "то того тоже той только том ты у уже хотя чем что чтобы эта эти это этот я".split()
)

_GROUNDED_CHECK_STOPWORDS |= frozenset(
    "أجل إذا إذن إلى أم أما أن أنا أنت أنتم أو أي أين بل به بها بين ثم جداً حتى حيث ذلك دون عن على "
    "عليه عليها عند غير في كان كانت كانوا كل كما كيف لا لم لن له لها ليس ما ماذا مع من منذ هذا هذه هم "
    "هن هو هي هناك الذي والتي والذي التي الذين تم قد ولا وما وهو وهي".split()
)

_MONTH_NUMBERS = {
    "january": 1,
    "jan": 1,
    "января": 1,
    "يناير": 1,
    "february": 2,
    "feb": 2,
    "февраля": 2,
    "فبراير": 2,
    "march": 3,
    "mar": 3,
    "марта": 3,
    "مارس": 3,
    "april": 4,
    "apr": 4,
    "апреля": 4,
    "أبريل": 4,
    "may": 5,
    "мая": 5,
    "مايو": 5,
    "june": 6,
    "jun": 6,
    "июня": 6,
    "يونيو": 6,
    "july": 7,
    "jul": 7,
    "июля": 7,
    "يوليو": 7,
    "august": 8,
    "aug": 8,
    "августа": 8,
    "أغسطس": 8,
    "september": 9,
    "sep": 9,
    "sept": 9,
    "сентября": 9,
    "سبتمبر": 9,
    "october": 10,
    "oct": 10,
    "октября": 10,
    "أكتوبر": 10,
    "november": 11,
    "nov": 11,
    "ноября": 11,
    "نوفمبر": 11,
    "december": 12,
    "dec": 12,
    "декабря": 12,
    "ديسمبر": 12,
}

_MONTH_PATTERN = "|".join(sorted((re.escape(month) for month in _MONTH_NUMBERS), key=len, reverse=True))
_DATE_PATTERNS = (
    re.compile(r"(?<!\d)(?P<year>\d{4})-(?P<month>\d{1,2})-(?P<day>\d{1,2})(?!\d)"),
    re.compile(r"(?<!\d)(?P<day>\d{1,2})\.(?P<month>\d{1,2})\.(?P<year>\d{4})(?!\d)"),
    re.compile(
        rf"(?<![\w])(?P<day>\d{{1,2}})\s+(?P<month_name>{_MONTH_PATTERN})\s*,?\s*(?P<year>\d{{4}})(?!\d)",
        re.IGNORECASE,
    ),
    re.compile(
        rf"(?<![\w])(?P<month_name>{_MONTH_PATTERN})\s+(?P<day>\d{{1,2}})\s*,?\s*(?P<year>\d{{4}})(?!\d)",
        re.IGNORECASE,
    ),
)

_NUMBER_PATTERN = r"(?:\d{1,3}(?:[ \u00a0\u202f,_]\d{3})+(?:[.,]\d+)?|\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)"
_SCALE_PATTERN = (
    r"(?:thousand|million|billion|тыс(?:яч[аиу]?)?|млн|миллион(?:а|ов)?|млрд|миллиард(?:а|ов)?|"
    r"ألف|مليون|مليار|k|m|b|mn|bn)"
)
_UNIT_PATTERN = (
    r"(?:%|percent|per\s+cent|процент(?:а|ов)?|بالمائة|في\s+المائة|usd|us\s+dollars?|dollars?|доллар(?:а|ов|ы)?|"
    r"eur|euros?|евро|gbp|pounds?|фунт(?:а|ов|ы)?|rub|руб(?:\.|ля|лей)?|kzt|₸|тенге)"
)
_NUMERIC_EXPRESSION_PATTERN = re.compile(
    rf"(?<![\w])(?P<sign>[+\-−])?\s*(?P<prefix>[$€£₽₸])?\s*(?P<number>[+\-−]?{_NUMBER_PATTERN})"
    rf"(?:\s*(?P<scale>{_SCALE_PATTERN}))?(?:\s*(?P<unit>{_UNIT_PATTERN}))?(?![\w])",
    re.IGNORECASE,
)

_SCALE_MULTIPLIERS = {
    "k": Decimal("1000"),
    "thousand": Decimal("1000"),
    "тыс": Decimal("1000"),
    "ألف": Decimal("1000"),
    "m": Decimal("1000000"),
    "mn": Decimal("1000000"),
    "million": Decimal("1000000"),
    "млн": Decimal("1000000"),
    "миллион": Decimal("1000000"),
    "مليون": Decimal("1000000"),
    "b": Decimal("1000000000"),
    "bn": Decimal("1000000000"),
    "billion": Decimal("1000000000"),
    "млрд": Decimal("1000000000"),
    "миллиард": Decimal("1000000000"),
    "مليار": Decimal("1000000000"),
}


# Bounded dimensional normalization, not arbitrary arithmetic or unit inference.
# Unknown units deliberately keep the older literal-number behavior.
_MEASURE_UNITS = {
    "kg": ("mass", "1000"),
    "kilogram": ("mass", "1000"),
    "kilograms": ("mass", "1000"),
    "g": ("mass", "1"),
    "gram": ("mass", "1"),
    "grams": ("mass", "1"),
    "mg": ("mass", "0.001"),
    "milligram": ("mass", "0.001"),
    "milligrams": ("mass", "0.001"),
    "km": ("length", "1000"),
    "kilometer": ("length", "1000"),
    "kilometers": ("length", "1000"),
    "kilometre": ("length", "1000"),
    "kilometres": ("length", "1000"),
    "m": ("length", "1"),
    "meter": ("length", "1"),
    "meters": ("length", "1"),
    "metre": ("length", "1"),
    "metres": ("length", "1"),
    "cm": ("length", "0.01"),
    "centimeter": ("length", "0.01"),
    "centimeters": ("length", "0.01"),
    "hour": ("time", "3600"),
    "hours": ("time", "3600"),
    "hr": ("time", "3600"),
    "minute": ("time", "60"),
    "minutes": ("time", "60"),
    "min": ("time", "60"),
    "second": ("time", "1"),
    "seconds": ("time", "1"),
    "sec": ("time", "1"),
    "millisecond": ("time", "0.001"),
    "milliseconds": ("time", "0.001"),
    "ms": ("time", "0.001"),
}
for _unit, _dimension, _factor in (
    ("килограмм", "mass", "1000"),
    ("грамм", "mass", "1"),
    ("миллиграмм", "mass", "0.001"),
    ("километр", "length", "1000"),
    ("метр", "length", "1"),
):
    for _ending in ("", "а", "ов", "ы"):
        _MEASURE_UNITS[_unit + _ending] = (_dimension, _factor)
_MEASURE_PATTERN = re.compile(
    rf"(?<![\w])(?P<number>[+\-−]?{_NUMBER_PATTERN})\s*"
    + r"(?P<unit>"
    + "|".join(sorted(map(re.escape, _MEASURE_UNITS), key=len, reverse=True))
    + r")(?![\w])",
    re.IGNORECASE,
)

# Bounded calendar-prefix windows used in financial and programme reports.
# Keep the year token independently visible to the ordinary year matcher.
_REPORTING_MONTH_COUNTS = {
    word: count
    for count, word in enumerate(
        ("one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"),
        1,
    )
}
_REPORTING_MONTH_PREFIX = re.compile(
    r"\bfirst (?P<count>[1-9]|1[0-2]|" + "|".join(_REPORTING_MONTH_COUNTS) + r") months? of (?P<year>[1-9][0-9]{3})\b"
)


_CURRENCY_SYMBOLS = {"$": "usd", "€": "eur", "£": "gbp", "₽": "rub", "₸": "kzt"}


def _grounded_normalize(text: str) -> str:
    text = unicodedata.normalize("NFKC", text).replace("\u00ad", "")
    return re.sub(r"\s+", " ", text).strip().casefold()


def _decimal_value(raw: str) -> Decimal | None:
    compact = re.sub(r"[ \u00a0\u202f_]", "", raw).replace("−", "-")
    if "," in compact and "." in compact:
        if compact.rfind(".") > compact.rfind(","):
            compact = compact.replace(",", "")
        else:
            compact = compact.replace(".", "").replace(",", ".")
    elif compact.count(".") > 1 and all(len(group) == 3 for group in compact.split(".")[1:]):
        compact = compact.replace(".", "")
    elif "," in compact:
        groups = compact.split(",")
        if len(groups) > 2 or (len(groups) == 2 and len(groups[1]) == 3):
            compact = "".join(groups)
        else:
            compact = compact.replace(",", ".")
    try:
        return Decimal(compact)
    except InvalidOperation:
        return None


def _canonical_decimal(value: Decimal) -> str:
    rendered = format(value, "f")
    if "." in rendered:
        rendered = rendered.rstrip("0").rstrip(".")
    return rendered or "0"


def _scale_multiplier(scale: str | None) -> Decimal:
    if not scale:
        return Decimal(1)
    normalized = scale.casefold().rstrip(".")
    for prefix, multiplier in _SCALE_MULTIPLIERS.items():
        if normalized == prefix or normalized.startswith(prefix):
            return multiplier
    return Decimal(1)


def _currency_code(prefix: str | None, unit: str | None) -> str | None:
    prefix_code = _CURRENCY_SYMBOLS.get(prefix or "")
    normalized = (unit or "").casefold().replace(" ", "").rstrip(".")
    unit_code = None
    if normalized.startswith(("usd", "dollar", "доллар")):
        unit_code = "usd"
    elif normalized.startswith(("eur", "euro", "евро")):
        unit_code = "eur"
    elif normalized.startswith(("gbp", "pound", "фунт")):
        unit_code = "gbp"
    elif normalized.startswith(("rub", "руб")):
        unit_code = "rub"
    elif normalized.startswith(("kzt", "₸", "тенге")):
        unit_code = "kzt"
    if prefix_code and unit_code and prefix_code != unit_code:
        return f"conflict-{prefix_code}-{unit_code}"
    return prefix_code or unit_code


def _is_percent_unit(unit: str | None) -> bool:
    normalized = (unit or "").casefold().replace(" ", "")
    return normalized == "%" or normalized.startswith(("percent", "процент", "بالمائة", "فيالمائة"))


def _date_mention(match: re.Match[str]) -> dict | None:
    try:
        month_group = match.groupdict().get("month")
        month_name = match.groupdict().get("month_name")
        month = int(month_group) if month_group else _MONTH_NUMBERS[(month_name or "").casefold()]
        parsed = date(int(match.group("year")), month, int(match.group("day")))
    except (KeyError, TypeError, ValueError):
        return None
    return {
        "start": match.start(),
        "end": match.end(),
        "display": match.group(0).strip(),
        "literal": match.group(0).strip(),
        "key": f"numdate-{parsed.isoformat()}",
    }


def _numeric_mentions(text: str) -> list[dict]:
    """Return canonical facts without rounding the bounded arithmetic operands."""
    with localcontext() as context:
        context.prec = max(200, len(text) + 20)
        return _numeric_mentions_precise(text)


def _numeric_mentions_precise(text: str) -> list[dict]:
    """Conservative numeric facts with spans in normalized text."""
    normalized = _grounded_normalize(text)
    mentions: list[dict] = []

    for match in _MEASURE_PATTERN.finditer(normalized):
        if match.start() and normalized[match.start() - 1] in "$€£₽₸":
            continue
        # "5m USD" remains a currency scale, not a length.
        if re.match(r"\s*(?:usd|eur|gbp|rub|kzt|dollars?|euros?)\b", normalized[match.end() :]):
            continue
        value = _decimal_value(match.group("number"))
        if value is not None:
            dimension, factor = _MEASURE_UNITS[match.group("unit").casefold()]
            mentions.append(
                {
                    "start": match.start(),
                    "end": match.end(),
                    "display": match.group(0).strip(),
                    "literal": match.group(0).strip(),
                    "key": f"nummeasure-{dimension}-{_canonical_decimal(value * Decimal(factor))}",
                }
            )

    quarter_patterns = (
        r"\bq(?P<quarter>[1-4])\s*[-/]?\s*(?P<year>\d{4})\b",
        r"\b(?P<year>\d{4})\s*[-/]?\s*q(?P<quarter>[1-4])\b",
        r"\b(?P<quarter>[1-4])(?:st|nd|rd|th|[- ]?[йя])?\s+(?:quarter|квартал)\s+(?P<year>\d{4})\b",
        r"\b(?P<word>first|second|third|fourth|первый|второй|третий|четвертый)\s+"
        r"(?:quarter|квартал)\s+(?P<year>\d{4})\b",
    )
    quarter_words = dict(
        zip(
            ("first", "second", "third", "fourth", "первый", "второй", "третий", "четвертый"),
            (1, 2, 3, 4, 1, 2, 3, 4),
        )
    )
    for quarter_pattern in quarter_patterns:
        for match in re.finditer(quarter_pattern, normalized):
            quarter = match.groupdict().get("quarter") or quarter_words[match.group("word")]
            mentions.append(
                {
                    "start": match.start(),
                    "end": match.end(),
                    "display": match[0],
                    "literal": match[0],
                    "key": f"numquarter-{match.group('year')}-q{quarter}",
                }
            )

    for match in _REPORTING_MONTH_PREFIX.finditer(normalized):
        count = match.group("count")
        month_count = int(count) if count.isdecimal() else _REPORTING_MONTH_COUNTS[count]
        mentions.append(
            {
                "start": match.start("count"),
                "end": match.end("count"),
                "display": match[0],
                "literal": count,
                "key": f"numreportperiod-{match.group('year')}-first-{month_count}",
            }
        )

    for pattern in _DATE_PATTERNS:
        for match in pattern.finditer(normalized):
            if any(match.start() < item["end"] and match.end() > item["start"] for item in mentions):
                continue
            mention = _date_mention(match)
            if mention:
                mentions.append(mention)

    for match in _NUMERIC_EXPRESSION_PATTERN.finditer(normalized):
        if any(match.start() < item["end"] and match.end() > item["start"] for item in mentions):
            continue
        signed_number = (match.group("sign") or "") + match.group("number")
        value = _decimal_value(signed_number)
        if value is None:
            continue
        scale = match.group("scale")
        unit = match.group("unit")
        currency = _currency_code(match.group("prefix"), unit)
        scale_is_attached = bool(scale and match.start("scale") == match.end("number"))
        if scale and (scale.casefold() not in {"k", "m", "b"} or scale_is_attached or currency):
            value *= _scale_multiplier(scale)
        preceding = normalized[max(0, match.start() - 12) : match.start()]
        if re.search(r"(?:negative|minus|отрицательн\w*)\s*$", preceding):
            value = -abs(value)
        rendered = _canonical_decimal(value)
        if currency:
            key = f"numcurrency-{currency}-{rendered}"
        elif _is_percent_unit(unit):
            key = f"numnumber-{_canonical_decimal(value / Decimal(100))}"
        else:
            key = f"numnumber-{rendered}"
        display = signed_number
        if unit == "%":
            display += "%"
        elif match.group("scale") and match.start("scale") == match.end("number"):
            display += match.group("scale")
        mentions.append(
            {
                "start": match.start(),
                "end": match.end(),
                "display": display,
                "literal": match.group(0).strip(),
                "key": key,
            }
        )

    return sorted(mentions, key=lambda item: (item["start"], item["end"]))


def _numeric_fact_keys(text: str) -> set[str]:
    return {mention["key"] for mention in _numeric_mentions(text)}


def _normalize_quote_chars(text: str) -> str:
    """Normalize quote characters, dashes, and whitespace for resilient matching."""
    text = unicodedata.normalize("NFKC", text).replace("\u00ad", "")
    text = re.sub(r"[\u201c\u201d\u00ab\u00bb\u201e\u201f\u300c\u300d]", '"', text)
    text = re.sub(r"[\u2018\u2019\u201a\u201b]", "'", text)
    text = re.sub(r"[\u2013\u2014]", "-", text)
    return re.sub(r"\s+", " ", text).strip().casefold()


def _quote_normalization_variants(text: str) -> tuple[str, ...]:
    """Normalize PDF/DOCX line-break hyphenation without erasing semantic hyphens."""
    text = unicodedata.normalize("NFKC", text).replace("\u00ad", "")
    line_hyphen = r"(?<=[^\W\d_])-\s*(?:\r\n?|\n)\s*(?=[^\W\d_])"
    raw_variants = {text, re.sub(line_hyphen, "", text), re.sub(line_hyphen, "-", text)}
    return tuple(sorted({_normalize_quote_chars(variant) for variant in raw_variants}))


def _find_quote_fragment(fragment: str, source: str, start: int = 0) -> tuple[int, int] | None:
    """Find a complete token fragment, not a substring of a word or number."""
    if not fragment or not any(character.isalnum() for character in fragment):
        return None
    word_start = r"(?<!\w)" if re.match(r"\w", fragment[0]) else ""
    word_end = r"(?!\w)" if re.match(r"\w", fragment[-1]) else ""
    # Decimal and grouping separators are not word characters. Do not accept
    # "5 tonnes" inside "1.5 tonnes", or "1" at the start of "1,500".
    number_start = r"(?<!\d[.,])(?<![+\-−])" if fragment[0].isdecimal() else ""
    number_end = r"(?![.,]\d)" if fragment[-1].isdecimal() else ""
    # A space can group thousands (including NBSP and narrow NBSP). Look
    # for a three-digit group, never across punctuation such as "2025, 500".
    group_space = r"[ \u00a0\u202f]"
    if re.match(r"\d{3}(?!\d)", fragment):
        number_start += rf"(?<!\d{group_space})"
    if fragment[-1].isdecimal():
        number_end += rf"(?!{group_space}\d{{3}}(?!\d))"
    pattern = word_start + number_start + re.escape(fragment) + word_end + number_end
    match = re.compile(pattern).search(source, start)
    return match.span() if match else None


def _quote_matches_source(quote_text: str, source_text: str) -> bool:
    """Check for nonempty normalized token fragments, optionally using ellipses."""
    if not quote_text or not source_text:
        return False

    for norm_quote in _quote_normalization_variants(quote_text):
        for norm_source in _quote_normalization_variants(source_text):
            if _find_quote_fragment(norm_quote, norm_source) is not None:
                return True

            ellipsis_parts = [p.strip() for p in re.split(r"\s*(?:\.{3,}|…)\s*", norm_quote) if p.strip()]
            if len(ellipsis_parts) > 1:
                current_idx = 0
                for part in ellipsis_parts:
                    found = _find_quote_fragment(part, norm_source, current_idx)
                    if found is None:
                        break
                    current_idx = found[1]
                else:
                    return True

    return False


def _grounded_content_terms(text: str) -> list[str]:
    """Unique content-bearing terms of a normalized text, in first-seen order.

    Keeps numeric tokens of any length; drops stopwords and alphabetic tokens
    shorter than 3 characters.
    """
    # ``[^\W_]`` is the Unicode-aware equivalent of an alphanumeric token
    # character without underscore. The previous ASCII-only expression silently
    # discarded Cyrillic and Arabic text, making even a verbatim claim/source
    # pair score 0.0. Keep punctuation only when it joins token characters so
    # values such as ``9.9`` and ``62%`` retain the existing numeric behavior.
    normalized = _grounded_normalize(text)
    numeric_mentions = _numeric_mentions(normalized)
    placeholders: dict[str, str] = {}
    chunks: list[str] = []
    cursor = 0
    for index, mention in enumerate(numeric_mentions):
        placeholder = f"zznumeric{index}zz"
        placeholders[placeholder] = mention["key"]
        chunks.extend((normalized[cursor : mention["start"]], f" {placeholder} "))
        cursor = mention["end"]
    chunks.append(normalized[cursor:])
    lexical_text = "".join(chunks)
    tokens = re.findall(r"[^\W_]+(?:[.\-][^\W_]+)*(?:%)?", lexical_text, flags=re.UNICODE)
    terms: list[str] = []
    seen: set[str] = set()
    for token in tokens:
        token = token.strip(".-")
        token = placeholders.get(token, token)
        if not token or token in seen or token in _GROUNDED_CHECK_STOPWORDS:
            continue
        if not any(ch.isdigit() for ch in token) and len(token) < 3:
            continue
        seen.add(token)
        terms.append(token)
    return terms


_RUSSIAN_INFLECTION_SUFFIXES = tuple(
    sorted(
        {
            "иями",
            "ями",
            "ами",
            "ией",
            "ого",
            "ему",
            "ому",
            "ими",
            "ыми",
            "иях",
            "ах",
            "ях",
            "ов",
            "ев",
            "ей",
            "ой",
            "ий",
            "ый",
            "ая",
            "яя",
            "ое",
            "ее",
            "ие",
            "ые",
            "ью",
            "ия",
            "ии",
            "ию",
            "ием",
            "ам",
            "ям",
            "ом",
            "ем",
            "у",
            "ю",
            "а",
            "я",
            "ы",
            "и",
            "е",
            "о",
        },
        key=len,
        reverse=True,
    )
)


def _matching_term(term: str) -> str:
    """Return a conservative deterministic key for lexical comparison.

    Numeric facts and non-Latin/Cyrillic tokens remain exact. English folding
    covers common plural and verbal suffixes; Russian folding removes a bounded
    set of inflectional endings only when at least four characters remain. The
    original term is still retained for reviewer-facing diagnostics.
    """
    if term.startswith(
        ("numnumber-", "numdate-", "numpercent-", "numcurrency-", "nummeasure-", "numquarter-", "numreportperiod-")
    ):
        return term

    if re.fullmatch(r"[a-z]+", term):
        if len(term) > 5 and term.endswith("ies"):
            return term[:-3] + "y"
        if len(term) > 6 and term.endswith("ing"):
            return term[:-3]
        if len(term) > 5 and term.endswith("ed"):
            if term.endswith(("ated", "ved", "ized")):
                return term[:-1]
            return term[:-2]
        if len(term) > 5 and term.endswith("es") and not term.endswith(("ses", "xes")):
            return term[:-2]
        if len(term) > 4 and term.endswith("s") and not term.endswith(("ss", "us", "is")):
            return term[:-1]
        return term

    if re.fullmatch(r"[а-яё]+", term):
        for suffix in _RUSSIAN_INFLECTION_SUFFIXES:
            if term.endswith(suffix) and len(term) - len(suffix) >= 4:
                return term[: -len(suffix)]
    return term


def _matching_terms(text: str) -> tuple[list[str], dict[str, str]]:
    """Return ordered matching keys and their first reviewer-facing terms."""
    keys: list[str] = []
    displays: dict[str, str] = {}
    numeric_displays = {mention["key"]: mention["display"] for mention in _numeric_mentions(text)}
    for term in _grounded_content_terms(text):
        key = _matching_term(term)
        if key not in displays:
            keys.append(key)
            displays[key] = numeric_displays.get(term, term)
    return keys, displays


@dataclass(frozen=True)
class GroundingMatch:
    """Observable result of matching one claim through a :class:`GroundingIndex`."""

    document_id: Optional[str]
    coverage: float
    missing_terms: tuple[str, ...]
    unmatched_numbers: tuple[str, ...]
    best_sentence: str
    best_passage: str
    table_checks: tuple[dict, ...] = ()


def _numeric_clauses(text: str) -> list[str]:
    """Separate explicit numeric coordinations, retaining nonnumeric context.

    Do not split a phrase like "budget and cost were 50 USD". Only split when
    both sides already carry numbers; no missing subject is inferred.
    """
    parts = re.split(r";|\b(?:and|but|и|но)\b", text)
    if len(parts) > 1 and all(_numeric_mentions(part) for part in parts):
        return parts
    return [text]


# Narrow English cues, not generic semantic event extraction. Bind a full
# calendar date only when a supported event explicitly precedes it.
_DATED_EVENT = re.compile(
    r"\b(?:(?P<registration>open(?:ed|s)? for registration|registration (?:began|opened|opens))"
    r"|(?P<launch>launch(?:ed|es)?|went live|goes live)) on\s*$"
)
_EVENT_COORDINATOR = re.compile(r"^[,;]?\s*(?:and\s+|but\s+)?")
_UNCONFIRMED_EVENT = re.compile(
    r"\b(?:not|never|if|unless|would|will|might|may|should|could|must|shall|planned|scheduled|expected|proposed)\b"
    r"|\b(?:was|were|is|are|set) to be\b"
)
_EVENT_AUXILIARY = re.compile(r"(?:^|\s)(?:(?:has|have|had) (?:been )?|was|were|is|are)\s*$")


@dataclass(frozen=True)
class _EventDate:
    role: str
    key: str
    subject: frozenset[str]


def _event_dates(text: str) -> tuple[_EventDate, ...]:
    normalized = _grounded_normalize(text)
    if not re.search(r"registrat|launch|went live|goes live", normalized):
        return ()
    events: list[_EventDate] = []
    subject: frozenset[str] = frozenset()
    offset = 0
    for mention in _numeric_mentions(normalized):
        if not mention["key"].startswith("numdate-"):
            continue
        before = normalized[offset : mention["start"]]
        offset = mention["end"]
        cue = _DATED_EVENT.search(before)
        if not cue or _UNCONFIRMED_EVENT.search(before):
            subject = frozenset()
            continue
        prefix = _EVENT_AUXILIARY.sub("", _EVENT_COORDINATOR.sub("", before[: cue.start()])).strip()
        if prefix:
            subject = frozenset(term for term in _matching_terms(prefix)[0] if not term.startswith("num"))
        if subject:
            events.append(_EventDate(cue.lastgroup or "", mention["key"], subject))
    return tuple(events)


_REPORTED_QUANTITY = re.compile(
    r"\b(?:(?:rose|grew|fell|increased|declined|decreased) (?:by )?\d{1,3}(?:\.\d{1,8})?% to"
    r"|reached|totalled|totaled|stood at|was|were) "
    r"(?P<value>\d{1,8}\.\d{1,8}) (?:thousand|million|billion) (?:teu|(?:metric )?tonnes?)\b"
)


def _reported_quantity(clause: str) -> tuple[tuple[str, str], int, Decimal] | None:
    normalized = _grounded_normalize(clause)
    matches = list(_REPORTED_QUANTITY.finditer(normalized))
    if len(matches) != 1 or not re.search(r"\b(?:19|20)\d{2}\b", normalized):
        return None
    match = matches[0]
    start, end = match.span("value")
    # Preserve the entire reporting context, including the period, unit,
    # scale, direction and any percentage. Only the mantissa may differ.
    context = (normalized[:start], normalized[end:].rstrip(".!?"))
    return context, start, Decimal(match["value"])


# Preserve the role and the literal digits, including significant leading
# zeroes. Only explicit numbered labels are in scope, never free-form addresses.
_NUMBERED_LABEL = re.compile(
    r"\b(warehouse|terminal|invoice|depot|склад|терминал|накладная)\s+(?:[№#]\s*)?([0-9]+)(?![\w/-]|[.,]\d)",
    re.IGNORECASE,
)


def _numbered_labels(text: str) -> frozenset[tuple[str, str]]:
    return frozenset((name.casefold(), digits) for name, digits in _NUMBERED_LABEL.findall(text))


# Recognize a competing label even if the same role switches language.
# This does not infer that two translated descriptions denote one location.
_LABEL_ROLES = {"склад": "warehouse", "терминал": "terminal"}


def _matches_label_scope(requested: frozenset[tuple[str, str]], offered: frozenset[tuple[str, str]]) -> bool:
    """Require every literal selector and forbid other IDs for its role."""
    if not requested.issubset(offered):
        return False
    if requested == offered:
        return True
    roles = {_LABEL_ROLES.get(name, name) for name, _ in requested}
    return all(_LABEL_ROLES.get(name, name) not in roles for name, _ in offered - requested)


@dataclass(frozen=True)
class _NumericContext:
    text: str
    terms: frozenset[str]
    facts: frozenset[str]
    anchors: frozenset[str]
    labels: frozenset[tuple[str, str]]


@dataclass(frozen=True)
class _IndexedDocument:
    text: str
    terms: frozenset[str]
    numeric_contexts: tuple[_NumericContext, ...]
    sentences: tuple[str, ...]
    sentence_terms: tuple[frozenset[str], ...]
    sentence_anchors: tuple[frozenset[str], ...]
    table_anchors: frozenset[str]
    sentence_polarity_terms: tuple[frozenset[str], ...]
    explicit_polarity: dict[str, set[bool]]
    dated_event_sentences: tuple[tuple[_EventDate, ...], ...]
    reported_quantities: dict[tuple[str, str], set[Decimal]]


# These cues cover an intentionally narrow English actor/action/object pattern.
# A completed verb in a regulation's directive is not evidence of execution.
_EXECUTION_VERBS = {"implement": "implemented", "launch": "launched", "deploy": "deployed"}
_COMPLETED_VERBS = {past: base for base, past in _EXECUTION_VERBS.items()}
_EXECUTION = re.compile(rf"^(?P<actor>[^,;:]+?) (?P<verb>{'|'.join(_COMPLETED_VERBS)}) (?P<object>.+)$")
_DIRECTIVE = re.compile(
    r"^(?P<actor>[^,;:]+?) "
    r"(?:(?:was|were|is|are|has been|have been) (?:instructed|ordered|required|directed) to|must|shall) "
    rf"(?:take steps to )?(?P<verb>{'|'.join(_EXECUTION_VERBS)}) (?P<object>.+)$"
)
_ISO_DATE = r"[0-9]{4}-[0-9]{2}-[0-9]{2}"
_DATED_PREFIX = re.compile(rf"^on {_ISO_DATE}, ")
_DATED_SUFFIX = re.compile(rf" on {_ISO_DATE}$")


def _execution_key(text: str, *, directive: bool = False, source: bool = False) -> tuple[str, str, str] | None:
    text = " ".join(text.casefold().split()).rstrip(".")
    if source:
        text = _DATED_PREFIX.sub("", text)
    match = (_DIRECTIVE if directive else _EXECUTION).fullmatch(text)
    if not match:
        return None
    actor, verb, object_text = match.group("actor", "verb", "object")
    if source:
        object_text = _DATED_SUFFIX.sub("", object_text)
    return actor, verb if directive else _COMPLETED_VERBS[verb], object_text


def _same_directed_action(claim: tuple[str, str, str], directive: tuple[str, str, str] | None) -> bool:
    if directive is None or claim[:2] != directive[:2]:
        return False
    if claim[2] == directive[2]:
        return True
    # A directive may specify an extra system or implementation detail. Only
    # relax the warning side, not the separate confirmation of execution.
    claim_words = re.findall(r"\w+", claim[2])
    directive_words = re.findall(r"\w+", directive[2])
    if not (4 <= len(claim_words) < len(directive_words) <= len(claim_words) + 4):
        return False
    words = iter(directive_words)
    return all(word in words for word in claim_words)


class GroundingIndex:
    """Pre-tokenized deterministic corpus with one claim-matching interface.

    Document normalization, morphology, numeric facts, sentence tokenization,
    document frequency, and passage selection are computed once per check run.
    Callers provide a claim and an optional subset of document IDs and receive
    the complete lexical diagnostic needed by the public service contracts.
    """

    def __init__(self, documents: Mapping[str, str], *, allow_report_rounding: bool = False) -> None:
        self._allow_report_rounding = allow_report_rounding
        indexed: dict[str, _IndexedDocument] = {}
        frequencies: dict[str, int] = {}
        for document_id, text in documents.items():
            terms, _ = _matching_terms(text)
            term_set = frozenset(terms)
            contexts = _grounded_contexts(text)
            numeric_contexts = [
                (clause, anchor) for sentence, anchor in contexts for clause in _numeric_clauses(sentence)
            ]
            reported_quantities: dict[tuple[str, str], set[Decimal]] = {}
            if allow_report_rounding:
                for clause, anchor in numeric_contexts:
                    quantity = None if anchor else _reported_quantity(clause)
                    if quantity is not None:
                        context, _, value = quantity
                        reported_quantities.setdefault(context, set()).add(value)
            sentences = tuple(sentence for sentence, _ in contexts)
            sentence_terms = tuple(frozenset(_matching_terms(sentence)[0]) for sentence in sentences)
            explicit_polarity: dict[str, set[bool]] = {}
            for sentence, anchor in contexts:
                if not anchor and (polarity := _literal_polarity(sentence)) is not None:
                    key, negative = polarity
                    explicit_polarity.setdefault(key, set()).add(negative)
            indexed[document_id] = _IndexedDocument(
                text=text,
                terms=term_set,
                numeric_contexts=tuple(
                    _NumericContext(
                        clause,
                        frozenset(_matching_terms(clause)[0]),
                        frozenset(_numeric_fact_keys(clause)),
                        frozenset(anchor),
                        _numbered_labels(clause),
                    )
                    for clause, anchor in numeric_contexts
                ),
                sentences=sentences,
                sentence_terms=sentence_terms,
                sentence_anchors=tuple(frozenset(anchor) for _, anchor in contexts),
                table_anchors=frozenset(term for _, anchor in contexts for term in anchor),
                sentence_polarity_terms=tuple(frozenset(_polarity_terms(sentence)) for sentence in sentences),
                explicit_polarity=explicit_polarity,
                dated_event_sentences=tuple(_event_dates(sentence) for sentence, anchor in contexts if not anchor),
                reported_quantities=reported_quantities,
            )
            for term in term_set:
                frequencies[term] = frequencies.get(term, 0) + 1

        document_count = len(indexed)
        self._documents = indexed
        self._weights = {
            term: 1.0 + math.log((document_count + 1) / (frequency + 1)) for term, frequency in frequencies.items()
        }

    def _weight(self, term: str) -> float:
        # A claim term absent from the corpus is maximally rare. This prevents a
        # missing critical entity from being diluted by generic shared terms.
        if len(self._documents) <= 1:
            return 1.0
        return self._weights.get(term, 1.0 + math.log(len(self._documents) + 1))

    def _rounded_quantity_start(self, clause: str, candidate_ids: list[str]) -> int | None:
        quantity = _reported_quantity(clause)
        if quantity is None:
            return None
        context, start, claim_value = quantity
        values = {
            value for source in candidate_ids for value in self._documents[source].reported_quantities.get(context, ())
        }
        with localcontext() as decimal_context:
            decimal_context.prec = 20
            if values and all(value.quantize(claim_value, rounding=ROUND_HALF_UP) == claim_value for value in values):
                return start
        return None

    def _weighted_overlap(self, claim_terms: set[str], document_terms: frozenset[str]) -> float:
        denominator = sum(self._weight(term) for term in claim_terms)
        if not denominator:
            return 0.0
        numerator = sum(self._weight(term) for term in claim_terms & document_terms)
        return numerator / denominator

    def _best_sentence(self, document: _IndexedDocument, claim_terms: set[str]) -> str:
        best_sentence = ""
        best_score = 0.0
        for sentence, sentence_terms in zip(document.sentences, document.sentence_terms):
            score = sum(self._weight(term) for term in claim_terms & sentence_terms)
            if score > best_score:
                best_score = score
                best_sentence = sentence
        return best_sentence

    def _best_passage(self, document: _IndexedDocument, claim_terms: set[str], window: int = 3) -> str:
        best_excerpt = ""
        best_score = 0.0
        for start in range(len(document.sentences)):
            end = min(len(document.sentences), start + window)
            passage_terms = frozenset().union(*document.sentence_terms[start:end])
            score = sum(self._weight(term) for term in claim_terms & passage_terms)
            if score > best_score:
                best_score = score
                best_excerpt = " ".join(document.sentences[start:end])
        if len(best_excerpt) > 300:
            best_excerpt = best_excerpt[:297].rstrip() + "..."
        return best_excerpt

    def completion_unconfirmed(self, claim_text: str, document_ids: Iterable[str]) -> bool:
        """Same literal action appears only as a directive, never as a matching completion."""
        key = _execution_key(claim_text)
        if key is None:
            return False
        directive_seen = False
        for document_id in document_ids:
            document = self._documents[document_id]
            for sentence, anchors in zip(document.sentences, document.sentence_anchors):
                if anchors:
                    continue
                if _execution_key(sentence, source=True) == key:
                    return False
                if _same_directed_action(key, _execution_key(sentence, directive=True, source=True)):
                    directive_seen = True
        return directive_seen

    def conflicting_excerpts(
        self, claim_text: str, document_ids: Optional[Iterable[str]] = None
    ) -> tuple[list[str], list[str]]:
        """Return affirmative and negative excerpt IDs for the same spelled-out proposition."""
        polarity = _literal_polarity(claim_text)
        if polarity is None:
            return [], []
        key, _ = polarity
        affirmative, negative = set(), set()
        for doc_id in self._documents if document_ids is None else document_ids:
            values = self._documents[doc_id].explicit_polarity.get(key, ())
            if False in values:
                affirmative.add(doc_id)
            if True in values:
                negative.add(doc_id)
        if not affirmative or not negative:
            return [], []
        return sorted(affirmative), sorted(negative)

    def polarity_conflicts(self, claim_text: str, document_id: str) -> list[str]:
        """Compare each explicit sentence/semicolon clause to its closest sentence.

        A negative clause must not borrow a positive clause's match, nor may an
        unrelated negative sentence satisfy the whole claim's polarity check.
        This remains a lexical diagnostic, not semantic entailment.
        """
        document = self._documents[document_id]
        conflicts: set[str] = set()
        clauses = re.split(r"(?<=[.!?])\s+|;", claim_text) if _polarity_cues(claim_text) else [claim_text]
        for clause in clauses:
            if not clause.strip():
                continue
            terms = _polarity_terms(clause)
            position = max(
                range(len(document.sentences)),
                key=lambda index: len(terms & document.sentence_polarity_terms[index]),
                default=None,
            )
            sentence = document.sentences[position] if position is not None else document.text
            claim_cues = _polarity_cues(clause)
            source_cues = _polarity_cues(sentence)
            if bool(claim_cues) != bool(source_cues):
                conflicts.update(claim_cues | source_cues)
        return sorted(conflicts)

    def _event_date_override(self, event: _EventDate, candidate_ids: list[str]) -> Optional[bool]:
        """Decide only an explicit competition between event roles for the same subject."""
        supported = False
        other_role = False
        date_taken_by_other_role = False
        for source in candidate_ids:
            for events in self._documents[source].dated_event_sentences:
                for observed in events:
                    if not event.subject.issubset(observed.subject):
                        continue
                    if observed.role == event.role:
                        supported |= observed.key == event.key
                    else:
                        other_role = True
                        date_taken_by_other_role |= observed.key == event.key
        if date_taken_by_other_role or (supported and other_role):
            return supported
        return None

    def match(self, claim_text: str, document_ids: Optional[Iterable[str]] = None) -> GroundingMatch:
        """Match a claim against all documents or a caller-selected subset."""
        candidate_ids = list(self._documents) if document_ids is None else list(document_ids)
        candidate_ids = [document_id for document_id in candidate_ids if document_id in self._documents]
        ordered_terms, displays = _matching_terms(claim_text)
        claim_terms = set(ordered_terms)

        # Keep the diagnostic source and span on the requested identifier,
        # even when another address shares more words or the proposed price.
        labels = _numbered_labels(claim_text)
        scoped_ids = []
        if len(labels) == 1:
            scoped_ids = [
                key
                for key in candidate_ids
                if any(_matches_label_scope(labels, c.labels) for c in self._documents[key].numeric_contexts)
            ]
        best_document_id: Optional[str] = None
        best_coverage = 0.0
        for document_id in scoped_ids or candidate_ids:
            coverage = self._weighted_overlap(claim_terms, self._documents[document_id].terms)
            if coverage > best_coverage or best_document_id is None:
                best_document_id = document_id
                best_coverage = coverage

        best_terms = self._documents[best_document_id].terms if best_document_id is not None else frozenset()
        missing_terms = tuple(displays[term] for term in ordered_terms if term not in best_terms)

        # A number elsewhere in the corpus is not support for this claim.
        # Retain multi-source support when the number-bearing sentence shares
        # meaningful claim context; ambiguous topical matches require review.
        context_terms = {
            term
            for term in claim_terms
            if not term.startswith(
                (
                    "numnumber-",
                    "numdate-",
                    "numpercent-",
                    "numcurrency-",
                    "nummeasure-",
                    "numquarter-",
                    "numreportperiod-",
                )
            )
        }
        # Match each numeric clause to its closest contexts, rather than pooling
        # every loosely related sentence. A different entity's number must not
        # satisfy a claim merely because both sentences say "employs staff".
        unmatched: set[str] = set()
        clauses = re.split(r";|(?<=[.!?])\s+|\b(?:and|but|и|но)\b", claim_text)
        for clause in clauses:
            mentions = _numeric_mentions(clause)
            if not mentions:
                continue
            clause_terms = set(_matching_terms(clause)[0])
            clause_context = {term for term in clause_terms if not term.startswith("num")}
            # Bounded proper-name anchor: "the Coral branch" cannot borrow
            # the value of "the Amber branch". This is not entity resolution.
            names = {_matching_term(name.casefold()) for name in re.findall(r"\b[Tt]he\s+([A-Z][a-z]{2,})\b", clause)}
            scored: list[tuple[float, frozenset[str]]] = []
            clause_labels = _numbered_labels(clause)
            for document_id in candidate_ids:
                document = self._documents[document_id]
                for context in document.numeric_contexts:
                    if clause_labels and not _matches_label_scope(clause_labels, context.labels):
                        continue
                    terms, numeric_facts, anchors = context.terms, context.facts, context.anchors
                    if anchors and not anchors.issubset(context_terms):
                        continue
                    if names and not names.issubset(terms):
                        continue
                    row_context = clause_context - (document.table_anchors - anchors) if anchors else clause_context
                    score = self._weighted_overlap(row_context, terms) if row_context else 1.0
                    scored.append((score, numeric_facts))
            # A number-free context can never support a claim number, so only
            # number-bearing contexts compete for "closest", per the documented
            # contract; fall back to all contexts when none carry numbers.
            bearing = [(score, facts) for score, facts in scored if facts]
            pool = bearing or scored
            best_score = max((score for score, _ in pool), default=0.0)
            closest_facts = [facts for score, facts in pool if score == best_score and score >= 0.4]
            report_periods = {mention["key"] for mention in mentions if mention["key"].startswith("numreportperiod-")}
            if report_periods:
                # If a closest clause states the selected window, don't borrow
                # its count from a tied clause describing another window.
                window_facts = [facts for facts in closest_facts if report_periods.issubset(facts)]
                if window_facts:
                    closest_facts = window_facts
                elif len(report_periods) > 1:
                    unmatched.update(mention["display"] for mention in mentions if mention["key"] in report_periods)
            facts = set().union(*closest_facts)
            if not clause_labels:
                for event in _event_dates(clause):
                    decision = self._event_date_override(event, candidate_ids)
                    if decision is False:
                        facts.discard(event.key)
                    elif decision is True:
                        facts.add(event.key)
            rounded_start = self._rounded_quantity_start(clause, candidate_ids) if self._allow_report_rounding else None
            unmatched.update(
                mention["display"]
                for mention in mentions
                if mention["key"] not in facts
                and (rounded_start is None or not mention["start"] <= rounded_start < mention["end"])
            )
        table_checks: list[dict] = []
        for document_id in candidate_ids:
            for check in _table_cell_checks(claim_text, self._documents[document_id].text):
                check["source_id"] = document_id
                table_checks.append(check)
        # A selected cell is stronger evidence than whole-row numeric overlap.
        # Never combine conflicting cells/sources into a passing provenance.
        if table_checks and all(check["status"] == "cell_consistent" for check in table_checks):
            unmatched.difference_update(mention["display"] for mention in _numeric_mentions(claim_text))
        for check in table_checks:
            unmatched.update(check["unmatched_numbers"])
        unmatched_numbers = tuple(sorted(unmatched))

        best_sentence = ""
        best_passage = ""
        if best_document_id is not None and best_coverage > 0:
            document = self._documents[best_document_id]
            best_sentence = self._best_sentence(document, claim_terms)
            if scoped_ids:
                # Use the same bounded clause for offsets when a sentence
                # contains two offers joined with a semicolon or conjunction.
                scoped = (
                    context for context in document.numeric_contexts if _matches_label_scope(labels, context.labels)
                )
                closest = max(scoped, key=lambda context: self._weighted_overlap(claim_terms, context.terms))
                best_sentence = closest.text.strip()
            best_passage = self._best_passage(document, claim_terms)

        return GroundingMatch(
            document_id=best_document_id,
            coverage=best_coverage,
            missing_terms=missing_terms,
            unmatched_numbers=unmatched_numbers,
            best_sentence=best_sentence,
            best_passage=best_passage,
            table_checks=tuple(table_checks),
        )


_POLARITY_CUE_PATTERN = re.compile(
    r"\b(?:not|no|never|none|neither|nor|without|cannot|can't|won't|doesn't|don't|didn't"
    r"|isn't|aren't|wasn't|weren't|hasn't|haven't|hadn't|shouldn't|wouldn't|couldn't"
    r"|denied|rejected|refused|declined|lacks|lacked|absent|ceased|suspended|terminated"
    r"|failed to|unable to|no longer"
    r"|не|нет|никогда|без|нельзя|невозможно|отклонил|отклонила|отклонили|отклонено"
    r"|отказал|отказала|отказали|приостановил|приостановила|приостановили|прекратил|прекратили"
    r"|لا|لم|لن|ليس|ليست|بدون|رفض|رفضت|رفضوا)\b"
)


def _polarity_terms(text: str) -> set[str]:
    # Match typographical compounds without changing numeric signs or quotes.
    return set(_matching_terms(re.sub(r"(?<=[^\W\d_])-(?=[^\W\d_])", " ", text))[0])


def _grounded_best_sentence(sentences: list[str], claim_terms: set[str]) -> str:
    """The single sentence with the highest claim-term overlap.

    Polarity is compared at sentence scope, not over the multi-sentence excerpt
    window: a neighbouring sentence that negates something else in the same
    document must not be read as negating this claim.
    """
    best_sentence = ""
    best_hits = 0
    for sentence in sentences:
        hits = len(claim_terms & set(_grounded_content_terms(sentence)))
        if hits > best_hits:
            best_hits = hits
            best_sentence = sentence
    return best_sentence


def _polarity_cues(text: str) -> set[str]:
    """Negation and denial cues in a text.

    Read on the normalized text rather than on content terms: the tokenizer
    treats ``not`` and ``no`` as stopwords and drops them, so a claim and its
    source can share every content term while asserting opposite things.
    """
    return set(_POLARITY_CUE_PATTERN.findall(_grounded_normalize(text)))


_LITERAL_NEGATION = re.compile(r"\b(?:not|не)\b")
_ENGLISH_NEGATION_AUX = re.compile(r"\b(?:am|is|are|was|were|have|has|had|do|does|did|can|will|must) $")
_RUSSIAN_NEGATION_STATUS = re.compile(
    r"^ (?:открыт[аоы]?|закрыт[аоы]?|одобрен[аоы]?|принят[аоы]?|"
    r"разреш[её]н[аоы]?|введ[её]н[аоы]?|доступ(?:ен|на|но|ны)|действу(?:ет|ют))\b"
)
_LITERAL_POSITIVE_GUARD = re.compile(
    r"\b(?:not only|не только|if|unless|whether|when|may|might|could|should|"
    r"and|or|but|said|says|reported|reports|claimed|claims|если|когда|ли|может|и|или|но|"
    r"сказал|сказала|сообщил|сообщила|заявил|заявила)\b"
)


def _literal_polarity(text: str) -> tuple[str, bool] | None:
    """Single plain proposition with one optional, standalone not/не.

    Keep token order, numerals, units and scope; do not stem words or assume
    equivalence of paraphrases. Leave quoted, conditional and compound
    propositions to review rather than treating their clauses as assertions.
    """
    normalized = _grounded_normalize(text).rstrip(".!?").strip()
    if not normalized or not re.fullmatch(r"[\w -]+", normalized) or _LITERAL_POSITIVE_GUARD.search(normalized):
        return None
    cues = _POLARITY_CUE_PATTERN.findall(normalized)
    negation = list(_LITERAL_NEGATION.finditer(normalized))
    if len(cues) != len(negation) or len(negation) > 1:
        return None
    if negation:
        match = negation[0]
        if match[0] == "not" and not _ENGLISH_NEGATION_AUX.search(normalized[: match.start()]):
            return None
        if match[0] == "не" and not _RUSSIAN_NEGATION_STATUS.match(normalized[match.end() :]):
            return None
    key = " ".join(_LITERAL_NEGATION.sub(" ", normalized).split())
    if len(_grounded_content_terms(key)) < 3:
        return None
    return key, bool(negation)


def _bounded_quote_difference(expected: str, actual: str, *, limit: int = 240) -> str:
    changes = [part for part in difflib.ndiff(expected.split(), actual.split()) if part.startswith(("- ", "+ "))]
    rendered = " ".join(changes) or "character-level difference"
    if len(rendered) > limit:
        return rendered[: limit - 3].rstrip() + "..."
    return rendered


def _quote_near_miss(quote_text: str, source_text: str, *, threshold: float = 0.95) -> dict | None:
    """Find a conservative typo-level candidate while preserving an absent verdict.

    Numeric facts and polarity cues must be identical. This prevents a highly
    similar quote with a changed amount, date, percentage, currency, or negation
    from being presented as a harmless transcription near miss.
    """
    quote = _normalize_quote_chars(quote_text)
    if len(quote) < 20 or len(quote) > 2000:
        return None

    quote_numbers = _numeric_fact_keys(quote)
    quote_polarity = _polarity_cues(quote)
    anchors = sorted(
        ((match.group(0), match.start()) for match in re.finditer(r"[^\W_]{3,}", quote, flags=re.UNICODE)),
        key=lambda item: len(item[0]),
        reverse=True,
    )[:8]
    if not anchors:
        return None

    max_delta = min(24, max(2, int(len(quote) * (1.0 - threshold)) + 2))
    best_ratio = 0.0
    best_candidate = ""

    for source in _quote_normalization_variants(source_text):
        checked: set[tuple[int, int]] = set()
        for anchor, anchor_offset in anchors:
            search_from = 0
            occurrences = 0
            while occurrences < 24:
                occurrence = source.find(anchor, search_from)
                if occurrence < 0:
                    break
                occurrences += 1
                search_from = occurrence + max(1, len(anchor))
                expected_start = occurrence - anchor_offset
                for start_delta in range(-max_delta, max_delta + 1):
                    start = max(0, expected_start + start_delta)
                    for length_delta in range(-max_delta, max_delta + 1):
                        length = len(quote) + length_delta
                        if length <= 0 or start + length > len(source):
                            continue
                        bounds = (start, start + length)
                        if bounds in checked:
                            continue
                        checked.add(bounds)
                        candidate = source[start : start + length].strip()
                        if _numeric_fact_keys(candidate) != quote_numbers:
                            continue
                        if _polarity_cues(candidate) != quote_polarity:
                            continue
                        ratio = difflib.SequenceMatcher(None, quote, candidate).ratio()
                        if ratio > best_ratio:
                            best_ratio = ratio
                            best_candidate = candidate

    if best_ratio < threshold:
        return None
    return {
        "similarity": round(best_ratio, 3),
        "difference": _bounded_quote_difference(quote, best_candidate),
    }


def _quote_check(quote_text: str, source_text: str) -> dict:
    if _quote_matches_source(quote_text, source_text):
        return {"status": "present"}
    near_miss = _quote_near_miss(quote_text, source_text)
    if near_miss:
        return {"status": "absent", "near_miss": near_miss}
    return {"status": "absent"}


def _grounded_contexts(text: str) -> list[tuple[str, tuple[str, ...]]]:
    """Keep wrapped prose and table headers with their local evidence context.

    Raw source text remains untouched for quote checks, hashing and ledgers.
    Blank paragraphs, bullets, headings and fenced code separate contexts.
    Table rows receive only their own column labels, never another row's facts.
    """
    tables = _table_rows(text)
    if tables and "|" not in text:
        # Give raw CSV the same row-scoped lexical contexts as Markdown.
        text = (
            "\n".join(" | ".join(row) for row in [tables[0][0], ["---"] * len(tables[0][0])])
            + "\n"
            + "\n".join(" | ".join(row) for _, row in tables)
        )
    lines = text.splitlines()
    blocks: list[tuple[str, tuple[str, ...]]] = []
    paragraph: list[str] = []

    def flush() -> None:
        if paragraph:
            # Join identifiable Markdown prose, not arbitrary line-oriented
            # records or RST/code listings which have no soft-wrap contract.
            markdown = any("**" in line or re.search(r"\]\([^)]*\)", line) for line in paragraph)
            blocks.extend([(" ".join(paragraph), ())] if markdown else [(line, ()) for line in paragraph])
            paragraph.clear()

    def cells(line: str) -> list[str]:
        return [cell.strip() for cell in line.strip().strip("|").split("|")]

    index = 0
    fenced = False
    while index < len(lines):
        line = lines[index].strip()
        if line.startswith(("```", "~~~")):
            flush()
            fenced = not fenced
            index += 1
            continue
        if fenced:
            flush()
            if line:
                blocks.append((line, ()))
            index += 1
            continue
        if index + 1 < len(lines) and "|" in line:
            headers = cells(line)
            divider = cells(lines[index + 1])
            if (
                len(headers) > 1
                and len(headers) == len(divider)
                and all(re.fullmatch(r":?-{3,}:?", value) for value in divider)
            ):
                flush()
                index += 2
                while index < len(lines) and "|" in lines[index] and lines[index].strip():
                    row = cells(lines[index])
                    if len(row) != len(headers):
                        break
                    row_text = "; ".join(f"{header}: {value}" for header, value in zip(headers, row))
                    blocks.append((row_text, tuple(_matching_terms(row[0])[0])))
                    index += 1
                continue
        if not line:
            flush()
        elif re.match(r"(?:#{1,6}\s|[-*+]\s|\d+[.)]\s)", line):
            flush()
            paragraph.append(line)
        elif "|" in line:
            flush()
            blocks.append((line, ()))
        else:
            if paragraph and re.match(r"[A-ZА-ЯЁ0-9]", line):
                flush()
            paragraph.append(line)
        index += 1
    flush()
    return [
        (part.strip(), anchors)
        for block, anchors in blocks
        for part in re.split(r"(?<=[.!?؟])\s+", block)
        if part.strip()
    ]


def _grounded_sentences(text: str) -> list[str]:
    return [sentence for sentence, _ in _grounded_contexts(text)]


def _grounded_best_passage(sentences: list[str], claim_terms: set[str], window: int = 3) -> str:
    """Window of consecutive sentences with the highest claim-term overlap."""
    best_excerpt = ""
    best_hits = 0
    for start in range(len(sentences)):
        chunk = " ".join(sentences[start : start + window])
        chunk_terms = set(_grounded_content_terms(chunk))
        hits = len(claim_terms & chunk_terms)
        if hits > best_hits:
            best_hits = hits
            best_excerpt = chunk
    if len(best_excerpt) > 300:
        best_excerpt = best_excerpt[:297].rstrip() + "..."
    return best_excerpt


def _table_rows(text: str) -> list[tuple[list[str], list[str]]]:
    """Read rectangular Markdown or standalone CSV/TSV. First column is row label.

    No HTML, escaped Markdown pipes, inferred multi-level headers or OCR.
    CSV uses the standard library, retaining empty and quoted cells.
    """
    lines = text.strip().splitlines()
    result: list[tuple[list[str], list[str]]] = []
    index = 0
    fenced = False
    while index < len(lines):
        if lines[index].lstrip().startswith(("```", "~~~")):
            fenced = not fenced
        if not fenced and index + 1 < len(lines) and "|" in lines[index]:
            headers = [cell.strip() for cell in lines[index].strip().strip("|").split("|")]
            divider = [cell.strip() for cell in lines[index + 1].strip().strip("|").split("|")]
            if (
                len(headers) > 1
                and len(headers) == len(divider)
                and all(re.fullmatch(r":?-{3,}:?", cell) for cell in divider)
            ):
                index += 2
                while index < len(lines) and "|" in lines[index]:
                    row = [cell.strip() for cell in lines[index].strip().strip("|").split("|")]
                    if len(row) != len(headers):
                        break
                    result.append((headers, row))
                    index += 1
                continue
        index += 1
    if result or not lines or "```" in text or "~~~" in text:
        return result
    delimiter = "\t" if "\t" in lines[0] else ","
    try:
        rows = [
            [cell.strip() for cell in row] for row in csv.reader(io.StringIO(text), delimiter=delimiter, strict=True)
        ]
    except csv.Error:
        return []
    if len(rows) < 2 or len(rows[0]) < 2 or any(len(row) != len(rows[0]) for row in rows):
        return []
    return [(rows[0], row) for row in rows[1:]]


def _table_cell_checks(claim: str, source: str) -> list[dict]:
    """Constrain explicitly named row/column claims to their intersection only."""
    normalized = _grounded_normalize(claim)

    def named(label: str) -> bool:
        label = _grounded_normalize(label)
        return bool(label and re.search(r"(?<!\w)" + re.escape(label) + r"(?!\w)", normalized))

    checks = []
    claim_mentions = _numeric_mentions(claim)
    for headers, row in _table_rows(source):
        if not row[0] or not named(row[0]):
            continue
        for column, (header, cell) in enumerate(zip(headers[1:], row[1:]), 1):
            if not header or not named(header):
                continue
            label_counts = Counter(mention["key"] for label in (row[0], header) for mention in _numeric_mentions(label))
            cell_facts = _numeric_fact_keys(cell)
            unmatched_values: set[str] = set()
            for mention in claim_mentions:
                key = mention["key"]
                if key in cell_facts:
                    continue
                # A year in a row label can explain that selector, but not a
                # second occurrence of the same value stated as the result.
                if label_counts[key]:
                    label_counts[key] -= 1
                else:
                    unmatched_values.add(mention["display"])
            unmatched = sorted(unmatched_values)
            checks.append(
                {
                    "row": row[0],
                    "column": header,
                    "column_index": column,
                    "cell": cell,
                    "status": "mismatch" if unmatched else "cell_consistent",
                    "unmatched_numbers": unmatched,
                }
            )
    return checks
