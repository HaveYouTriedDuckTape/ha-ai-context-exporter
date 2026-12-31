<div align="center">

# Home Assistant AI Context Exporter

**Export your Home Assistant setup—entities, devices, services, and UI automations—into structured text files for AI notebooks and chats.**

[![License](https://img.shields.io/github/license/HaveYouTriedDuckTape/ha-ai-context-exporter?style=flat-square&labelColor=27272a&color=334155)](./LICENSE.txt)
[![Last Commit](https://img.shields.io/github/last-commit/HaveYouTriedDuckTape/ha-ai-context-exporter?style=flat-square&labelColor=27272a&color=2563eb)](https://github.com/HaveYouTriedDuckTape/ha-ai-context-exporter/commits/main)
[![Issues](https://img.shields.io/github/issues/HaveYouTriedDuckTape/ha-ai-context-exporter?style=flat-square&labelColor=27272a&color=334155)](https://github.com/HaveYouTriedDuckTape/ha-ai-context-exporter/issues)

[Features](#features) · [Quick Start](#quick-start) · [Usage](#usage) · [Configuration](#configuration) · [Support](#support)

</div>

<br />

```mermaid
flowchart LR
    A[Home Assistant Tab] --> B[REST & WebSocket APIs]
    B --> C[Local Redaction & Formatter]
    C --> D[Permanent AI Context .txt]
    C --> E[Acute Diagnostics .txt]
```

<div align="center">
  <sub>Runs locally inside your active Home Assistant session with zero external requests or stored Long-Lived Access Tokens.</sub>
</div>

<br />

## Features

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Browser-Session Auth</strong><br />
      Reuses your active Home Assistant login locally without storing Long-Lived Access Tokens.
    </td>
    <td width="50%" valign="top">
      <strong>Hierarchy-First Context</strong><br />
      Groups entities by Floor and Area with device models, labels, categories, and valid options.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Services &amp; UI Logic</strong><br />
      Exports <code>notify.*</code> targets, script fields, blueprints, and YAML for UI automations and scripts.
    </td>
    <td width="50%" valign="top">
      <strong>Privacy-Aware Redaction</strong><br />
      Omits GPS coordinates and live states and redacts tokens, passwords, webhooks, and PIN codes.
    </td>
  </tr>
</table>

---

## Quick Start

> [!NOTE]
> Requires [Tampermonkey](https://www.tampermonkey.net/) (enable **Allow User Scripts** in Chrome/Edge extension settings), an active Home Assistant **Administrator** session, and Home Assistant hosted at the domain root (`/`).

1. Open the raw userscript to trigger Tampermonkey's install prompt: [Install `ha-ai-context-exporter.user.js` →](https://raw.githubusercontent.com/HaveYouTriedDuckTape/ha-ai-context-exporter/main/ha-ai-context-exporter.user.js)
2. Open Home Assistant in your browser and wait until the interface finishes loading.
3. Click the **Tampermonkey** extension icon and choose **Full Export (.txt for AI Notebook)** to download `ha_context_full.txt`.

By default, the script matches `http://homeassistant.local/*`, `http://homeassistant.local:8123/*`, and `https://*.ui.nabu.casa/*`. For another hostname or IP address, add a matching `@match` rule to the userscript header and save with <kbd>Ctrl</kbd> + <kbd>S</kbd> (<kbd>Cmd</kbd> + <kbd>S</kbd> on macOS):

```javascript
// @match        [https://ha.example.com/](https://ha.example.com/)*
```

---

## Usage

Open the Tampermonkey menu on your Home Assistant tab to choose an export mode:

| Menu Command | Output | Purpose |
| :--- | :--- | :--- |
| `Full Export (.txt for AI Notebook)` | `ha_context_full.txt` | Permanent knowledge base with system profile, energy config, entities, services, blueprints, and UI logic. |
| `System, Entities & Services Only (.txt)` | `ha_context_base.txt` | Lighter permanent base inventory without automation, script, or scene YAML. |
| `Automations, Scripts & Scenes Only (.txt)` | `ha_context_logic.txt` | Standalone export of existing UI-managed automations, scripts, and scenes. |
| `Acute Diagnostics (.txt with Logs)` | `ha_diagnostics.txt` | Point-in-time snapshot of open repairs, failed integrations, `unavailable`/`unknown` entities, and recent `ERROR`/`WARNING` logs. |
| `Copy Full Export to Clipboard` | Clipboard | Copies the full export directly for pasting into chats or notebook text sources. |

<details>
<summary><strong>Show sample export output</strong></summary>

```markdown
### Floor: Ground Floor

#### Living Room [Labels: Heating]
- `climate.living_room`: Radiator Thermostat [Int: mqtt | Device: Aqara E1 | HVAC: off, heat | Presets: none, boost, eco]
- `light.living_room_ceiling`: Ceiling Lamp [Int: hue | Light: color_temp, xy]

### Custom Script Calls & Parameters (`script.*`)
- `script.announce_tts` (TTS Announcement) -> fields: message*, target_speaker
```

</details>

---

## Configuration

Edit the `CONFIG` object at the top of `ha-ai-context-exporter.user.js` to adjust filters and limits:

| Option | Default | Description |
| :--- | :--- | :--- |
| `excludeDomains` | `update`, `tts`, `stt`, `conversation`, `persistent_notification` | Entity domains omitted from entity and diagnostics exports. |
| `excludeHidden` | `false` | Set to `true` to omit hidden entities instead of tagging them `hidden`. |
| `maxListItems` | `15` | Caps long list attributes (`options`, `source_list`, etc.). |
| `maxDisabledEntities` | `250` | Maximum number of disabled entities listed at the end of the entity section. |
| `maxErrorLogLines` | `140` | Maximum trailing `ERROR`/`CRITICAL`/`WARNING` log lines in `ha_diagnostics.txt`. |

<details>
<summary><strong>Show advanced options, exported scope, privacy &amp; limitations</strong></summary>

| Option | Default | Description |
| :--- | :--- | :--- |
| `skipServiceDomains` | `notify`, `script`, `homeassistant`, `persistent_notification`, `system_log`, `logger`, `frontend`, `recorder`, `backup`, `cloud`, `hassio` | Domains omitted from the compact general services list (`notify` and `script` have dedicated sections). |
| `requestTimeoutMs` | `30000` | Timeout in milliseconds per HTTP API request. |
| `fetchConcurrency` | `5` | Maximum parallel requests when fetching automation, script, and scene configs. |

- **Exported sections:** System profile (HA version, locale, unit system, Supervisor/host info and add-ons if available, custom components, UI config entries, additional YAML-loaded components, dashboards, frontend resources), Energy Dashboard mapping, active entities grouped by Floor and Area (plus disabled entities summary), services (`notify.*`, custom `script.*` fields, nested service sections, and `response_variable` indicators), blueprints, and UI-managed automations, scripts, and scenes.
- **Redaction scope:** Replaces common secret patterns (`password`, `token`, `secret`, `api_key`, `webhook_id`, `Bearer`/`Basic` headers, URL credentials, sensitive query parameters, and `code` fields inside `alarm_control_panel.*`/`lock.*` actions) with `[REDACTED]`. Review exported files before uploading, as integration titles or custom notification texts may still contain personal data.
- **Known limitations:** Automations, scripts, and scenes defined manually in YAML/packages are listed with their `entity_id`, but their source code is not exposed by Home Assistant's browser config API. Internal options of UI helpers are not exposed by `config_entries/get`.

</details>

---

## Support

If this project saves you time or improves your workflow, you can leave a small tip as a thank-you:

[![Support on Ko-fi](https://img.shields.io/badge/Support_on_Ko--fi-27272a?style=flat-square&logo=kofi&logoColor=ffffff)](https://ko-fi.com/haveyoutriedducktape)

<br />

<div align="center">
  <sub>
    Licensed under the <a href="./LICENSE.txt">MIT License</a> ·
    <a href="https://ko-fi.com/haveyoutriedducktape">Support on Ko-fi</a> ·
    <a href="#top">↑ Back to top</a>
  </sub>
</div>
