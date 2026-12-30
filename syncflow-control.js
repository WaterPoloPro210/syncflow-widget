// =========================================================
// SyncFlow Control Layer: Killswitch + Stats + Event Hooks
// =========================================================
(function () {
  const DEFAULTS = {
    statusUrl: "./config/status.json",
    clientId: "demo-hvac",
    storageKey: "syncflow_widget_stats_v1",
    webhookUrl: "",
    timeoutMs: 1500,
    fallbackEnabled: true,
    autoTrackView: true
  };

  function getClientIdFromPage() {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get("client");
    if (fromQuery) return fromQuery.trim();

    const mount = document.querySelector("[data-syncflow-client]");
    const fromAttr = mount?.getAttribute("data-syncflow-client");
    return (fromAttr || DEFAULTS.clientId).trim();
  }

  const state = {
    config: { ...DEFAULTS, clientId: getClientIdFromPage() },
    status: { enabled: true, message: "" },
    viewTracked: false,
    startTrackedForSession: false
  };

  function emptyStats() {
    return {
      views: 0,
      starts: 0,
      submits: 0,
      lastEventAt: null,
      lastUrgency: null
    };
  }

  function readAllStats() {
    try {
      const parsed = JSON.parse(localStorage.getItem(state.config.storageKey) || "{}");
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  function writeAllStats(all) {
    try {
      localStorage.setItem(state.config.storageKey, JSON.stringify(all));
      return true;
    } catch {
      return false;
    }
  }

  function loadWidgetStats(clientId = state.config.clientId) {
    const all = readAllStats();
    return { ...emptyStats(), ...(all[clientId] || {}) };
  }

  function sendWebhook(eventName, payload) {
    const url = state.config.webhookUrl;
    if (!url) return;

    const body = JSON.stringify({
      clientId: state.config.clientId,
      event: eventName,
      timestamp: new Date().toISOString(),
      ...payload
    });

    try {
      if (navigator.sendBeacon) {
        const blob = new Blob([body], { type: "application/json" });
        if (navigator.sendBeacon(url, blob)) return;
      }
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true
      }).catch(() => {});
    } catch {}
  }

  function recordWidgetStat(metric, meta = {}) {
    const valid = ["views", "starts", "submits"];
    if (!valid.includes(metric)) return null;

    const clientId = meta.clientId || state.config.clientId;
    const all = readAllStats();
    const current = { ...emptyStats(), ...(all[clientId] || {}) };

    current[metric] = (current[metric] || 0) + 1;
    current.lastEventAt = new Date().toISOString();
    if (meta.urgency) current.lastUrgency = meta.urgency;

    all[clientId] = current;
    writeAllStats(all);

    if (metric === "submits" || meta.forceWebhook) {
      sendWebhook(metric, { stats: current, meta });
    }

    window.dispatchEvent(
      new CustomEvent("syncflow:stat", {
        detail: { clientId, metric, stats: current, meta }
      })
    );

    return current;
  }

  async function checkKillswitch(
    statusUrl = state.config.statusUrl,
    clientId = state.config.clientId
  ) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), state.config.timeoutMs);

    try {
      const sep = statusUrl.includes("?") ? "&" : "?";
      const res = await fetch(`${statusUrl}${sep}t=${Date.now()}`, {
        cache: "no-store",
        signal: controller.signal
      });
      if (!res.ok) {
        return { enabled: state.config.fallbackEnabled, message: "" };
      }

      const data = await res.json();
      const globalCfg = data.global || {};
      const clientCfg = data.clients?.[clientId] || {};

      if (globalCfg.enabled === false) {
        return {
          enabled: false,
          message: clientCfg.message || globalCfg.message || ""
        };
      }

      if (clientCfg.enabled === false) {
        return {
          enabled: false,
          message: clientCfg.message || globalCfg.message || ""
        };
      }

      return {
        enabled: true,
        message: clientCfg.message || globalCfg.message || ""
      };
    } catch {
      return { enabled: state.config.fallbackEnabled, message: "" };
    } finally {
      clearTimeout(timer);
    }
  }

  function applyKillswitchUI(status) {
    state.status = status;
    const panel = document.getElementById("syncflow-panel");
    const pausedBox = document.getElementById("syncflow-paused");
    const form = document.getElementById("syncflow-form");
    const pausedMsg = document.getElementById("syncflow-paused-message");

    if (status.enabled) {
      if (pausedBox) pausedBox.hidden = true;
      if (form) form.hidden = false;
      return;
    }

    if (pausedMsg) {
      pausedMsg.textContent =
        status.message || "Online intake is temporarily paused. Please call our office directly.";
    }
    if (form) form.hidden = true;
    if (pausedBox) pausedBox.hidden = false;
    if (panel) panel.dataset.paused = "true";
  }

  function resetStats(clientId = state.config.clientId) {
    const all = readAllStats();
    delete all[clientId];
    writeAllStats(all);
  }

  async function init(overrides = {}) {
    state.config = {
      ...state.config,
      ...overrides,
      clientId: (overrides.clientId || state.config.clientId || DEFAULTS.clientId).trim()
    };

    const status = await checkKillswitch(state.config.statusUrl, state.config.clientId);
    applyKillswitchUI(status);

    if (state.config.autoTrackView && !state.viewTracked) {
      state.viewTracked = true;
      recordWidgetStat("views");
    }

    return status;
  }

  window.SyncFlowControl = {
    init,
    getConfig: () => ({ ...state.config }),
    getStatus: () => ({ ...state.status }),
    checkKillswitch,
    recordView: (meta) => recordWidgetStat("views", meta),
    recordStart: (meta) => {
      if (state.startTrackedForSession && !meta?.force) {
        return loadWidgetStats();
      }
      state.startTrackedForSession = true;
      return recordWidgetStat("starts", meta);
    },
    recordSubmit: (meta) => recordWidgetStat("submits", meta),
    getStats: (clientId) => loadWidgetStats(clientId),
    getAllStats: () => readAllStats(),
    resetStats,
    applyKillswitchUI
  };
})();
