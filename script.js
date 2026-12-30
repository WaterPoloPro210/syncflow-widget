// =========================================================
// SyncFlow Widget Control: Killswitch + Stats Tracker
// =========================================================

const SYNCFLOW_CONFIG = {
  statusUrl: "./config/status.json",          // Relative path on GitHub Pages
  clientId: "demo-hvac",                      // Change per client
  storageKey: "syncflow_widget_stats_v1",     // Must match admin.html
  webhookUrl: "",                             // Optional: paste Cloudflare/Apps Script URL later
  timeoutMs: 1500,                            // Fail-open timeout for killswitch
  fallbackEnabled: true                       // true = fail-open (never lose paid HVAC leads)
};

// 1. Read saved stats for a client
function loadWidgetStats(clientId = SYNCFLOW_CONFIG.clientId) {
  try {
    const raw = JSON.parse(localStorage.getItem(SYNCFLOW_CONFIG.storageKey) || "{}");
    return raw[clientId] || { views: 0, starts: 0, submits: 0, lastEventAt: null };
  } catch {
    return { views: 0, starts: 0, submits: 0, lastEventAt: null };
  }
}

// 2. Increment a stat ("views" | "starts" | "submits")
function recordWidgetStat(metric, clientId = SYNCFLOW_CONFIG.clientId) {
  const valid = ["views", "starts", "submits"];
  if (!valid.includes(metric)) return null;

  let current = loadWidgetStats(clientId);
  current = {
    ...current,
    [metric]: (current[metric] || 0) + 1,
    lastEventAt: new Date().toISOString()
  };

  try {
    const all = JSON.parse(localStorage.getItem(SYNCFLOW_CONFIG.storageKey) || "{}");
    all[clientId] = current;
    localStorage.setItem(SYNCFLOW_CONFIG.storageKey, JSON.stringify(all));
  } catch {
    // Ignore storage quota or private-browsing errors
  }

  // Optional webhook on form submit
  if (SYNCFLOW_CONFIG.webhookUrl && metric === "submits" && navigator.sendBeacon) {
    const payload = JSON.stringify({ clientId, event: metric, stats: current });
    navigator.sendBeacon(SYNCFLOW_CONFIG.webhookUrl, payload);
  }

  return current;
}

// 3. Check GitHub Pages killswitch (with fail-open timeout)
async function checkKillswitch(
  statusUrl = SYNCFLOW_CONFIG.statusUrl,
  clientId = SYNCFLOW_CONFIG.clientId
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SYNCFLOW_CONFIG.timeoutMs);

  try {
    const res = await fetch(`${statusUrl}?t=${Date.now()}`, {
      cache: "no-store",
      signal: controller.signal
    });
    if (!res.ok) {
      return { enabled: SYNCFLOW_CONFIG.fallbackEnabled, message: "" };
    }
    const data = await res.json();
    const clientCfg = data.clients?.[clientId] ?? data.global ?? {};
    return {
      enabled: clientCfg.enabled !== false,
      message: clientCfg.message || ""
    };
  } catch {
    return { enabled: SYNCFLOW_CONFIG.fallbackEnabled, message: "" };
  } finally {
    clearTimeout(timer);
  }
}

// 4. Initialize everything on page load
async function initSyncFlowControl() {
  const status = await checkKillswitch();

  // Always record a view when the widget script loads
  recordWidgetStat("views");

  // Expose helpers globally so inline HTML handlers or console can call them
  window.SyncFlowControl = {
    status,
    recordView: () => recordWidgetStat("views"),
    recordStart: () => recordWidgetStat("starts"),
    recordSubmit: () => recordWidgetStat("submits"),
    getStats: () => loadWidgetStats()
  };

  // Optional: auto-pause UI if killswitch is OFF
  if (!status.enabled) {
    console.warn("[SyncFlow] Widget paused via killswitch:", status.message);
    const widget = document.querySelector("#syncflow-widget, .syncflow-widget, [data-syncflow-widget]");
    if (widget) {
      widget.innerHTML = `
        <div style="padding:16px;font-family:system-ui,sans-serif;text-align:center;">
          <strong>24/7 Dispatch Help</strong>
          <p style="margin:8px 0 0;font-size:14px;color:#475569;">
            ${status.message || "Online intake is temporarily paused. Please call our office directly."}
          </p>
        </div>`;
    }
  }

  return status;
}

// Run automatically when the DOM is ready
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initSyncFlowControl);
} else {
  initSyncFlowControl();
}
