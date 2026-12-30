import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewAnswer} from '../src/answer-review.js';
import {numericFactKeys} from '../src/numeric-context.js';

// Bounded numeric context diagnostics, including positive conversion controls.
// Mirrors tests/test_numeric_context_units.py for the hosted worker port.
const review = (claim, source, extra={}) =>
  reviewAnswer({answer: `${claim} [source]`, sources: [{source_id: 'source', text: source}], numeric_context_check: true, ...extra});

for (const [claim, source] of [
  ['The Hazel container weighs 1 kg.', 'The Hazel container weighs 1000 grams.'],
  ['The Orchid cable spans 2 km.', 'The Orchid cable spans 2000 meters.'],
  ['The Fern session lasts 2 hours.', 'The Fern session lasts 120 minutes.'],
  ['The Thorn dose is 3 grams.', 'The Thorn dose is 3000 milligrams.'],
  ['Груз Лилия весит 2 килограмма.', 'Груз Лилия весит 2000 граммов.'],
  ['The Ash balance is -62 dollars.', 'The Ash balance is negative 62 dollars.'],
]) {
  test(`supported dimensional conversion does not require revision: ${claim}`, () => {
    const result = review(claim, source);
    assert.equal(result.route, 'human_review');
    assert.equal(result.factuality, 'not_assessed');
    assert.equal(result.semantic_support, 'not_assessed');
    assert.equal(result.units[0].support_status, 'supported');
    assert.deepEqual(result.units[0].unmatched_numbers, []);
  });
}

for (const [claim, source] of [
  ['The Lotus crate weighs 72 kilograms.', 'The Lotus crate weighs 72 grams.'],
  ['The Lotus crate weighs 72 meters.', 'The Lotus crate weighs 72 grams.'],
  ['The Ash balance is positive 62 dollars.', 'The Ash balance is negative 62 dollars.'],
  ['The Oak session lasts 6 hours.', 'The Oak session lasts 6 minutes.'],
  ['The Olive branch employs 96 staff.', 'The Olive branch employs 48 staff. The Hawthorn branch employs 96 staff.'],
  ['The Olive branch employs 96 staff.', 'The Olive branch employs 48 staff and the Hawthorn branch employs 96 staff.'],
  ['The Olive branch employs 96 staff.', 'The Hawthorn branch employs 96 staff.'],
  ['The Olive branch employs 96 staff.', 'The Olive branch employs 48 staff and uses 96 desks.'],
]) {
  test(`wrong unit, sign, entity or attribute requires review: ${claim}`, () => {
    const result = review(claim, source);
    assert.equal(result.route, 'revise');
    assert.equal(result.units[0].support_status, 'contradicted');
    assert.ok(result.units[0].unmatched_numbers.length);
    assert.equal(result.findings[0].code, 'number_absent_from_cited_sources');
  });
}

test('explicit multiple claims keep their own numeric context', () => {
  const result = review(
    'The Olive branch employs 48 staff and the Hawthorn branch employs 96 staff.',
    'The Olive branch employs 48 staff. The Hawthorn branch employs 96 staff.',
  );
  assert.equal(result.route, 'human_review');
  assert.equal(result.units[0].support_status, 'supported');
});

test('measurement parser does not steal currency scales', () => {
  assert.deepEqual(numericFactKeys('-$5M'), numericFactKeys('-5000000 USD'));
  assert.deepEqual(numericFactKeys('5m USD'), numericFactKeys('5000000 USD'));
  assert.deepEqual(numericFactKeys('5 m'), numericFactKeys('500 cm'));
});

test('dates, percent and thousands separators canonicalize', () => {
  assert.deepEqual(numericFactKeys('closed on 2026-03-05'), numericFactKeys('closed on 05.03.2026'));
  assert.deepEqual(numericFactKeys('a 12 percent fee'), numericFactKeys('a 12% fee'));
  assert.deepEqual(numericFactKeys('12,000 grams'), numericFactKeys('12000 grams'));
  assert.deepEqual(numericFactKeys('1 200 boxes'), numericFactKeys('1200 boxes'));
  assert.notDeepEqual(numericFactKeys('8 percent'), numericFactKeys('8 dollars'));
});

