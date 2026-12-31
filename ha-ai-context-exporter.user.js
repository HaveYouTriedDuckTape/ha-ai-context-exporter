// ==UserScript==
// @name         Home Assistant AI Context Exporter
// @namespace    https://github.com/HaveYouTriedDuckTape/ha-ai-context-exporter
// @version      2.2.0
// @description  Exports Home Assistant system profile, integrations, entities, devices, services, energy config, blueprints, UI automations/scripts, and diagnostics as AI-ready text files.
// @author       HaveYouTriedDuckTape
// @license      MIT
// @homepageURL  https://github.com/HaveYouTriedDuckTape/ha-ai-context-exporter
// @supportURL   https://github.com/HaveYouTriedDuckTape/ha-ai-context-exporter/issues
// @downloadURL  https://raw.githubusercontent.com/HaveYouTriedDuckTape/ha-ai-context-exporter/main/ha-ai-context-exporter.user.js
// @updateURL    https://raw.githubusercontent.com/HaveYouTriedDuckTape/ha-ai-context-exporter/main/ha-ai-context-exporter.user.js
// @match        http://homeassistant.local/*
// @match        http://homeassistant.local:8123/*
// @match        https://*.ui.nabu.casa/*
// @noframes
// @grant        GM_registerMenuCommand
// @grant        GM_setClipboard
// @grant        unsafeWindow
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const CONFIG = {
    excludeDomains: new Set(['update', 'tts', 'stt', 'conversation', 'persistent_notification']),
    skipServiceDomains: new Set([
      'notify', 'script', 'homeassistant', 'persistent_notification',
      'system_log', 'logger', 'frontend', 'recorder', 'backup', 'cloud', 'hassio',
    ]),
    corePlumbingComponents: new Set([
      'analytics', 'api', 'application_credentials', 'assist_pipeline', 'auth', 'automation',
      'backup', 'binary_sensor', 'blueprint', 'bluetooth', 'button', 'calendar', 'camera',
      'climate', 'cloud', 'config', 'conversation', 'counter', 'cover', 'default_config',
      'device_automation', 'device_tracker', 'dhcp', 'diagnostics', 'energy', 'event', 'fan',
      'file_upload', 'frontend', 'group', 'hardware', 'hassio', 'history', 'homeassistant',
      'homeassistant_alerts', 'http', 'humidifier', 'image', 'image_upload', 'input_boolean',
      'input_button', 'input_datetime', 'input_number', 'input_select', 'input_text', 'intent',
      'lawn_mower', 'light', 'lock', 'logbook', 'logger', 'lovelace', 'map', 'media_player',
      'media_source', 'mobile_app', 'my', 'network', 'notify', 'number', 'onboarding',
      'persistent_notification', 'person', 'recorder', 'remote', 'repairs', 'scene', 'schedule',
      'script', 'search', 'select', 'sensor', 'siren', 'ssdp', 'stt', 'sun', 'switch',
      'system_health', 'system_log', 'tag', 'text', 'time', 'timer', 'todo', 'trace', 'tts',
      'update', 'usb', 'vacuum', 'valve', 'wake_word', 'water_heater', 'weather', 'webhook',
      'websocket_api', 'zeroconf', 'zone',
    ]),
    excludeHidden: false,
    maxListItems: 15,
    maxDisabledEntities: 250,
    maxErrorLogLines: 140,
    requestTimeoutMs: 30000,
    fetchConcurrency: 5,
  };

  const SENSITIVE_KEY_RE = /(password|passwd|passcode|token|secret|api[_-]?key|access[_-]?key|auth[_-]?key|webhook[_-]?id|authorization|private[_-]?key|client[_-]?secret|passphrase|pin_code|alarm_code|^pin$)/i;
  const PIN_ACTION_RE = /^(alarm_control_panel|lock)\./i;
  const URL_CRED_RE = /([a-z][a-z0-9+.-]*:\/\/)([^/\s:@]+):([^/\s@]+)@/gi;
  const QUERY_SECRET_RE = /([?&](?:access_token|refresh_token|token|api[_-]?key|apikey|key|secret|password|passwd|auth|sig|signature)=)[^&\s"'<>]+/gi;
  const AUTH_HEADER_RE = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi;
  const WEBHOOK_PATH_RE = /(\/api\/webhook\/)[^\s"'/?#]+/gi;
  const INLINE_KV_QUOTED_RE = /(["']?(?:password|passwd|passcode|token|access_token|refresh_token|api[_-]?key|secret|webhook[_-]?id|pin_code|alarm_code)["']?\s*[:=]\s*)(["'])([^"'\r\n]*)\2/gi;
  const INLINE_KV_UNQUOTED_RE = /\b(password|passwd|passcode|token|access_token|refresh_token|api[_-]?key|secret|webhook[_-]?id|pin_code|alarm_code)\s*([=:])\s*([^\s"',;}\]]+)/gi;

  let isExporting = false;

  // -------------------- UI Toast --------------------

  function showToast(message, isError = false, persistent = false) {
    const existing = document.getElementById('ha-ai-context-export-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'ha-ai-context-export-toast';
    toast.textContent = message;
    Object.assign(toast.style, {
      position: 'fixed',
      top: '16px',
      right: '16px',
      zIndex: '999999',
      maxWidth: '460px',
      padding: '12px 16px',
      borderRadius: '8px',
      background: isError ? '#b71c1c' : '#1b5e20',
      color: '#ffffff',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '14px',
      lineHeight: '1.4',
      boxShadow: '0 4px 14px rgba(0,0,0,0.35)',
    });
    document.body.appendChild(toast);
    if (!persistent) {
      setTimeout(() => {
        if (toast.isConnected) toast.remove();
      }, isError ? 9000 : 5000);
    }
  }

  // -------------------- Formatting & Redaction --------------------

  function naturalSort(a, b) {
    return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
  }

  function cleanStr(val) {
    if (val === null || val === undefined) return '';
    return String(val).replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function redactString(str) {
    return String(str)
      .replace(URL_CRED_RE, '$1[REDACTED]:[REDACTED]@')
      .replace(QUERY_SECRET_RE, '$1[REDACTED]')
      .replace(AUTH_HEADER_RE, '$1 [REDACTED]')
      .replace(WEBHOOK_PATH_RE, '$1[REDACTED]')
      .replace(INLINE_KV_QUOTED_RE, '$1$2[REDACTED]$2')
      .replace(INLINE_KV_UNQUOTED_RE, '$1$2[REDACTED]');
  }

  function formatHttpError(status, rawText) {
    const clean = redactString(String(rawText || ''))
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 220);
    return `HTTP ${status}${clean ? `: ${clean}` : ''}`;
  }

  function redactObject(value, keyHint = '', inPinAction = false) {
    if (SENSITIVE_KEY_RE.test(keyHint) || (inPinAction && /^code$/i.test(keyHint))) {
      return '[REDACTED]';
    }
    if (value === null || value === undefined) return value;
    if (typeof value === 'string') return redactString(value);
    if (Array.isArray(value)) return value.map((v) => redactObject(v, '', inPinAction));
    if (typeof value === 'object') {
      const actionName = typeof value.action === 'string'
        ? value.action
        : (typeof value.service === 'string' ? value.service : '');
      const nextPinContext = inPinAction || PIN_ACTION_RE.test(actionName);
      const out = {};
      for (const [k, v] of Object.entries(value)) {
        out[k] = redactObject(v, k, nextPinContext);
      }
      return out;
    }
    return value;
  }

  function formatYamlScalar(val, indent) {
    if (val === null || val === undefined) return 'null';
    if (typeof val === 'boolean' || typeof val === 'number') return String(val);
    const s = String(val);
    if (s === '') return '""';
    if (/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s)) {
      return JSON.stringify(s);
    }
    if (s.includes('\n')) {
      const normalized = s.replace(/\r\n/g, '\n');
      let chomp = '-';
      let body = normalized;
      if (normalized.endsWith('\n\n')) {
        chomp = '+';
        body = normalized.slice(0, -1);
      } else if (normalized.endsWith('\n')) {
        chomp = '';
        body = normalized.slice(0, -1);
      }
      const rawLines = body.split('\n');
      const firstNonEmpty = rawLines.find((l) => l.length > 0) || '';
      const indentHint = /^\s/.test(firstNonEmpty) ? '2' : '';
      const pad = ' '.repeat(indent + 2);
      return `|${indentHint}${chomp}\n${rawLines.map((l) => (l.length ? `${pad}${l}` : '')).join('\n')}`;
    }
    const needsQuote =
      /^[\s\-?:,\[\]{}#&*!|>'"%@`]/.test(s) ||
      /[:]\s|\s#|:$|\s$|\t/.test(s) ||
      /^(true|false|yes|no|y|n|on|off|null|~)$/i.test(s) ||
      /^[-+]?(?:0\d+|\d+(?:\.\d+)?|\d+:\d+(?::\d+)*)$/.test(s);
    return needsQuote ? JSON.stringify(s) : s;
  }

  function toYaml(value, indent = 0) {
    const pad = ' '.repeat(indent);
    if (value === null || value === undefined || typeof value !== 'object') {
      return formatYamlScalar(value, indent);
    }
    if (Array.isArray(value)) {
      if (value.length === 0) return '[]';
      return value
        .map((item) => {
          if (item !== null && typeof item === 'object' && !Array.isArray(item) && Object.keys(item).length > 0) {
            const entries = Object.entries(item);
            const [firstKey, firstVal] = entries[0];
            const firstRendered = renderYamlPair(firstKey, firstVal, indent + 2);
            const rest = entries.slice(1).map(([k, v]) => `${' '.repeat(indent + 2)}${renderYamlPair(k, v, indent + 2)}`);
            return [`${pad}- ${firstRendered}`, ...rest].join('\n');
          }
          if (Array.isArray(item) && item.length > 0) {
            return `${pad}-\n${toYaml(item, indent + 2)}`;
          }
          return `${pad}- ${formatYamlScalar(item, indent + 2)}`;
        })
        .join('\n');
    }
    const entries = Object.entries(value);
    if (entries.length === 0) return '{}';
    return entries.map(([k, v]) => `${pad}${renderYamlPair(k, v, indent)}`).join('\n');
  }

  function renderYamlPair(key, val, indent) {
    const safeKey = /^[A-Za-z0-9_.-]+$/.test(key) ? key : JSON.stringify(key);
    if (val !== null && typeof val === 'object') {
      if ((Array.isArray(val) && val.length === 0) || (!Array.isArray(val) && Object.keys(val).length === 0)) {
        return `${safeKey}: ${Array.isArray(val) ? '[]' : '{}'}`;
      }
      return `${safeKey}:\n${toYaml(val, indent + 2)}`;
    }
    return `${safeKey}: ${formatYamlScalar(val, indent)}`;
  }

  function formatLimitedList(label, items, max = CONFIG.maxListItems) {
    if (!Array.isArray(items) || items.length === 0) return null;
    const clean = items.map((x) => cleanStr(x)).filter(Boolean);
    if (clean.length === 0) return null;
    if (clean.length > max) {
      return `${label}: ${clean.slice(0, max).join(', ')} (+${clean.length - max} more)`;
    }
    return `${label}: ${clean.join(', ')}`;
  }

  function extractServiceFields(svcDef) {
    const fields = [];
    const collect = (obj) => {
      if (!obj || typeof obj !== 'object') return;
      for (const [k, v] of Object.entries(obj)) {
        if (v && typeof v === 'object' && v.fields && typeof v.fields === 'object') {
          collect(v.fields);
        } else {
          fields.push(v?.required ? `${k}*` : k);
        }
      }
    };
    collect(svcDef?.fields);
    return fields;
  }

  function formatServiceResponseTag(svcDef) {
    if (!svcDef || !svcDef.response) return '';
    return svcDef.response.optional ? ' [response:optional]' : ' [response:required]';
  }

  function timestampIsoLocal() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  // -------------------- Auth & API Clients --------------------

  function getHass() {
    const pageWin = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
    const haEl = pageWin.document.querySelector('home-assistant');
    return haEl ? (haEl.wrappedJSObject?.hass || haEl.hass) : null;
  }

  async function getAccessToken(forceRefresh = false) {
    const hass = getHass();
    const auth = hass?.auth;

    if (hass?.user && hass.user.is_admin === false) {
      throw new Error('Insufficient permissions: Please sign in with a Home Assistant Administrator account.');
    }

    if (auth) {
      if (forceRefresh || auth.expired) {
        await auth.refreshAccessToken();
      }
      if (auth.data?.access_token) {
        return auth.data.access_token;
      }
    }

    if (!forceRefresh) {
      try {
        const raw = localStorage.getItem('hassTokens');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.access_token && (!parsed.expires || parsed.expires > Date.now() + 5000)) {
            return parsed.access_token;
          }
        }
      } catch (_) {
        // Ignore storage errors
      }
    }

    throw new Error('No active Home Assistant session found. Please wait for the UI to finish loading and sign in if needed.');
  }

  async function refreshSessionToken(session) {
    if (!session.refreshPromise) {
      session.refreshPromise = getAccessToken(true)
        .then((newToken) => {
          session.token = newToken;
          return newToken;
        })
        .finally(() => {
          session.refreshPromise = null;
        });
    }
    return session.refreshPromise;
  }

  async function rawFetchApi(path, token, expectJson = true) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CONFIG.requestTimeoutMs);
    try {
      const res = await fetch(path, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      });
      const text = await res.text();
      if (!res.ok) {
        return { ok: false, status: res.status, text };
      }
      if (!expectJson) {
        return { ok: true, status: res.status, data: text };
      }
      try {
        return { ok: true, status: res.status, data: JSON.parse(text) };
      } catch {
        return { ok: false, status: res.status, text: 'Invalid JSON response' };
      }
    } catch (err) {
      const msg = err?.name === 'AbortError' ? 'Request timed out' : (err?.message || String(err));
      return { ok: false, status: 0, text: msg };
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchApiWithRetry(path, session, expectJson = true) {
    let res = await rawFetchApi(path, session.token, expectJson);
    if (res.status === 401) {
      await refreshSessionToken(session);
      res = await rawFetchApi(path, session.token, expectJson);
    }
    return res;
  }

  function createWsClient(token) {
    return new Promise((resolve, reject) => {
      const wsProto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${wsProto}//${location.host}/api/websocket`;
      const ws = new WebSocket(wsUrl);
      let nextId = 1;
      let authenticated = false;
      const pending = new Map();

      const connectTimer = setTimeout(() => {
        ws.close();
        reject(new Error('Timed out while connecting to the Home Assistant WebSocket API.'));
      }, 15000);

      ws.onmessage = (event) => {
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }
        if (msg.type === 'auth_required') {
          ws.send(JSON.stringify({ type: 'auth', access_token: token }));
        } else if (msg.type === 'auth_ok') {
          authenticated = true;
          clearTimeout(connectTimer);
          resolve({
            call(payload, timeoutMs = 15000) {
              return new Promise((res, rej) => {
                if (ws.readyState !== WebSocket.OPEN) {
                  rej(new Error('WebSocket closed'));
                  return;
                }
                const id = nextId++;
                const t = setTimeout(() => {
                  pending.delete(id);
                  rej(new Error(`Timeout on WS command ${payload.type}`));
                }, timeoutMs);
                pending.set(id, { res, rej, t });
                ws.send(JSON.stringify({ id, ...payload }));
              });
            },
            async safeCall(payload, fallback = null, warnings = null, label = null) {
              try {
                return await this.call(payload);
              } catch (err) {
                if (warnings && label) {
                  warnings.push(`${label}: ${err?.message || 'unavailable'}`);
                }
                return fallback;
              }
            },
            close() {
              try { ws.close(); } catch { /* ignore */ }
            },
          });
        } else if (msg.type === 'auth_invalid') {
          clearTimeout(connectTimer);
          ws.close();
          const err = new Error(msg.message || 'WebSocket authentication failed');
          err.isAuthError = true;
          reject(err);
        } else if (msg.type === 'result' && pending.has(msg.id)) {
          const entry = pending.get(msg.id);
          pending.delete(msg.id);
          clearTimeout(entry.t);
          if (msg.success) {
            entry.res(msg.result);
          } else {
            entry.rej(new Error(msg.error?.message || msg.error?.code || 'WS error'));
          }
        }
      };

      ws.onerror = () => {
        if (!authenticated) {
          clearTimeout(connectTimer);
          reject(new Error('WebSocket connection error to Home Assistant.'));
        }
      };

      ws.onclose = () => {
        for (const [, entry] of pending) {
          clearTimeout(entry.t);
          entry.rej(new Error('WebSocket closed unexpectedly'));
        }
        pending.clear();
      };
    });
  }

  async function openAuthenticatedSession() {
    let token = await getAccessToken(false);
    try {
      const ws = await createWsClient(token);
      return { ws, token, refreshPromise: null };
    } catch (err) {
      if (err?.isAuthError) {
        token = await getAccessToken(true);
        const ws = await createWsClient(token);
        return { ws, token, refreshPromise: null };
      }
      throw err;
    }
  }

  async function mapWithConcurrency(items, limit, fn, onProgress = null) {
    const results = new Array(items.length);
    let idx = 0;
    let completed = 0;
    let fatalError = null;
    const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (idx < items.length && !fatalError) {
        const cur = idx++;
        try {
          results[cur] = await fn(items[cur], cur);
          completed++;
          if (onProgress) onProgress(completed, items.length);
        } catch (err) {
          fatalError = err;
          return;
        }
      }
    });
    await Promise.all(workers);
    if (fatalError) throw fatalError;
    return results;
  }

  // -------------------- Section Builders --------------------

  function buildSystemSection({ haConfig, supervisorInfo, hostInfo, addonsResp, configEntries, manifests, dashboards, resources }) {
    const lines = ['## 1. System, Integrations & Frontend Profile'];

    if (haConfig) {
      lines.push(`- **Home Assistant Version:** ${haConfig.version || 'unknown'}`);
      lines.push(`- **Time Zone / Country / Language:** ${haConfig.time_zone || '-'} / ${haConfig.country || '-'} / ${haConfig.language || '-'}`);
      if (haConfig.unit_system) {
        const u = haConfig.unit_system;
        lines.push(`- **Unit System:** Temp=${u.temperature || '-'}, Length=${u.length || '-'}, Mass=${u.mass || '-'}, Volume=${u.volume || '-'}`);
      }
      lines.push(`- **Config Source:** ${haConfig.config_source || '-'}${haConfig.safe_mode ? ' (SAFE MODE ACTIVE!)' : ''}`);
    }

    if (supervisorInfo || hostInfo) {
      const osText = hostInfo?.operating_system || (supervisorInfo?.hassos ? `HA OS ${supervisorInfo.hassos}` : 'Supervisor');
      const details = [
        osText,
        supervisorInfo?.arch ? `Arch: ${supervisorInfo.arch}` : null,
        supervisorInfo?.machine ? `Machine: ${supervisorInfo.machine}` : null,
        supervisorInfo?.supervisor ? `Supervisor: ${supervisorInfo.supervisor}` : null,
      ].filter(Boolean);
      lines.push(`- **Environment:** ${details.join(' | ')}`);
    } else {
      lines.push('- **Environment:** No Supervisor detected (Container/Core or Supervisor API unavailable)');
    }

    const addons = Array.isArray(addonsResp?.addons) ? addonsResp.addons : (Array.isArray(addonsResp) ? addonsResp : []);
    if (addons.length > 0) {
      lines.push('', '### Installed Add-ons (Apps)');
      addons
        .slice()
        .sort((a, b) => naturalSort(a.name || a.slug || '', b.name || b.slug || ''))
        .forEach((a) => {
          lines.push(`- **${cleanStr(a.name || a.slug)}** (\`${a.slug}\`) | State: ${a.state || '-'} | Version: ${a.version || '-'}`);
        });
    }

    const customDomains = new Set();
    const manifestByDomain = new Map();
    if (Array.isArray(manifests)) {
      manifests.forEach((m) => {
        manifestByDomain.set(m.domain, m);
        if (m.is_built_in === false) customDomains.add(m.domain);
      });
    }

    if (customDomains.size > 0) {
      lines.push('', '### Installed Custom Components (e.g. HACS)');
      Array.from(customDomains)
        .sort(naturalSort)
        .forEach((dom) => {
          const m = manifestByDomain.get(dom);
          lines.push(`- \`${dom}\`: ${cleanStr(m?.name || dom)}${m?.version ? ` (v${m.version})` : ''}`);
        });
    }

    const configEntryDomains = new Set();
    if (Array.isArray(configEntries) && configEntries.length > 0) {
      lines.push('', '### Configured Integrations (Config Entries)');
      const grouped = new Map();
      configEntries.forEach((ce) => {
        configEntryDomains.add(ce.domain);
        const list = grouped.get(ce.domain) || [];
        list.push(ce);
        grouped.set(ce.domain, list);
      });
      Array.from(grouped.keys())
        .sort(naturalSort)
        .forEach((dom) => {
          const entries = grouped.get(dom);
          const tag = customDomains.has(dom) ? ' [Custom]' : '';
          const summary = entries
            .map((e) => {
              const title = redactString(cleanStr(e.title || dom));
              const flags = [];
              if (e.disabled_by) flags.push(`disabled:${e.disabled_by}`);
              else if (e.state && e.state !== 'loaded') flags.push(`state:${e.state}`);
              return flags.length ? `${title} (${flags.join(', ')})` : title;
            })
            .join('; ');
          lines.push(`- \`${dom}\`${tag}: ${summary}`);
        });
    }

    if (Array.isArray(haConfig?.components)) {
      const yamlComponents = Array.from(
        new Set(
          haConfig.components
            .filter((c) => typeof c === 'string' && !c.includes('.'))
            .filter((c) => !configEntryDomains.has(c) && !CONFIG.corePlumbingComponents.has(c))
        )
      ).sort(naturalSort);

      if (yamlComponents.length > 0) {
        lines.push('', '### Additional Loaded Integrations (YAML / Built-in)');
        lines.push(`- ${yamlComponents.map((c) => `\`${c}\``).join(', ')}`);
      }
    }

    lines.push('', '### Dashboards');
    lines.push('- **Default Dashboard** (`/lovelace`)');
    if (Array.isArray(dashboards) && dashboards.length > 0) {
      dashboards.forEach((d) => {
        lines.push(`- **${cleanStr(d.title || d.url_path)}** (\`/${d.url_path}\`) | Mode: ${d.mode || 'storage'}`);
      });
    }

    if (Array.isArray(resources) && resources.length > 0) {
      lines.push('', '### Installed Custom Dashboard Cards / Frontend Resources');
      resources
        .slice()
        .sort((a, b) => naturalSort(a.url || '', b.url || ''))
        .forEach((r) => {
          lines.push(`- \`${redactString(cleanStr(r.url))}\` (${r.type || 'module'})`);
        });
    }

    return lines.join('\n');
  }

  function buildEnergySection(energyPrefs) {
    if (!energyPrefs || (!Array.isArray(energyPrefs.energy_sources) && !Array.isArray(energyPrefs.device_consumption))) {
      return '';
    }
    const lines = ['## 2. Energy Dashboard Configuration'];
    const sources = energyPrefs.energy_sources || [];
    sources.forEach((src) => {
      if (src.type === 'grid') {
        const from = (src.flow_from || []).map((f) => f.stat_energy_from).filter(Boolean).map((id) => `\`${id}\``).join(', ');
        const to = (src.flow_to || []).map((f) => f.stat_energy_to).filter(Boolean).map((id) => `\`${id}\``).join(', ');
        if (from) lines.push(`- **Grid consumption:** ${from}`);
        if (to) lines.push(`- **Grid return:** ${to}`);
      } else if (src.type === 'solar' && src.stat_energy_from) {
        lines.push(`- **Solar production:** \`${src.stat_energy_from}\``);
      } else if (src.type === 'battery' && (src.stat_energy_to || src.stat_energy_from)) {
        lines.push(`- **Battery:** charge=\`${src.stat_energy_to || '-'}\`, discharge=\`${src.stat_energy_from || '-'}\``);
      } else if (src.type === 'gas' && src.stat_energy_from) {
        lines.push(`- **Gas:** \`${src.stat_energy_from}\``);
      } else if (src.type === 'water' && src.stat_energy_from) {
        lines.push(`- **Water:** \`${src.stat_energy_from}\``);
      }
    });
    const devs = (energyPrefs.device_consumption || [])
      .map((d) => d.stat_consumption)
      .filter(Boolean)
      .map((id) => `\`${id}\``);
    if (devs.length > 0) {
      lines.push(`- **Individual devices (${devs.length}):** ${devs.join(', ')}`);
    }
    return lines.length > 1 ? lines.join('\n') : '';
  }

  function buildEntitiesSection({ states, entityRegistry, deviceRegistry, areaRegistry, floorRegistry, labelRegistry, categoryMaps }) {
    const entRegMap = new Map((entityRegistry || []).map((e) => [e.entity_id, e]));
    const devRegMap = new Map((deviceRegistry || []).map((d) => [d.id, d]));
    const areaRegMap = new Map((areaRegistry || []).map((a) => [a.area_id, a]));
    const labelMap = new Map((labelRegistry || []).map((l) => [l.label_id, l.name || l.label_id]));

    const resolveLabels = (ids) => {
      if (!Array.isArray(ids) || ids.length === 0) return [];
      return Array.from(new Set(ids.map((id) => labelMap.get(id) || id))).sort(naturalSort);
    };

    const activeStates = (states || []).filter((st) => {
      const dom = st.entity_id.split('.')[0];
      if (CONFIG.excludeDomains.has(dom)) return false;
      if (CONFIG.excludeHidden) {
        const reg = entRegMap.get(st.entity_id);
        if (reg?.hidden_by) return false;
      }
      return true;
    });

    function formatEntityLine(st) {
      const eid = st.entity_id;
      const dom = eid.split('.')[0];
      const attr = st.attributes || {};
      const reg = entRegMap.get(eid);
      const dev = reg?.device_id ? devRegMap.get(reg.device_id) : null;

      const dname = cleanStr(dev?.name_by_user || dev?.name || '');
      const ename = cleanStr(reg?.name || reg?.original_name || '');
      const fname = cleanStr(attr.friendly_name || '');

      let display = '';
      if (dname && ename) {
        if (ename.toLowerCase() === dname.toLowerCase() || ename.toLowerCase().startsWith(`${dname.toLowerCase()} `)) {
          display = ename;
        } else {
          display = `${dname} – ${ename}`;
        }
      } else if (dname && fname) {
        if (fname.toLowerCase() === dname.toLowerCase() || fname.toLowerCase().startsWith(`${dname.toLowerCase()} `)) {
          display = fname;
        } else {
          display = `${dname} – ${fname}`;
        }
      } else {
        display = fname || ename || dname || eid;
      }

      const meta = [];
      if (reg?.platform) meta.push(`Int: ${reg.platform}`);
      if (dev?.manufacturer || dev?.model) {
        meta.push(`Device: ${cleanStr([dev.manufacturer, dev.model].filter(Boolean).join(' '))}`);
      }
      if (reg?.categories && typeof reg.categories === 'object') {
        const catNames = Object.entries(reg.categories)
          .map(([scope, catId]) => categoryMaps?.[scope]?.get(catId) || null)
          .filter(Boolean);
        if (catNames.length > 0) meta.push(`Cat: ${catNames.join(', ')}`);
      }
      if (reg?.hidden_by) meta.push('hidden');
      if (reg?.entity_category) meta.push(reg.entity_category);
      if (attr.device_class) meta.push(attr.device_class);
      if (attr.unit_of_measurement) meta.push(attr.unit_of_measurement);

      if (dom === 'number' || dom === 'input_number') {
        if (attr.min !== undefined && attr.max !== undefined) {
          meta.push(`Range: ${attr.min}..${attr.max}${attr.step !== undefined ? ` (step ${attr.step})` : ''}`);
        }
      }
      if (dom === 'input_datetime') {
        meta.push(`Date:${attr.has_date ? 'yes' : 'no'}/Time:${attr.has_time ? 'yes' : 'no'}`);
      }
      if (dom === 'timer' && attr.duration) {
        meta.push(`Duration: ${attr.duration}`);
      }
      if (dom === 'person' && Array.isArray(attr.device_trackers) && attr.device_trackers.length > 0) {
        meta.push(`Trackers: ${attr.device_trackers.join(', ')}`);
      }
      if (Array.isArray(attr.entity_id) && attr.entity_id.length > 0) {
        const grp = formatLimitedList('Members', attr.entity_id, 20);
        if (grp) meta.push(grp);
      }

      const mergedLabels = resolveLabels([...(reg?.labels || []), ...(dev?.labels || [])]);
      if (mergedLabels.length > 0) meta.push(`Labels: ${mergedLabels.join(', ')}`);

      const listAttrs = [
        ['Options', attr.options],
        ['Events', attr.event_types],
        ['HVAC', attr.hvac_modes],
        ['Presets', attr.preset_modes],
        ['Light', attr.supported_color_modes],
        ['Sources', attr.source_list],
      ];
      listAttrs.forEach(([lbl, val]) => {
        const formatted = formatLimitedList(lbl, val);
        if (formatted) meta.push(formatted);
      });

      return `- \`${eid}\`: ${display}${meta.length ? ` [${meta.join(' | ')}]` : ''}`;
    }

    const byArea = new Map();
    const unassigned = [];
    activeStates.forEach((st) => {
      const reg = entRegMap.get(st.entity_id);
      const dev = reg?.device_id ? devRegMap.get(reg.device_id) : null;
      const areaId = reg?.area_id || dev?.area_id || null;
      if (areaId && areaRegMap.has(areaId)) {
        const list = byArea.get(areaId) || [];
        list.push(st);
        byArea.set(areaId, list);
      } else {
        unassigned.push(st);
      }
    });

    const lines = [`## 3. Entities & Devices (active: ${activeStates.length})`];

    const sortedFloors = (floorRegistry || []).slice().sort((a, b) => {
      const la = a.level ?? 9999;
      const lb = b.level ?? 9999;
      if (la !== lb) return la - lb;
      return naturalSort(a.name || a.floor_id, b.name || b.floor_id);
    });

    const assignedAreaIds = new Set();

    sortedFloors.forEach((fl) => {
      const floorAreas = (areaRegistry || [])
        .filter((a) => a.floor_id === fl.floor_id)
        .sort((a, b) => naturalSort(a.name || a.area_id, b.name || b.area_id));

      let floorPrinted = false;
      floorAreas.forEach((area) => {
        assignedAreaIds.add(area.area_id);
        const ents = (byArea.get(area.area_id) || []).sort((a, b) => a.entity_id.localeCompare(b.entity_id));
        if (ents.length === 0) return;
        if (!floorPrinted) {
          floorPrinted = true;
          lines.push('', `### Floor: ${cleanStr(fl.name || fl.floor_id)}`);
        }
        const aLabels = resolveLabels(area.labels);
        lines.push('', `#### ${cleanStr(area.name || area.area_id)}${aLabels.length ? ` [Labels: ${aLabels.join(', ')}]` : ''}`);
        ents.forEach((st) => lines.push(formatEntityLine(st)));
      });
    });

    const otherAreas = (areaRegistry || [])
      .filter((a) => !assignedAreaIds.has(a.area_id))
      .sort((a, b) => naturalSort(a.name || a.area_id, b.name || b.area_id));

    let otherHeaderPrinted = false;
    otherAreas.forEach((area) => {
      const ents = (byArea.get(area.area_id) || []).sort((a, b) => a.entity_id.localeCompare(b.entity_id));
      if (ents.length === 0) return;
      if (sortedFloors.length > 0 && !otherHeaderPrinted) {
        otherHeaderPrinted = true;
        lines.push('', '### Areas Without Floor');
      }
      const heading = sortedFloors.length > 0 ? '####' : '###';
      const aLabels = resolveLabels(area.labels);
      lines.push('', `${heading} ${cleanStr(area.name || area.area_id)}${aLabels.length ? ` [Labels: ${aLabels.join(', ')}]` : ''}`);
      ents.forEach((st) => lines.push(formatEntityLine(st)));
    });

    if (unassigned.length > 0) {
      lines.push('', '### Unassigned (Helpers, Automations, Scripts, Other)');
      unassigned.sort((a, b) => a.entity_id.localeCompare(b.entity_id));
      let curDom = '';
      unassigned.forEach((st) => {
        const d = st.entity_id.split('.')[0];
        if (d !== curDom) {
          curDom = d;
          lines.push('', `#### Domain: ${d}`);
        }
        lines.push(formatEntityLine(st));
      });
    }

    const disabled = (entityRegistry || [])
      .filter((e) => e.disabled_by && !CONFIG.excludeDomains.has(e.entity_id.split('.')[0]))
      .sort((a, b) => a.entity_id.localeCompare(b.entity_id));

    if (disabled.length > 0) {
      lines.push('', `### Disabled Entities (total: ${disabled.length}, shown: ${Math.min(disabled.length, CONFIG.maxDisabledEntities)})`);
      disabled.slice(0, CONFIG.maxDisabledEntities).forEach((e) => {
        const dev = e.device_id ? devRegMap.get(e.device_id) : null;
        const label = cleanStr(e.name || e.original_name || dev?.name_by_user || dev?.name || '');
        lines.push(`- \`${e.entity_id}\`${label ? `: ${label}` : ''} [Int: ${e.platform || '-'} | disabled by: ${e.disabled_by}]`);
      });
      if (disabled.length > CONFIG.maxDisabledEntities) {
        lines.push(`- ... (+${disabled.length - CONFIG.maxDisabledEntities} more disabled entities)`);
      }
    }

    return { text: lines.join('\n'), count: activeStates.length };
  }

  function buildServicesSection(servicesData) {
    if (!Array.isArray(servicesData) || servicesData.length === 0) return '';

    const lines = ['## 4. Available Actions (Services), Notify Targets & Script Parameters'];
    const byDomain = new Map(servicesData.map((d) => [d.domain, d.services || {}]));

    const notifySvcs = byDomain.get('notify');
    if (notifySvcs && Object.keys(notifySvcs).length > 0) {
      lines.push('', '### Notification Services (`notify.*`)');
      Object.keys(notifySvcs)
        .sort()
        .forEach((s) => {
          const fields = extractServiceFields(notifySvcs[s]);
          lines.push(`- \`notify.${s}\`${fields.length ? ` (${fields.join(', ')})` : ''}`);
        });
    }

    const scriptSvcs = byDomain.get('script');
    const customScripts = Object.entries(scriptSvcs || {}).filter(
      ([k]) => !['turn_on', 'turn_off', 'toggle', 'reload'].includes(k)
    );
    if (customScripts.length > 0) {
      lines.push('', '### Custom Script Calls & Parameters (`script.*`)');
      customScripts
        .sort(([a], [b]) => a.localeCompare(b))
        .forEach(([s, def]) => {
          const fields = extractServiceFields(def);
          const respTag = formatServiceResponseTag(def);
          lines.push(`- \`script.${s}\`${def?.name ? ` (${cleanStr(def.name)})` : ''}${fields.length ? ` -> fields: ${fields.join(', ')}` : ' (no parameters)'}${respTag}`);
        });
    }

    lines.push('', '### Other Available Services (compact)');
    Array.from(byDomain.keys())
      .filter((d) => !CONFIG.skipServiceDomains.has(d))
      .sort()
      .forEach((dom) => {
        const svcs = byDomain.get(dom);
        const list = Object.keys(svcs)
          .sort()
          .map((s) => {
            const fields = extractServiceFields(svcs[s]);
            const respTag = formatServiceResponseTag(svcs[s]);
            const fieldPart = fields.length ? `(${fields.slice(0, 6).join(',')}${fields.length > 6 ? ',...' : ''})` : '';
            return `\`${s}\`${fieldPart}${respTag}`;
          });
        if (list.length > 0) {
          lines.push(`- **${dom}:** ${list.join(', ')}`);
        }
      });

    return lines.join('\n');
  }

  function buildBlueprintsSection(autoBlueprints, scriptBlueprints) {
    const lines = ['## 5. Installed Blueprints'];
    const addGroup = (title, data) => {
      if (!data || typeof data !== 'object') return;
      const entries = Object.entries(data);
      if (entries.length === 0) return;
      lines.push('', `### ${title}`);
      entries
        .sort(([a], [b]) => a.localeCompare(b))
        .forEach(([path, info]) => {
          if (info?.error) {
            lines.push(`- \`${path}\` [ERROR: ${cleanStr(info.error)}]`);
          } else {
            const name = cleanStr(info?.metadata?.name || path);
            lines.push(`- \`${path}\`: ${name}`);
          }
        });
    };
    addGroup('Automation Blueprints', autoBlueprints);
    addGroup('Script Blueprints', scriptBlueprints);
    return lines.length > 1 ? lines.join('\n') : '';
  }

  async function buildLogicSection({ states, session, entityRegistry, categoryMaps }) {
    const entRegMap = new Map((entityRegistry || []).map((e) => [e.entity_id, e]));

    const automations = (states || [])
      .filter((s) => s.entity_id.startsWith('automation.'))
      .sort((a, b) => a.entity_id.localeCompare(b.entity_id));

    const scripts = (states || [])
      .filter((s) => s.entity_id.startsWith('script.'))
      .sort((a, b) => a.entity_id.localeCompare(b.entity_id));

    const scenes = (states || [])
      .filter((s) => s.entity_id.startsWith('scene.'))
      .sort((a, b) => a.entity_id.localeCompare(b.entity_id));

    // Fetch script unique_id values (omitted from config/entity_registry/list)
    let scriptRegDetails = {};
    if (scripts.length > 0) {
      const resp = await session.ws.safeCall(
        { type: 'config/entity_registry/get_entries', entity_ids: scripts.map((s) => s.entity_id) },
        {}
      );
      if (resp && typeof resp === 'object') scriptRegDetails = resp;
    }

    const catTag = (eid, scope) => {
      const cid = entRegMap.get(eid)?.categories?.[scope];
      const cname = cid ? categoryMaps?.[scope]?.get(cid) : null;
      return cname ? ` [Cat: ${cname}]` : '';
    };

    const lines = ['## 6. Existing Automations, Scripts & Scenes'];
    let autoYamlCount = 0;
    let scriptYamlCount = 0;

    if (automations.length > 0) {
      lines.push('', `### Automations (${automations.length})`);
      const fetched = await mapWithConcurrency(
        automations,
        CONFIG.fetchConcurrency,
        async (st) => {
          const cfgId = st.attributes?.id;
          if (!cfgId) return { st, cfg: null };
          const res = await fetchApiWithRetry(`/api/config/automation/config/${encodeURIComponent(cfgId)}`, session, true);
          if (res.status === 401 || res.status === 403) {
            throw new Error(`${formatHttpError(res.status, res.text)} while reading automations – please sign in again as Administrator.`);
          }
          return { st, cfg: res.ok ? res.data : null };
        },
        (done, total) => {
          if (total > 20 && (done % 15 === 0 || done === total)) {
            showToast(`Reading automations (${done}/${total})...`, false, true);
          }
        }
      );
      fetched.forEach(({ st, cfg }) => {
        const status = st.state === 'off' ? ' [DISABLED]' : '';
        const alias = cleanStr(st.attributes?.friendly_name || st.entity_id);
        const cat = catTag(st.entity_id, 'automation');
        if (cfg) {
          autoYamlCount++;
          lines.push('', `#### \`${st.entity_id}\` – ${alias}${cat}${status}`);
          lines.push('```yaml');
          lines.push(toYaml(redactObject(cfg)));
          lines.push('```');
        } else {
          lines.push(`- \`${st.entity_id}\`: ${alias}${cat}${status} *(defined in YAML/packages – source not readable via browser API)*`);
        }
      });
    }

    if (scripts.length > 0) {
      lines.push('', `### Scripts (${scripts.length})`);
      const fetched = await mapWithConcurrency(
        scripts,
        CONFIG.fetchConcurrency,
        async (st) => {
          const objId = st.entity_id.split('.')[1];
          const uniqueId = scriptRegDetails?.[st.entity_id]?.unique_id || objId;
          let res = await fetchApiWithRetry(`/api/config/script/config/${encodeURIComponent(uniqueId)}`, session, true);
          if (!res.ok && res.status === 404 && uniqueId !== objId) {
            res = await fetchApiWithRetry(`/api/config/script/config/${encodeURIComponent(objId)}`, session, true);
          }
          if (res.status === 401 || res.status === 403) {
            throw new Error(`${formatHttpError(res.status, res.text)} while reading scripts – please sign in again as Administrator.`);
          }
          return { st, cfg: res.ok ? res.data : null };
        },
        (done, total) => {
          if (total > 20 && (done % 15 === 0 || done === total)) {
            showToast(`Reading scripts (${done}/${total})...`, false, true);
          }
        }
      );
      fetched.forEach(({ st, cfg }) => {
        const alias = cleanStr(st.attributes?.friendly_name || st.entity_id);
        const cat = catTag(st.entity_id, 'script');
        if (cfg) {
          scriptYamlCount++;
          lines.push('', `#### \`${st.entity_id}\` – ${alias}${cat}`);
          lines.push('```yaml');
          lines.push(toYaml(redactObject(cfg)));
          lines.push('```');
        } else {
          lines.push(`- \`${st.entity_id}\`: ${alias}${cat} *(defined in YAML/packages – source not readable via browser API)*`);
        }
      });
    }

    if (scenes.length > 0) {
      lines.push('', `### Scenes (${scenes.length})`);
      const fetched = await mapWithConcurrency(scenes, CONFIG.fetchConcurrency, async (st) => {
        const cfgId = st.attributes?.id;
        if (!cfgId) return { st, cfg: null };
        const res = await fetchApiWithRetry(`/api/config/scene/config/${encodeURIComponent(cfgId)}`, session, true);
        if (res.status === 401 || res.status === 403) {
          throw new Error(`${formatHttpError(res.status, res.text)} while reading scenes – please sign in again as Administrator.`);
        }
        return { st, cfg: res.ok ? res.data : null };
      });
      fetched.forEach(({ st, cfg }) => {
        const alias = cleanStr(st.attributes?.friendly_name || st.entity_id);
        const cat = catTag(st.entity_id, 'scene');
        if (cfg && cfg.entities) {
          const entIds = Object.keys(cfg.entities).sort();
          lines.push(`- \`${st.entity_id}\` (${alias})${cat}: controls ${entIds.map((id) => `\`${id}\``).join(', ')}`);
        } else {
          lines.push(`- \`${st.entity_id}\`: ${alias}${cat} *(YAML scene)*`);
        }
      });
    }

    return {
      text: lines.length > 1 ? lines.join('\n') : '',
      autoCount: automations.length,
      autoYamlCount,
      scriptCount: scripts.length,
      scriptYamlCount,
    };
  }

  function buildDiagnosticsSection({ states, configEntries, repairsResp, errorLogText }) {
    const lines = [];

    const issues = Array.isArray(repairsResp?.issues) ? repairsResp.issues : [];
    const activeIssues = issues.filter((i) => !i.ignored);
    lines.push('### Open Repairs');
    if (activeIssues.length > 0) {
      activeIssues.forEach((i) => {
        lines.push(`- [${i.severity || 'warning'}] \`${i.domain}\` / \`${i.issue_id}\`${i.translation_key ? ` (${i.translation_key})` : ''}`);
      });
    } else {
      lines.push('- No open repairs.');
    }

    const brokenEntries = (configEntries || []).filter(
      (e) => !e.disabled_by && e.state && e.state !== 'loaded'
    );
    if (brokenEntries.length > 0) {
      lines.push('', '### Failed / Unloaded Integrations');
      brokenEntries.forEach((e) => {
        lines.push(`- \`${e.domain}\` (${redactString(cleanStr(e.title))}): state \`${e.state}\`${e.reason ? ` – ${redactString(cleanStr(e.reason))}` : ''}`);
      });
    }

    const problemStates = (states || [])
      .filter((s) => (s.state === 'unavailable' || s.state === 'unknown') && !CONFIG.excludeDomains.has(s.entity_id.split('.')[0]))
      .sort((a, b) => a.entity_id.localeCompare(b.entity_id));

    lines.push('', `### Problem Entities (unavailable / unknown: ${problemStates.length})`);
    if (problemStates.length === 0) {
      lines.push('- None.');
    } else {
      problemStates.forEach((s) => {
        lines.push(`- \`${s.entity_id}\` (${cleanStr(s.attributes?.friendly_name || '')}): \`${s.state}\``);
      });
    }

    if (typeof errorLogText === 'string' && errorLogText.trim()) {
      const logLines = errorLogText.replace(/\r\n/g, '\n').split('\n');
      const filtered = [];
      let keepContinuation = false;
      for (const l of logLines) {
        if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}/.test(l)) {
          keepContinuation = /\b(ERROR|CRITICAL|WARNING)\b/.test(l);
        }
        if (keepContinuation) {
          filtered.push(redactString(l));
        }
      }
      const tail = filtered.slice(-CONFIG.maxErrorLogLines);
      lines.push('', `### Recent Error & Warning Logs (last ${tail.length} lines)`);
      if (tail.length === 0) {
        lines.push('- No ERROR/WARNING entries found in the current log.');
      } else {
        lines.push('```text', ...tail, '```');
      }
    }

    return lines.join('\n');
  }

  // -------------------- Orchestration --------------------

  async function loadCategories(ws) {
    const scopes = ['automation', 'script', 'scene'];
    const results = await Promise.all(
      scopes.map((scope) => ws.safeCall({ type: 'config/category_registry/list', scope }, []))
    );
    const maps = {};
    scopes.forEach((scope, idx) => {
      maps[scope] = new Map((results[idx] || []).map((c) => [c.category_id, c.name || c.category_id]));
    });
    return maps;
  }

  async function collectAndBuild(mode) {
    const session = await openAuthenticatedSession();
    const warnings = [];
    try {
      if (mode === 'diagnostics') {
        showToast('Collecting acute diagnostics & error logs...', false, true);
        const [statesRes, configEntries, repairsResp, errorLogRes] = await Promise.all([
          fetchApiWithRetry('/api/states', session, true),
          session.ws.safeCall({ type: 'config_entries/get' }, [], warnings, 'config_entries'),
          session.ws.safeCall({ type: 'repairs/list_issues' }, { issues: [] }, warnings, 'repairs'),
          fetchApiWithRetry('/api/error_log', session, false),
        ]);
        if (!statesRes.ok) {
          throw new Error(`Failed to fetch /api/states (${formatHttpError(statesRes.status, statesRes.text)}).`);
        }
        if (!errorLogRes.ok) {
          warnings.push(`error_log: ${formatHttpError(errorLogRes.status, errorLogRes.text)}`);
        }
        const content = [
          '# Home Assistant Acute Diagnostics',
          `Exported: ${timestampIsoLocal()} (for acute troubleshooting only – do not add permanently to an AI notebook)`,
          warnings.length ? `Warnings: ${warnings.join(' | ')}` : '',
          '',
          buildDiagnosticsSection({
            states: statesRes.data,
            configEntries,
            repairsResp,
            errorLogText: errorLogRes.ok ? errorLogRes.data : '',
          }),
        ].filter((x) => x !== '').join('\n') + '\n';

        return { content, summary: 'Acute diagnostics generated', warnings };
      }

      if (mode === 'logic') {
        showToast('Reading automations, scripts & scenes...', false, true);
        const [statesRes, entityRegistry, categoryMaps] = await Promise.all([
          fetchApiWithRetry('/api/states', session, true),
          session.ws.safeCall({ type: 'config/entity_registry/list' }, [], warnings, 'entity_registry'),
          loadCategories(session.ws),
        ]);
        if (!statesRes.ok) {
          throw new Error(`Failed to fetch /api/states (${formatHttpError(statesRes.status, statesRes.text)}).`);
        }
        const logic = await buildLogicSection({ states: statesRes.data, session, entityRegistry, categoryMaps });
        const content = [
          '# Home Assistant Automations, Scripts & Scenes',
          `Exported: ${timestampIsoLocal()}`,
          '',
          logic.text || '_No automations, scripts, or scenes found._',
        ].join('\n') + '\n';

        return {
          content,
          summary: `${logic.autoCount} automations (${logic.autoYamlCount} with YAML), ${logic.scriptCount} scripts (${logic.scriptYamlCount} with YAML)`,
          warnings,
        };
      }

      showToast('Reading Home Assistant data (system, entities, services...)', false, true);

      const [
        haConfigRes,
        statesRes,
        servicesRes,
        entityRegistry,
        deviceRegistry,
        areaRegistry,
        floorRegistry,
        labelRegistry,
        categoryMaps,
        configEntries,
        manifests,
        dashboards,
        resources,
        energyPrefs,
        autoBlueprints,
        scriptBlueprints,
        supervisorInfo,
        hostInfo,
        addonsResp,
      ] = await Promise.all([
        fetchApiWithRetry('/api/config', session, true),
        fetchApiWithRetry('/api/states', session, true),
        fetchApiWithRetry('/api/services', session, true),
        session.ws.safeCall({ type: 'config/entity_registry/list' }, [], warnings, 'entity_registry'),
        session.ws.safeCall({ type: 'config/device_registry/list' }, [], warnings, 'device_registry'),
        session.ws.safeCall({ type: 'config/area_registry/list' }, [], warnings, 'area_registry'),
        session.ws.safeCall({ type: 'config/floor_registry/list' }, [], null),
        session.ws.safeCall({ type: 'config/label_registry/list' }, [], null),
        loadCategories(session.ws),
        session.ws.safeCall({ type: 'config_entries/get' }, [], warnings, 'config_entries'),
        session.ws.safeCall({ type: 'manifest/list' }, [], null),
        session.ws.safeCall({ type: 'lovelace/dashboards/list' }, [], null),
        session.ws.safeCall({ type: 'lovelace/resources' }, [], null),
        session.ws.safeCall({ type: 'energy/get_prefs' }, null),
        session.ws.safeCall({ type: 'blueprint/list', domain: 'automation' }, null),
        session.ws.safeCall({ type: 'blueprint/list', domain: 'script' }, null),
        session.ws.safeCall({ type: 'supervisor/api', endpoint: '/info', method: 'get' }, null),
        session.ws.safeCall({ type: 'supervisor/api', endpoint: '/host/info', method: 'get' }, null),
        session.ws.safeCall({ type: 'supervisor/api', endpoint: '/addons', method: 'get' }, null),
      ]);

      if (!statesRes.ok) {
        throw new Error(`Failed to fetch /api/states (${formatHttpError(statesRes.status, statesRes.text)}).`);
      }

      const haConfig = haConfigRes.ok ? haConfigRes.data : null;
      const states = statesRes.data;
      const services = servicesRes.ok ? servicesRes.data : [];
      if (!servicesRes.ok) warnings.push(`services: ${formatHttpError(servicesRes.status, servicesRes.text)}`);

      const entitiesRes = buildEntitiesSection({
        states, entityRegistry, deviceRegistry, areaRegistry, floorRegistry, labelRegistry, categoryMaps,
      });

      const sections = [
        [
          '# Home Assistant AI Context Export',
          `Exported: ${timestampIsoLocal()} | Mode: ${mode === 'basic' ? 'Base (without automation/script code)' : 'Full'}`,
          warnings.length ? `Export warnings: ${warnings.join(' | ')}` : '',
        ].filter(Boolean).join('\n'),
        buildSystemSection({ haConfig, supervisorInfo, hostInfo, addonsResp, configEntries, manifests, dashboards, resources }),
        buildEnergySection(energyPrefs),
        entitiesRes.text,
        buildServicesSection(services),
        buildBlueprintsSection(autoBlueprints, scriptBlueprints),
      ];

      let summary = `${entitiesRes.count} entities`;

      if (mode === 'full' || mode === 'clipboard') {
        showToast('Reading existing automations, scripts & scenes...', false, true);
        const logic = await buildLogicSection({ states, session, entityRegistry, categoryMaps });
        if (logic.text) sections.push(logic.text);
        summary += `, ${logic.autoCount} automations, ${logic.scriptCount} scripts`;
      }

      return {
        content: sections.filter(Boolean).join('\n\n---\n\n') + '\n',
        summary,
        warnings,
      };
    } finally {
      session.ws.close();
    }
  }

  function downloadTextFile(filename, content) {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  async function copyToClipboard(content) {
    if (typeof GM_setClipboard === 'function') {
      GM_setClipboard(content, 'text/plain');
      return;
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(content);
      return;
    }
    throw new Error('Clipboard unavailable (GM_setClipboard missing and browser Clipboard API requires HTTPS). Please use the .txt download instead.');
  }

  async function runExport(mode) {
    if (isExporting) return;
    isExporting = true;
    try {
      const { content, summary, warnings } = await collectAndBuild(mode);
      const kb = Math.round(new Blob([content]).size / 1024);
      const warnSuffix = warnings.length ? ` (${warnings.length} partial warning(s) noted at top of file)` : '';

      if (mode === 'clipboard') {
        await copyToClipboard(content);
        showToast(`Done: ${summary} (${kb} KB) copied to clipboard.${warnSuffix}`);
      } else {
        const filenameMap = {
          full: 'ha_context_full.txt',
          basic: 'ha_context_base.txt',
          logic: 'ha_context_logic.txt',
          diagnostics: 'ha_diagnostics.txt',
        };
        const filename = filenameMap[mode] || 'ha_context_full.txt';
        downloadTextFile(filename, content);
        showToast(`Done: ${filename} – ${summary} (${kb} KB).${warnSuffix}`);
      }
    } catch (err) {
      console.error('[HA AI Context Exporter]', err);
      showToast(`Export failed: ${err.message}`, true);
    } finally {
      isExporting = false;
    }
  }

  GM_registerMenuCommand('📦 Full Export (.txt for AI Notebook)', () => runExport('full'));
  GM_registerMenuCommand('🧩 System, Entities & Services Only (.txt)', () => runExport('basic'));
  GM_registerMenuCommand('⚙️ Automations, Scripts & Scenes Only (.txt)', () => runExport('logic'));
  GM_registerMenuCommand('🩺 Acute Diagnostics (.txt with Logs)', () => runExport('diagnostics'));
  GM_registerMenuCommand('📋 Copy Full Export to Clipboard', () => runExport('clipboard'));
})();