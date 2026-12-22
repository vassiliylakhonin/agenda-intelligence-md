import { PAYMENT_CLIENT_SCRIPT } from "./payment-client.js";
import { AGENDA_PUBLIC_ORIGIN } from "./web-discovery.js";

export const BANKABILITY_PAGE_PATH = "/corridor-bankability-screener";
const BANKABILITY_CANONICAL_URL = AGENDA_PUBLIC_ORIGIN + BANKABILITY_PAGE_PATH;
import { BASE_USDC_CONTRACT, BASE_USDC_WALLET, SUPPORT_CONTACT_EMAIL, TIER_BANKABILITY_DOSSIER_USDC_AMOUNT, VERSION } from "./profiles.js";

export function handleBankabilityUiRequest(request, env = {}) {
  const url = new URL(request.url);
  const origin = url.origin;
  const isPublicSite = url.hostname === new URL(AGENDA_PUBLIC_ORIGIN).hostname;
  if (isPublicSite && (url.pathname !== BANKABILITY_PAGE_PATH || origin !== AGENDA_PUBLIC_ORIGIN)) {
    return Response.redirect(BANKABILITY_CANONICAL_URL + url.search, 308);
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${isPublicSite ? `<link rel="canonical" href="${BANKABILITY_CANONICAL_URL}">` : ""}
  <meta name="description" content="Free illustrative Trans-Caspian financing scenario. Compare supplied debt and coverage assumptions with example thresholds. Not a lender assessment.">
  <title>Trans-Caspian Corridor Financing Scenario Demo • Agenda Intelligence</title>
  <style>
    :root {
      --bg: #f3f5f9;
      --card-bg: #ffffff;
      --card-border: #dfe6ee;
      --text: #17202b;
      --muted: #536173;
      --accent: #0284c7;
      --accent-hover: #0369a1;
      --good: #0d9668;
      --bad: #dc2626;
      --warn: #b45309;
      --purple: #6366f1;
      --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      padding: 24px 16px;
      line-height: 1.5;
    }
    .container { max-width: 1180px; margin: 0 auto; }
    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 24px;
      border-bottom: 1px solid var(--card-border);
      margin-bottom: 24px;
      flex-wrap: wrap;
      gap: 12px;
    }
    .logo { font-size: 20px; font-weight: 700; color: var(--text); display: flex; align-items: center; gap: 8px; }
    .logo h1 { font: inherit; color: inherit; }
    .badge-live {
      background: rgba(16, 185, 129, 0.15);
      color: var(--good);
      border: 1px solid rgba(16, 185, 129, 0.3);
      padding: 3px 8px;
      border-radius: 9999px;
      font-size: 12px;
      font-family: var(--font-mono);
    }
    .grid { display: grid; grid-template-columns: 440px 1fr; gap: 24px; }
    @media (max-width: 900px) { .grid { grid-template-columns: 1fr; } }
    .card {
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 10px;
      padding: 20px;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06), 0 2px 8px rgba(15, 23, 42, 0.05);
    }
    .card-title {
      font-size: 16px;
      font-weight: 600;
      margin-bottom: 14px;
      color: var(--accent);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    label {
      display: block;
      font-size: 11px;
      font-weight: 600;
      color: var(--muted);
      margin-bottom: 5px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    input, select, textarea {
      width: 100%;
      background: #ffffff;
      border: 1px solid #cfd8e3;
      border-radius: 6px;
      color: var(--text);
      padding: 9px 12px;
      font-size: 13px;
      font-family: var(--font-mono);
      margin-bottom: 12px;
      outline: none;
      transition: border-color 0.2s;
    }
    input:focus, select:focus, textarea:focus { border-color: var(--accent); }
    .row { display: flex; gap: 10px; }
    .row > div { flex: 1; }
    .checkbox-row {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 12px;
      cursor: pointer;
    }
    .checkbox-row input {
      width: auto;
      margin-bottom: 0;
      cursor: pointer;
    }
    .checkbox-row span {
      font-size: 13px;
      color: var(--text);
    }
    .btn {
      background: var(--accent);
      color: #ffffff;
      font-weight: 600;
      border: none;
      padding: 11px 18px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 14px;
      transition: background 0.2s, transform 0.1s;
      width: 100%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
    }
    .btn:hover { background: var(--accent-hover); }
    .btn:active { transform: scale(0.99); }
    .btn-secondary {
      background: #ffffff;
      color: var(--text);
      border: 1px solid #cfd8e3;
    }
    .btn-secondary:hover { background: #f0f4f8; }
    .btn-pay {
      background: linear-gradient(135deg, #10b981 0%, #059669 100%);
      color: #fff;
      box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3);
      font-size: 15px;
      padding: 13px 20px;
    }
    .btn-pay:hover {
      background: linear-gradient(135deg, #059669 0%, #047857 100%);
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      margin-bottom: 16px;
    }
    .kpi-item {
      background: #f6f8fb;
      border: 1px solid #dfe6ee;
      padding: 12px;
      border-radius: 8px;
      text-align: center;
    }
    .kpi-label { font-size: 11px; color: var(--muted); text-transform: uppercase; }
    .kpi-val { font-size: 18px; font-weight: 700; color: var(--text); margin-top: 4px; font-family: var(--font-mono); }
    .notice-box {
      background: #fdf7ec;
      border-left: 4px solid var(--warn);
      padding: 12px;
      border-radius: 0 6px 6px 0;
      font-size: 12px;
      color: var(--muted);
      margin-bottom: 14px;
    }
    .notice-box strong { color: var(--warn); }
    .unlock-banner {
      background: linear-gradient(180deg, #eef6ff 0%, #e4eefb 100%);
      border: 1px solid #3b82f6;
      border-radius: 8px;
      padding: 18px;
      margin-top: 16px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
      font-family: var(--font-mono);
      margin-top: 10px;
    }
    th, td {
      padding: 8px 10px;
      text-align: right;
      border-bottom: 1px solid #e5eaf1;
    }
    th:first-child, td:first-child { text-align: left; }
    th { color: var(--muted); font-weight: 600; background: #f6f8fb; }
    tr:hover { background: rgba(15, 23, 42, 0.03); }
    .memo-container {
      background: #f6f8fb;
      border: 1px solid #dfe6ee;
      border-radius: 6px;
      padding: 16px;
      font-size: 13px;
      line-height: 1.6;
      max-height: 400px;
      overflow-y: auto;
      white-space: pre-wrap;
      font-family: var(--font-mono);
      margin-top: 14px;
    }
    .zero-retention {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      color: var(--muted);
      margin-top: 12px;
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <div class="logo">
          <h1>Trans-Caspian Corridor Financing Scenario Demo</h1>
          <span class="badge-live">Free demo</span>
        </div>
        <p style="color:var(--muted); font-size:13px; margin-top:4px;">
          Explore how supplied financing assumptions compare with example thresholds. The demo does not forecast cash flows, verify inputs, or assess lender readiness.
        </p>
      </div>
      <p><a href="/work-with-vassiliy#central-asia-research">Discuss a source-backed project review</a></p>
    </header>

    <div class="grid">
      <!-- Left: Input Form -->
      <div class="card">
        <div class="card-title">
          <span>📝 Project Parameters</span>
          <span style="font-size:12px; color:var(--muted);">Free scenario</span>
        </div>

        <label>Project Title</label>
        <input type="text" id="projectName" value="Fictional port financing example">
        <p style="color:var(--muted); font-size:12px;">The prefilled project and figures are fictional. They do not describe an actual Aktau project.</p>

        <label>Corridor Segment / Node</label>
        <select id="corridorLeg">
          <option value="Aktau-Baku" selected>Aktau-Baku (Caspian Maritime Feeder &amp; Port)</option>
          <option value="Khorgos-Aktau">Khorgos-Aktau (Kazakhstan Rail Spine &amp; Gauge Interchange)</option>
          <option value="Baku-Poti">Baku-Poti (Azerbaijan–Georgia rail to port)</option>
          <option value="Poti-Constanta">Poti-Constanta (Black Sea Maritime Feeder)</option>
          <option value="MULTI_LEG">MULTI_LEG (Trans-Caspian Multimodal End-to-End)</option>
        </select>

        <div class="row">
          <div>
            <label>Total CapEx ($M USD)</label>
            <input type="number" id="capexUsdM" value="45.0" step="0.5" min="1">
          </div>
          <div>
            <label>Assumed senior debt ($M USD)</label>
            <input type="number" id="ifiDebtUsdM" value="31.5" step="0.5" min="1">
          </div>
        </div>

        <div class="row">
          <div>
            <label>Assumed minimum DSCR</label>
            <input type="number" id="dscrMin" value="1.30" step="0.01" min="0.5">
          </div>
          <div>
            <label>Illustrative Fixed Interest Rate (%)</label>
            <input type="number" id="marginPct" value="5.5" readonly>
          </div>
        </div>

        <label class="checkbox-row">
          <input type="checkbox" id="currencyMismatch" checked>
          <span>FX Mismatch (Local tariff revenue vs USD/EUR debt)</span>
        </label>

        <label class="checkbox-row">
          <input type="checkbox" id="sovereignGuarantee">
          <span>Assume a sovereign guarantee (not verified)</span>
        </label>

        <button class="btn" id="btnScreen">Run free scenario</button>

        <div class="zero-retention">
          Evaluation is stateless. Transport and usage telemetry follow the published privacy policy; this is not a zero-retention guarantee.
        </div>
      </div>

      <!-- Right: Evaluation Results & x402 Payment Unlock -->
      <div class="card">
        <div class="card-title">
          <span>Illustrative threshold comparison</span>
          <span id="tierBadge" class="badge-live" style="background:rgba(56,189,248,0.15); color:var(--accent); border-color:rgba(56,189,248,0.3);">
            Free preview
          </span>
        </div>

        <!-- KPI Grid -->
        <div class="kpi-grid">
          <div class="kpi-item">
            <div class="kpi-label">Scenario result</div>
            <div class="kpi-val" id="kpiVerdict" style="color:var(--good); font-size:14px; margin-top:8px;">ILLUSTRATIVE EXAMPLE</div>
          </div>
          <div class="kpi-item">
            <div class="kpi-label">Minimum DSCR assumption</div>
            <div class="kpi-val" id="kpiDscr">1.30x</div>
          </div>
          <div class="kpi-item">
            <div class="kpi-label">Senior Leverage</div>
            <div class="kpi-val" id="kpiLeverage">70.0%</div>
          </div>
        </div>

        <!-- Bottlenecks & Hydrology Warning -->
        <div class="notice-box" id="bottleneckNotice">
          <strong>Route questions to verify:</strong>
          <span id="bottleneckText">Run the free scenario to see a qualitative note for the selected corridor segment. It is not live monitoring.</span>
        </div>

        <!-- Covenant Matrix Table -->
        <div style="font-size:12px; font-weight:600; color:var(--muted); text-transform:uppercase; margin-bottom:6px;">
          Example thresholds, not lender terms. The stricter result also requires positive debt of at most 70% of capital cost and assumed DSCR of at least 1.30x.
        </div>
        <table id="covenantTable">
          <thead>
            <tr>
              <th>Illustrative check</th>
              <th>Threshold</th>
              <th>Scenario value</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody id="covenantRows">
            <tr>
              <td>Minimum DSCR Floor</td>
              <td>1.20x</td>
              <td>1.30x</td>
              <td style="color:var(--good);">PASSES</td>
            </tr>
            <tr>
              <td>Additional DSCR threshold</td>
              <td>1.30x</td>
              <td>1.30x</td>
              <td style="color:var(--good);">PASSES</td>
            </tr>
            <tr>
              <td>Maximum Leverage</td>
              <td>&le; 80%</td>
              <td>70.0%</td>
              <td style="color:var(--good);">PASSES</td>
            </tr>
          </tbody>
        </table>

        <!-- Paid Tier Unlock Section -->
        <div class="unlock-banner" id="unlockBanner">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:12px;">
            <div>
              <h4 style="font-size:15px; color:var(--text); font-weight:700;">Optional scenario memo and JSON schedule</h4>
              <p style="font-size:12px; color:var(--muted); margin-top:2px;">
                Includes an illustrative 15-year JSON debt schedule and Markdown scenario memo. Assumptions: 15-year tenor, 5.5% interest rate. No Excel/PDF file or lender certification.
              </p>
            </div>
            <div style="text-align:right;">
              <span style="font-size:22px; font-weight:800; color:var(--text); font-family:var(--font-mono);">${TIER_BANKABILITY_DOSSIER_USDC_AMOUNT} USDC</span>
              <span style="font-size:12px; color:var(--accent);">on Base</span>
            </div>
          </div>

          <p>The preview is free. For a reviewed analysis or help without a wallet,
            <a href="mailto:${SUPPORT_CONTACT_EMAIL}?subject=Corridor%20analysis%20scope%20and%20quote">discuss the scope and request a quote</a>.
            That is separate from the automated export.</p>
          <p>Agent clients: <a href="/.well-known/x402">see the exact operation and x402 payment terms</a>.</p>
          <details>
            <summary>Browser wallet payment or recovery (legacy)</summary>
            <p>This path needs both a Base USDC transfer and a signature for the exact request. Do not send a standalone transfer.</p>
            <button class="btn btn-secondary" id="btnConnect" style="width:auto; padding:8px 16px;">Connect browser wallet</button>
            <button class="btn btn-pay" id="btnPayUnlock">Pay ${TIER_BANKABILITY_DOSSIER_USDC_AMOUNT} USDC in a Base wallet</button>
            <div id="payStatus" role="status" style="font-size:12px; color:var(--muted); margin-top:8px; text-align:center; font-family:var(--font-mono);"></div>
          </details>
        </div>

        <!-- Unlocked Full Dossier View (Hidden until paid) -->
        <div id="unlockedView" style="display:none; margin-top:20px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <div style="font-size:14px; font-weight:700; color:var(--good);">
              ✅ 15-Year Deterministic Debt Service Waterfall
            </div>
            <div style="display:flex; gap:8px;">
              <button class="btn btn-secondary" id="btnDownloadMd" style="width:auto; padding:6px 12px; font-size:12px;">Download Memo (.md)</button>
              <button class="btn btn-secondary" id="btnDownloadJson" style="width:auto; padding:6px 12px; font-size:12px;">Download Waterfall (.json)</button>
            </div>
          </div>

          <div style="max-height:240px; overflow-y:auto; border:1px solid #dfe6ee; border-radius:6px;">
            <table>
              <thead>
                <tr>
                  <th>Yr</th>
                  <th>Opening Debt</th>
                  <th>Principal</th>
                  <th>Interest</th>
                  <th>Total Service</th>
                  <th>Closing Debt</th>
                  <th>Req. CFADS</th>
                  <th>Target DSCR</th>
                </tr>
              </thead>
              <tbody id="waterfallRows"></tbody>
            </table>
          </div>

          <div style="font-size:13px; font-weight:600; color:var(--accent); margin-top:16px;">
            Illustrative scenario memo (not lender-issued)
          </div>
          <div class="memo-container" id="memoText"></div>
        </div>

      </div>
    </div>

    <!-- Bottom Footer -->
    <div class="card" style="margin-top:24px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
      <div style="font-size:12px; color:var(--muted);">
        USDC Token Contract: <code style="color:var(--accent);">${BASE_USDC_CONTRACT}</code> &bull; Version: <code style="color:var(--accent);">v${VERSION}</code>
      </div>
      <div style="display:flex; gap:10px;">
        <a href="${origin}/explorer" target="_blank" class="btn btn-secondary" style="width:auto; text-decoration:none; padding:6px 14px; font-size:12px;">M2M Escrow Explorer</a>
        <a href="https://agendamcp.dpdns.org/sample-dossier.html" target="_blank" class="btn btn-secondary" style="width:auto; text-decoration:none; padding:6px 14px; font-size:12px;">Sample Deal Dossier</a>
        <a href="${origin}/llms.txt" target="_blank" class="btn btn-secondary" style="width:auto; text-decoration:none; padding:6px 14px; font-size:12px;">llms.txt</a>
      </div>
    </div>
  </div>

  <script>
${PAYMENT_CLIENT_SCRIPT}
    var BASE_USDC = "${BASE_USDC_CONTRACT}";
    var RECIPIENT = "${BASE_USDC_WALLET}";
    var currentAccount = null;
    var cachedUnlockedDossier = null;

    var btnConnect = document.getElementById("btnConnect");
    var btnScreen = document.getElementById("btnScreen");
    var btnPayUnlock = document.getElementById("btnPayUnlock");
    var payStatus = document.getElementById("payStatus");
    var unlockedView = document.getElementById("unlockedView");
    var unlockBanner = document.getElementById("unlockBanner");
    var tierBadge = document.getElementById("tierBadge");

    // Wallet Connection (Brave Wallet / MetaMask)
    if (window.ethereum) {
      btnConnect.onclick = async function() {
        try {
          var accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
          if (accounts && accounts[0]) {
            currentAccount = accounts[0];
            btnConnect.innerText = currentAccount.slice(0, 6) + "..." + currentAccount.slice(-4);
            btnConnect.style.borderColor = "var(--good)";
            await ensureBaseNetwork();
          }
        } catch (e) {
          alert("Wallet connection failed: " + e.message);
        }
      };
    } else {
      var isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
      if (isMobile) {
        btnConnect.innerText = "🦊 Open in MetaMask";
        btnConnect.disabled = false;
        btnConnect.onclick = function() {
          var dappUrl = location.host + location.pathname;
          window.location.href = "https://metamask.app.link/dapp/" + dappUrl;
        };
      } else {
        btnConnect.innerText = "No Web3 Wallet";
        btnConnect.disabled = true;
      }
    }

    async function ensureBaseNetwork() {
      if (!window.ethereum) return;
      try {
        await window.ethereum.request({
          method: "wallet_switchEthereumChain",
          params: [{ chainId: "0x2105" }] // 8453 Base
        });
      } catch (switchError) {
        if (switchError.code === 4902) {
          try {
            await window.ethereum.request({
              method: "wallet_addEthereumChain",
              params: [{
                chainId: "0x2105",
                chainName: "Base",
                nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
                rpcUrls: ["https://mainnet.base.org"],
                blockExplorerUrls: ["https://basescan.org"]
              }]
            });
          } catch (addError) {
            throw addError;
          }
        } else {
          throw switchError;
        }
      }
      var chainId = await window.ethereum.request({ method: "eth_chainId" });
      if (Number(chainId) !== 8453) throw new Error("Base network is required before payment");
    }

    function formNumber(id) {
      var value = document.getElementById(id).value.trim();
      return value !== "" && Number.isFinite(Number(value)) ? Number(value) : null;
    }

    function getFormPayload() {
      var payload = {
        project_name: document.getElementById("projectName").value.trim(),
        corridor_leg: document.getElementById("corridorLeg").value,
        capex_usd_m: formNumber("capexUsdM"),
        ifi_debt_usd_m: formNumber("ifiDebtUsdM"),
        dscr_min: formNumber("dscrMin"),
        currency_mismatch: document.getElementById("currencyMismatch").checked,
        has_sovereign_guarantee: document.getElementById("sovereignGuarantee").checked
      };
      if (payload.project_name.length < 2 || payload.capex_usd_m === null || payload.capex_usd_m < 0.1 || payload.ifi_debt_usd_m === null || payload.ifi_debt_usd_m < 0 || payload.ifi_debt_usd_m > payload.capex_usd_m || payload.dscr_min === null || payload.dscr_min < 0) throw new Error("Enter project name, positive CAPEX, nonnegative debt not exceeding CAPEX, and a numeric nonnegative DSCR.");
      return payload;
    }

    // Run Free Screen
    btnScreen.onclick = async function() {
      btnScreen.innerText = "Checking example thresholds...";
      document.getElementById("kpiVerdict").innerText = "Not evaluated";
      document.getElementById("kpiDscr").innerText = "—";
      document.getElementById("kpiLeverage").innerText = "—";
      document.getElementById("covenantRows").innerHTML = "";
      document.getElementById("bottleneckText").innerText = "";
      try {
        var payload = getFormPayload();
        var resp = await fetch("/v1/corridor-bankability/screen", {
          method: "POST",
          headers: agendaTelemetryHeaders("/v1/corridor-bankability/screen", { "content-type": "application/json" }),
          body: JSON.stringify(payload)
        });
        var data = await resp.json();
        if (!resp.ok) throw new Error(JSON.stringify(data));
        renderTeaser(data);
      } catch (e) {
        alert("Screening failed: " + e.message);
      } finally {
        btnScreen.innerText = "Run free scenario";
      }
    };

    function renderTeaser(data) {
      var scenarioLabels = {
        BANKABLE_CORE: "Meets example thresholds",
        CONDITIONALLY_BANKABLE: "Scenario flags to review"
      };
      document.getElementById("kpiVerdict").innerText = scenarioLabels[data.bankability_status] ||
        (data.bankability_status ? "Review scenario flags" : "Not evaluated");
      if (data.bankability_status === "BANKABLE_CORE") {
        document.getElementById("kpiVerdict").style.color = "var(--good)";
      } else if (data.bankability_status === "CONDITIONALLY_BANKABLE") {
        document.getElementById("kpiVerdict").style.color = "var(--warn)";
      } else {
        document.getElementById("kpiVerdict").style.color = "var(--bad)";
      }

      document.getElementById("kpiDscr").innerText = (data.financial_metrics.dscr_minimum == null ? "Not applicable" : data.financial_metrics.dscr_minimum.toFixed(2) + "x");
      document.getElementById("kpiLeverage").innerText = (data.financial_metrics.debt_share_pct || 0).toFixed(1) + "%";

      if (data.corridor_bottleneck_analysis) {
        document.getElementById("bottleneckText").innerText = data.corridor_bottleneck_analysis.bottleneck_description;
      }

      var covenantRows = document.getElementById("covenantRows");
      covenantRows.innerHTML = "";
      var checkLabels = { minimum_dscr_floor: "Minimum DSCR floor", non_sovereign_dscr_margin: "Additional DSCR threshold", maximum_leverage: "Maximum leverage" };
      (data.covenant_checks || []).forEach(function(c) {
        var tr = document.createElement("tr");
        var resColor = c.result === "PASSES" ? "var(--good)" : (c.result === "FAILS" ? "var(--bad)" : "var(--warn)");
        var observed = c.observed_dscr != null ? c.observed_dscr.toFixed(2) + "x" : (c.observed_debt_share_pct != null ? c.observed_debt_share_pct + "%" : "N/A");
        tr.innerHTML = "<td>" + (checkLabels[c.test] || c.test.replace(/_/g, " ")) + "</td><td>" + c.threshold + "</td><td>" + observed + "</td><td style='color:" + resColor + "; font-weight:700;'>" + c.result + "</td>";
        covenantRows.appendChild(tr);
      });
    }

    var pendingDossierPayment = null;
    // Legacy browser wallet checkout (explicit opt-in).
    btnPayUnlock.onclick = async function() {
      if (btnPayUnlock.disabled) return;
      if (!window.ethereum) {
        var isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
        if (isMobile) {
          var dappUrl = location.host + location.pathname;
          window.location.href = "https://metamask.app.link/dapp/" + dappUrl;
          return;
        }
        alert("Please use Brave Browser with Brave Wallet or install MetaMask.");
        return;
      }

      try {
        var payload = pendingDossierPayment ? pendingDossierPayment.payload : getFormPayload();
        btnPayUnlock.disabled = true;
        if (!currentAccount) {
          var accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
          if (!accounts || !accounts[0]) throw new Error("No account selected.");
          currentAccount = accounts[0];
          btnConnect.innerText = currentAccount.slice(0, 6) + "..." + currentAccount.slice(-4);
        }

        await ensureBaseNetwork();

        payStatus.innerHTML = "⏳ Please confirm transfer of <strong>25 USDC</strong> in your Brave Wallet...";
        btnPayUnlock.disabled = true;

        // ERC-20 transfer(address to, uint256 amount)
        // transfer selector: 0xa9059cbb
        var cleanTo = RECIPIENT.toLowerCase().replace("0x", "");
        var paddedTo = cleanTo.padStart(64, "0");
        // 25.000000 USDC = 25,000,000 = 0x017d7840
        var amountRawHex = (25000000).toString(16).padStart(64, "0");
        var txData = "0xa9059cbb" + paddedTo + amountRawHex;

        var txHash = pendingDossierPayment ? pendingDossierPayment.txHash : await window.ethereum.request({
          method: "eth_sendTransaction",
          params: [{
            from: currentAccount,
            to: BASE_USDC,
            data: txData
          }]
        });

        payStatus.innerHTML = "🔗 Transaction broadcast: <code style='color:var(--accent);'>" + txHash.slice(0, 10) + "..." + txHash.slice(-8) + "</code>. Verifying with Cloudflare Edge...";

        pendingDossierPayment = pendingDossierPayment || { txHash: txHash, payload: payload, signature: null };
        // Obtain and sign the server's exact-request challenge; retain proof on retry.
        var options = { method: "POST", headers: agendaTelemetryHeaders("/v1/corridor-bankability/screen", { "content-type": "application/json", "x-payment-tx": txHash }), body: JSON.stringify(payload) };
        agendaShowRecovery({ url: "${origin}/v1/corridor-bankability/screen", options: options, tx: txHash, payer: currentAccount, signature: pendingDossierPayment.signature });
        if (pendingDossierPayment.signature) options.headers["x-payment-signature"] = pendingDossierPayment.signature;
        var resp = await fetch("/v1/corridor-bankability/screen", options);
        var data = await resp.json();
        if (resp.status === 401 && data.challenge_message && !pendingDossierPayment.signature) {
          var hex = "0x" + Array.from(new TextEncoder().encode(data.challenge_message)).map(function(b) { return b.toString(16).padStart(2, "0"); }).join("");
          pendingDossierPayment.signature = await window.ethereum.request({ method: "personal_sign", params: [hex, currentAccount] });
          agendaShowRecovery({ url: "${origin}/v1/corridor-bankability/screen", options: options, tx: txHash, payer: currentAccount, signature: pendingDossierPayment.signature });
          options.headers["x-payment-signature"] = pendingDossierPayment.signature;
          resp = await fetch("/v1/corridor-bankability/screen", options);
          data = await resp.json();
        }

        if (!resp.ok) throw new Error(JSON.stringify(data));
        if (data.unlocked_full_dossier && data.full_dossier) {
          pendingDossierPayment = null;
          cachedUnlockedDossier = data;
          unlockBanner.style.display = "none";
          tierBadge.innerText = "Unlocked ($25 USDC)";
          tierBadge.style.background = "rgba(16, 185, 129, 0.2)";
          tierBadge.style.color = "var(--good)";
          tierBadge.style.borderColor = "var(--good)";

          unlockedView.style.display = "block";
          renderFullDossier(data.full_dossier);
          alert("🎉 Scenario export is ready.");
        } else {
          throw new Error("No unlocked dossier returned");
        }

      } catch (err) {
        payStatus.innerText = "Payment or evaluation incomplete: " + err.message + (pendingDossierPayment ? ". Retry reuses payment " + pendingDossierPayment.txHash + ". If already claimed, contact support before paying again. Keep the hash if you close this page." : "");
        if (pendingDossierPayment) btnPayUnlock.innerText = "Retry dossier (no new payment)";
      } finally {
        btnPayUnlock.disabled = false;
      }
    };

    function renderFullDossier(dossier) {
      document.getElementById("memoText").innerText = dossier.dossier_markdown || "";

      var wfRows = document.getElementById("waterfallRows");
      wfRows.innerHTML = "";
      (dossier.waterfall_schedule_15yr || []).forEach(function(row) {
        var tr = document.createElement("tr");
        tr.innerHTML = "<td>" + row.year + "</td>" +
          "<td>$" + row.senior_debt_opening_usd_m.toFixed(2) + "M</td>" +
          "<td style='color:var(--good);'>$" + row.principal_usd_m.toFixed(2) + "M</td>" +
          "<td style='color:var(--warn);'>$" + row.interest_usd_m.toFixed(2) + "M</td>" +
          "<td style='font-weight:700;'>$" + row.total_debt_service_usd_m.toFixed(2) + "M</td>" +
          "<td>$" + row.senior_debt_closing_usd_m.toFixed(2) + "M</td>" +
          "<td>$" + row.required_cfads_usd_m.toFixed(2) + "M</td>" +
          "<td style='color:var(--accent); font-weight:700;'>" + ((row.target_dscr ?? row.projected_dscr) == null ? "Not applicable" : (row.target_dscr ?? row.projected_dscr).toFixed(2) + "x") + "</td>";
        wfRows.appendChild(tr);
      });
    }

    document.getElementById("btnDownloadMd").onclick = function() {
      if (!cachedUnlockedDossier || !cachedUnlockedDossier.full_dossier) return;
      var text = cachedUnlockedDossier.full_dossier.dossier_markdown;
      var blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "Corridor-Financing-Scenario.md";
      a.click();
    };

    document.getElementById("btnDownloadJson").onclick = function() {
      if (!cachedUnlockedDossier || !cachedUnlockedDossier.full_dossier) return;
      var text = JSON.stringify(cachedUnlockedDossier.full_dossier.waterfall_schedule_15yr, null, 2);
      var blob = new Blob([text], { type: "application/json;charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "15yr-Debt-Waterfall.json";
      a.click();
    };

    // Initial render on load
    btnScreen.click();
  </script>
</body>
</html>`;

  return new Response(request.method === "HEAD" ? null : html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=300"
    }
  });
}
