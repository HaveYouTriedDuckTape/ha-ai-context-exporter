# Home Assistant AI Context Exporter

[![License: MIT](https://img.shields.io/github/license/HaveYouTriedDuckTape/ha-ai-context-exporter?style=flat)](./LICENSE.txt)
[![Last Commit](https://img.shields.io/github/last-commit/HaveYouTriedDuckTape/ha-ai-context-exporter?style=flat)](https://github.com/HaveYouTriedDuckTape/ha-ai-context-exporter/commits/main)
[![Issues](https://img.shields.io/github/issues/HaveYouTriedDuckTape/ha-ai-context-exporter?style=flat)](https://github.com/HaveYouTriedDuckTape/ha-ai-context-exporter/issues)

A Tampermonkey userscript that exports your Home Assistant setup—entities, devices, integrations, services, energy configuration, blueprints, and UI automations—into structured `.txt` files for Gemini Notebooks, NotebookLM, Claude, or ChatGPT. Everything runs locally inside your active browser session without creating or storing Long-Lived Access Tokens.

Example excerpt from an exported file:

```markdown
### Floor: Ground Floor

#### Living Room [Labels: Heating]
- `climate.living_room`: Radiator Thermostat [Int: mqtt | Device: Aqara E1 | HVAC: off, heat | Presets: none, boost, eco]
- `light.living_room_ceiling`: Ceiling Lamp [Int: hue | Light: color_temp, xy]

### Custom Script Calls & Parameters (`script.*`)
- `script.announce_tts` (TTS Announcement) -> fields: message*, target_speaker
```

## Highlights

- **Session-based authentication:** Reuses your active Home Assistant browser login locally instead of storing Long-Lived Access Tokens in external scripts.
- **Hierarchy-first entity context:** Groups active entities by Floor and Area (and unassigned entities by domain) along with device models, integration platforms, labels, categories, group members, person trackers, and valid attribute options.
- **Actionable service reference:** Exports `notify.*` targets, custom `script.*` parameter fields, nested service sections, and `[response:required]` / `[response:optional]` tags.
- **Existing UI logic:** Exports UI-managed automations, scripts (including renamed scripts resolved via `unique_id`), and scenes as clean YAML so an AI can debug issues and avoid conflicting logic.
- **Separate acute diagnostics:** Keeps volatile troubleshooting data (open repairs, failed integrations, `unavailable`/`unknown` entities, and recent `ERROR`/`WARNING` log lines) out of your permanent notebook file.
- **Local privacy redaction:** Omits GPS coordinates and live sensor states from permanent exports and replaces common secret patterns (passwords, tokens, API keys, auth headers, webhook paths, URL credentials, and alarm/lock PIN codes) with `[REDACTED]`.

## Installation

> [!NOTE]
> Requires [Tampermonkey](https://www.tampermonkey.net/) (in Chrome/Edge, enable **Allow User Scripts** in the extension settings), an active Home Assistant **Administrator** session, and Home Assistant served at the domain root (`/`).

1. Open the raw script to trigger Tampermonkey's install prompt:  
   [Install `ha-ai-context-exporter.user.js`](https://raw.githubusercontent.com/HaveYouTriedDuckTape/ha-ai-context-exporter/main/ha-ai-context-exporter.user.js)
2. Confirm the installation in Tampermonkey and reload your Home Assistant tab.

By default, the script matches `http://homeassistant.local/*`, `http://homeassistant.local:8123/*`, and `https://*.ui.nabu.casa/*`. If you access Home Assistant via another hostname or IP address, add a matching `@match` line to the userscript header and save:

```javascript
// @match        [https://ha.example.com/](https://ha.example.com/)*
```

<details>
<summary>Manual installation</summary>

1. Click the Tampermonkey icon in your browser and select **Create a new script**.
2. Replace the default template with the contents of [`ha-ai-context-exporter.user.js`](./ha-ai-context-exporter.user.js).
3. Update the `@match` lines if needed, save the script, and reload Home Assistant.

</details>

## Usage

Open Home Assistant in your browser, wait for the interface to finish loading, and click the **Tampermonkey** extension icon to choose an export mode:

| Menu Command | Output | Purpose |
| :--- | :--- | :--- |
| `Full Export (.txt for AI Notebook)` | `ha_context_full.txt` | Complete permanent knowledge base (system profile, energy config, entities, services, blueprints, and UI logic). |
| `System, Entities & Services Only (.txt)` | `ha_context_base.txt` | Lighter permanent inventory without automation, script, or scene YAML. |
| `Automations, Scripts & Scenes Only (.txt)` | `ha_context_logic.txt` | Standalone export of existing UI-managed automations, scripts, and scenes. |
| `Acute Diagnostics (.txt with Logs)` | `ha_diagnostics.txt` | Point-in-time snapshot of open repairs, failed integrations, `unavailable`/`unknown` entities, and recent `ERROR`/`WARNING` logs. |
| `Copy Full Export to Clipboard` | Clipboard | Copies the full export directly for pasting into a chat or notebook text source. |

### Recommended Workflow

- **Permanent AI notebooks:** Upload `ha_context_full.txt` (or split into `ha_context_base.txt` and `ha_context_logic.txt` for larger installations) as a notebook source and replace it after major Home Assistant changes.
- **Troubleshooting in chat:** Run **Acute Diagnostics** and attach `ha_diagnostics.txt` directly to the chat prompt rather than storing stale logs in your notebook.

## Configuration

Edit the `CONFIG` object at the top of `ha-ai-context-exporter.user.js` to adjust filters and limits:

| Option | Default | Description |
| :--- | :--- | :--- |
| `excludeDomains` | `update`, `tts`, `stt`, `conversation`, `persistent_notification` | Entity domains omitted from entity and diagnostics exports. |
| `excludeHidden` | `false` | Set to `true` to omit hidden entities instead of tagging them `hidden`. |
| `maxListItems` | `15` | Maximum number of items kept for list attributes (`options`, `source_list`, etc.). |
| `maxDisabledEntities` | `250` | Maximum number of disabled entities listed at the end of the entity section. |
| `maxErrorLogLines` | `140` | Maximum trailing `ERROR`/`CRITICAL`/`WARNING` log lines included in `ha_diagnostics.txt`. |

<details>
<summary>Advanced options and exported sections</summary>

| Option | Default | Description |
| :--- | :--- | :--- |
| `skipServiceDomains` | `notify`, `script`, `homeassistant`, `persistent_notification`, `system_log`, `logger`, `frontend`, `recorder`, `backup`, `cloud`, `hassio` | Domains omitted from the compact general services list (`notify` and `script` have dedicated sections). |
| `requestTimeoutMs` | `30000` | Timeout in milliseconds per HTTP API request. |
| `fetchConcurrency` | `5` | Maximum parallel requests when fetching automation, script, and scene configs. |

Exported sections in full mode:
- **System, Integrations & Frontend Profile:** Home Assistant version, locale, unit system, Supervisor/host info and installed add-ons (when available), custom components, UI config entries, additional YAML-loaded components, dashboards, and frontend resources.
- **Energy Dashboard Configuration:** Configured grid consumption/return, solar, battery, gas, water, and individual device sensors.
- **Entities & Devices:** Active entities grouped by Floor and Area, unassigned entities grouped by domain, plus a compact list of disabled entities.
- **Available Actions & Blueprints:** `notify.*` services, custom `script.*` parameter fields, compact domain services, and installed automation/script blueprints.
- **Existing Automations, Scripts & Scenes:** YAML definitions for UI-managed items and compact scene target summaries.

</details>

## How It Works

```mermaid
flowchart LR
    A[Home Assistant Tab] --> B[REST & WebSocket APIs]
    B --> C[Local Redaction & Formatter]
    C --> D[Permanent Context .txt]
    C --> E[Acute Diagnostics .txt]
```

The script reads your current session token from the active `home-assistant` web component (with automatic refresh on `401` responses) and queries Home Assistant's REST and WebSocket APIs locally in your browser. No data is sent to any third-party service.

### Privacy & Known Limitations

- **Review before uploading:** Although common secret patterns, URL credentials, webhook IDs, and `code` fields inside `alarm_control_panel.*` and `lock.*` actions are redacted, integration titles or custom notification messages may still contain personal details.
- **YAML-defined logic:** Automations, scripts, and scenes defined manually in YAML or packages are listed with their `entity_id`, but their source code is not exposed by Home Assistant's browser config API.
- **UI helper internals:** Internal options of some UI-created helpers (such as source sensors for statistics or integral helpers) are not returned by `config_entries/get`.

## Support

If this project saves you time or helps your workflow, you can buy me a coffee on Ko-fi as a thank-you:

[![Support on Ko-fi](https://img.shields.io/badge/Support_on_Ko--fi-FF5E5B?style=flat&logo=kofi&logoColor=white)](https://ko-fi.com/haveyoutriedducktape)

## License

This project is licensed under the [MIT License](./LICENSE.txt).
