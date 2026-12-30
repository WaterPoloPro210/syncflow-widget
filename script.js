// =========================================================
// SyncFlow Widget Control: Killswitch + Stats + Event Hooks
// =========================================================

const SYNCFLOW_CONFIG = {
  statusUrl: "./config/status.json",
  clientId: "demo-hvac",
  storageKey: "syncflow_widget_stats_v1",
  webhookUrl: "",
  timeoutMs: 1500,
  fallbackEnabled: true
};

function loadWidgetStats(clientId = SYNCFLOW_CONFIG.clientId) {
  try {
    const raw = JSON.parse(localStorage.getItem(SYNCFLOW_CONFIG.storageKey) || "{}");
    return raw[clientId] || { views: 0, starts: 0, submits: 0, lastEventAt: null };
  } catch {
    return { views: 0, starts: 0, submits: 0, lastEventAt: null };
  }
}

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
  } catch {}

  if (SYNCFLOW_CONFIG.webhookUrl && metric === "submits" && navigator.sendBeacon) {
    const payload = JSON.stringify({ clientId, event: metric, stats: current });
    navigator.sendBeacon(SYNCFLOW_CONFIG.webhookUrl, payload);
  }

  return current;
}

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

function bindSyncFlowHooks() {
  const bubbleSelectors = [
    "#syncflow-bubble",
    ".syncflow-bubble",
    "[data-syncflow-launcher]",
    "button[aria-label*='24/7 Dispatch Help']"
  ];
  const submitSelectors = [
    "#syncflow-submit",
    ".syncflow-submit",
    "[data-syncflow-submit]",
    "form[data-syncflow-form]"
  ];

  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;

    if (bubbleSelectors.some((sel) => target.closest(sel))) {
      window.SyncFlowControl?.recordStart();
    }

    const submitMatch = target.closest(submitSelectors.join(","));
    if (submitMatch && submitMatch.matches("button, [type='submit'], [data-syncflow-submit]")) {
      window.SyncFlowControl?.recordSubmit();
    }
  });

  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (form instanceof HTMLFormElement && form.matches(submitSelectors.join(","))) {
      window.SyncFlowControl?.recordSubmit();
    }
  });
}

async function initSyncFlowControl() {
  const status = await checkKillswitch();

  recordWidgetStat("views");

  window.SyncFlowControl = {
    status,
    recordView: () => recordWidgetStat("views"),
    recordStart: () => recordWidgetStat("starts"),
    recordSubmit: () => recordWidgetStat("submits"),
    getStats: () => loadWidgetStats()
  };

  bindSyncFlowHooks();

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

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initSyncFlowControl);
} else {
  initSyncFlowControl();
}