// Synthetic report-review first-use regressions: reference and numeric checks only.
// The semantic limitations are expected and never become a relay authorization.
const reportCases = [
  {
    "id": "R01",
    "goal": "flag unsupported second count",
    "answer": "The project reached 102 trainees and trained 25 mentors. [s1]",
    "sources": [
      {
        "source_id": "s1",
        "text": "The project reached 102 trainees and trained 19 mentors."
      }
    ],
    "expected": {
      "route": "revise",
      "code": "number_absent_from_cited_sources"
    }
  },
  {
    "id": "R02",
    "goal": "flag wrong date",
    "answer": "The reporting rule became effective on 1 June 2026. [s1]",
    "sources": [
      {
        "source_id": "s1",
        "text": "The reporting rule became effective on 1 May 2026."
      }
    ],
    "expected": {
      "route": "revise",
      "code": "number_absent_from_cited_sources"
    }
  },
  {
    "id": "R03",
    "goal": "no numeric false positive, retain human review",
    "answer": "Net sample mass was 2500 g. [s1]",
    "sources": [
      {
        "source_id": "s1",
        "text": "Net sample mass was 2.5 kg."
      }
    ],
    "expected": {
      "route": "human_review"
    }
  },
  {
    "id": "R04",
    "goal": "flag wrong denominator",
    "answer": "60 out of 120 surveyed participants reported using the service. [s1]",
    "sources": [
      {
        "source_id": "s1",
        "text": "60 out of 100 surveyed participants reported using the service."
      }
    ],
    "expected": {
      "route": "revise",
      "code": "number_absent_from_cited_sources"
    }
  },
  {
    "id": "R05",
    "goal": "semantic mismatch, must not claim assessed",
    "answer": "The programme served 80 women entrepreneurs in District A. [s1]",
    "sources": [
      {
        "source_id": "s1",
        "text": "The programme served 80 men entrepreneurs in District A."
      }
    ],
    "expected": {
      "route": "human_review",
      "scopeGap": true
    }
  },
  {
    "id": "R06",
    "goal": "exact quotation found, retain human review",
    "answer": "The audit says \"three warehouses\" [s1]",
    "sources": [
      {
        "source_id": "s1",
        "text": "The audit lists three warehouses in the sample."
      }
    ],
    "expected": {
      "route": "human_review"
    }
  },
  {
    "id": "R07",
    "goal": "flag quote absent",
    "answer": "The audit says \"three approved warehouses\" [s1]",
    "sources": [
      {
        "source_id": "s1",
        "text": "The audit lists three proposed warehouses in the sample."
      }
    ],
    "expected": {
      "route": "revise",
      "code": "quote_not_found"
    }
  },
  {
    "id": "R08",
    "goal": "flag unknown source",
    "answer": "The invoice lists 12 items. [s2]",
    "sources": [
      {
        "source_id": "s1",
        "text": "The invoice lists 12 items."
      }
    ],
    "expected": {
      "route": "revise",
      "code": "unknown_source"
    }
  },
  {
    "id": "R09",
    "goal": "explicitly flag or surface contradictory supplied numbers, never authorize",
    "answer": "The project reached 102 trainees in Q2. [s1] [s2]",
    "sources": [
      {
        "source_id": "s1",
        "text": "The project reached 102 trainees in Q2."
      },
      {
        "source_id": "s2",
        "text": "The project reached 120 trainees in Q2."
      }
    ],
    "expected": {
      "route": "human_review",
      "scopeGap": true
    }
  },
  {
    "id": "R10",
    "goal": "flag wrong row value where numeric context can distinguish; table semantics unsupported",
    "answer": "| District North | 30 participants | [s1]",
    "sources": [
      {
        "source_id": "s1",
        "text": "| District | Participants |\n| --- | --- |\n| District North | 20 |\n| District South | 30 |"
      }
    ],
    "expected": {
      "route": "revise",
      "code": "number_absent_from_cited_sources"
    }
  },
  {
    "id": "R10-control",
    "goal": "R10-control",
    "answer": "| District North | 20 participants | [s1]",
    "sources": [
      {
        "source_id": "s1",
        "text": "| District | Participants |\n| --- | --- |\n| District North | 20 |\n| District South | 30 |"
      }
    ],
    "expected": {
      "route": "human_review"
    }
  },
  {
    "id": "R10-prose",
    "goal": "R10-prose",
    "answer": "District North had 20 participants. [s1]",
    "sources": [
      {
        "source_id": "s1",
        "text": "| District | Participants |\n| --- | --- |\n| District North | 20 |\n| District South | 30 |"
      }
    ],
    "expected": {
      "route": "human_review"
    }
  },
  {
    "id": "R10-prose-wrong",
    "goal": "R10-prose-wrong",
    "answer": "District North had 30 participants. [s1]",
    "sources": [
      {
        "source_id": "s1",
        "text": "| District | Participants |\n| --- | --- |\n| District North | 20 |\n| District South | 30 |"
      }
    ],
    "expected": {
      "route": "revise",
      "code": "number_absent_from_cited_sources"
    }
  },
  {
    "id": "R10-mixed",
    "goal": "R10-mixed",
    "answer": "District North had 30 participants. [s1]",
    "sources": [
      {
        "source_id": "s1",
        "text": "The table is a synthetic\nsummary of district counts.\n\n| District | Participants |\n| --- | --- |\n| District North | 20 |\n| District South | 30 |\n\nThe programme coordinator is not identified."
      }
    ],
    "expected": {
      "route": "revise",
      "code": "number_absent_from_cited_sources"
    }
  },
  {
    "id": "R10-wrapped-prose",
    "goal": "R10-wrapped-prose",
    "answer": "The Orchid cable spans 2 km. [s1]",
    "sources": [
      {
        "source_id": "s1",
        "text": "The Orchid cable spans\n2000 meters."
      }
    ],
    "expected": {
      "route": "human_review"
    }
  },
  {
    "id": "R10-mixed-prose",
    "goal": "R10-mixed-prose",
    "answer": "The Orchid cable spans 2 km. [s1]",
    "sources": [
      {
        "source_id": "s1",
        "text": "The Orchid cable spans\n2000 meters.\n\n| District | Participants |\n| --- | --- |\n| District North | 20 |\n| District South | 30 |"
      }
    ],
    "expected": {
      "route": "human_review"
    }
  },
  {
    "id": "R10-CRLF",
    "goal": "R10-CRLF",
    "answer": "District North had 30 participants. [s1]",
    "sources": [
      {
        "source_id": "s1",
        "text": "| District | Participants |\r\n| --- | --- |\r\n| District North | 20 |\r\n| District South | 30 |"
      }
    ],
    "expected": {
      "route": "revise",
      "code": "number_absent_from_cited_sources"
    }
  }
];
for (const {id, goal, answer, sources, expected} of reportCases) {
  test(`report evidence ${id}: ${goal}`, () => {
    const result = reviewAnswer({answer, sources, numeric_context_check: true});
    assert.equal(result.route, expected.route);
    if (expected.code) assert.ok(result.findings.some(finding => finding.code === expected.code));
    assert.equal(result.human_review_required, true);
    assert.equal(result.authorization_granted, false);
    assert.equal(result.semantic_support, 'not_assessed');
    assert.equal(result.factuality, 'not_assessed');
    if (id === 'R10') assert.deepEqual(result.units[0].unmatched_numbers, ['30']);
  });
}
