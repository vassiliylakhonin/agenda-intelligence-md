import test from 'node:test';
import assert from 'node:assert/strict';
import { generateBankabilityScreen } from '../src/corridor_bankability.js';
import { handleBankabilityUiRequest } from '../src/corridor_bankability_ui.js';

const fixture = {project_name: 'Fictional test', corridor_leg: 'Baku-Poti', capex_usd_m: 100, ifi_debt_usd_m: 70, dscr_min: 1.30};

test('Baku–Poti route prompt does not assign the Kars branch or confirm operating constraints', () => {
  const result = generateBankabilityScreen(fixture);
  assert.equal(result.corridor_leg, 'Baku-Poti');
  assert.match(result.corridor_bottleneck_analysis.bottleneck_description, /rail-to-port handoffs/);
  assert.match(result.corridor_bottleneck_analysis.bottleneck_description, /No current operating constraint has been verified/);
  assert.doesNotMatch(result.corridor_bottleneck_analysis.bottleneck_description, /BTK|Kars/);
});

test('stricter screen and debt ceiling are distinct and financing is not prescribed', () => {
  assert.equal(generateBankabilityScreen(fixture).bankability_status, 'BANKABLE_CORE');
  const atCeiling = generateBankabilityScreen({...fixture, ifi_debt_usd_m: 80});
  assert.equal(atCeiling.bankability_status, 'CONDITIONALLY_BANKABLE');
  assert.equal(atCeiling.covenant_checks.find(c => c.test === 'maximum_leverage').result, 'PASSES');
  const over = generateBankabilityScreen({...fixture, ifi_debt_usd_m: 81});
  assert.equal(over.bankability_status, 'HIGH_DEFAULT_RISK');
  assert.match(over.outstanding_conditions.join(' '), /actual lender terms have not been verified/);
  assert.doesNotMatch(over.outstanding_conditions.join(' '), /equity contribution must/);
});

test('scenario export identifies target DSCR and retains backward-compatible alias', () => {
  const { full_dossier: dossier } = generateBankabilityScreen(fixture, true);
  assert.match(dossier.dossier_markdown, /Caller-supplied minimum Debt Service Coverage Ratio/);
  assert.match(dossier.dossier_markdown, /no live constraint or sensitivity calculation/);
  assert.match(dossier.dossier_markdown, /debt share ≤ 70%/);
  assert.equal(dossier.waterfall_schedule_15yr.length, 15);
  for (const row of dossier.waterfall_schedule_15yr) {
    assert.equal(row.target_dscr, 1.30);
    assert.equal(row.projected_dscr, row.target_dscr);
    assert.equal(row.required_cfads_usd_m, Math.round(row.total_debt_service_usd_m * row.target_dscr * 100) / 100);
  }
});

test('public UI renders fictional defaults and actual scope rather than lender or live claims', async () => {
  const html = await handleBankabilityUiRequest(new Request('https://agendamcp.dpdns.org/corridor-bankability-screener')).text();
  assert.match(html, /Fictional port financing example/);
  assert.match(html, /do not describe an actual Aktau project/);
  assert.match(html, /Route questions to verify/);
  assert.match(html, /Illustrative check/);
  assert.match(html, /at most 70% of capital cost/);
  assert.match(html, /Target DSCR/);
  assert.doesNotMatch(html, /BTK Single-Track|Hydrological &amp; Chokepoint Sensitivity|Covenant Test/);
});
