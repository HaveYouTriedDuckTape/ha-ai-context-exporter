# Home Assistant AI Context Exporter

A Tampermonkey userscript that exports your Home Assistant setup—entities, devices, integrations, services, energy configuration, blueprints, and UI automations—into structured `.txt` files for Gemini Notebooks, NotebookLM, Claude, or ChatGPT. It runs directly in your active browser session without storing Long-Lived Access Tokens.

## Prerequisites

- **Browser extension:** [Tampermonkey](https://www.tampermonkey.net/) (in Chrome/Edge, enable **Allow User Scripts** in the extension settings).
- **Home Assistant account:** Signed in with an **Administrator** account (required by Home Assistant's registry, config, and error log APIs).
- **Hosting path:** Home Assistant served at the domain root (`/`), not under a custom subpath.

## Quick Start

1. Open the raw userscript to trigger Tampermonkey's install prompt:  
   [Install `ha-ai-context-exporter.user.js`](https://raw.githubusercontent.com/HaveYouTriedDuckTape/ha-ai-context-exporter/main/ha-ai-context-exporter.user.js)
2. Open Home Assistant in your browser and wait for the UI to finish loading.
3. Click the **Tampermonkey** extension icon and select **Full Export (.txt for AI Notebook)** to download `ha_context_full.txt`.

> [!NOTE]
> By default, the script matches `http://homeassistant.local/*`, `http://homeassistant.local:8123/*`, and `https://*.ui.nabu.casa/*`. If you access Home Assistant via another hostname or IP address, add a matching `@match` line to the userscript header and save:

```javascript
// @match        [https://ha.example.com/](https://ha.example.com/)*
```

## Usage

Click the Tampermonkey icon on your Home Assistant tab to choose an export mode:

| Menu Command | Output | Purpose |
| :--- | :--- | :--- |
| `Full Export (.txt for AI Notebook)` | `ha_context_full.txt` | Permanent knowledge base including system profile, energy config, entities, services, blueprints, and UI logic. |
| `System, Entities & Services Only (.txt)` | `ha_context_base.txt` | Permanent base inventory without automation, script, or scene YAML. |
| `Automations, Scripts & Scenes Only (.txt)` | `ha_context_logic.txt` | Standalone export of existing automations, scripts, and scenes. |
| `Acute Diagnostics (.txt with Logs)` | `ha_diagnostics.txt` | Snapshot of open repairs, failed integrations, `unavailable`/`unknown` entities, and recent `ERROR`/`WARNING` logs for ad-hoc chat debugging. |
| `Copy Full Export to Clipboard` | Clipboard | Copies the full export directly for pasting. |

Example entity excerpt from an export:

```markdown
### Floor: Ground Floor

#### Living Room [Labels: Heating]
- `climate.living_room`: Radiator Thermostat [Int: mqtt | Device: Aqara E1 | HVAC: off, heat | Presets: none, boost, eco]
- `light.living_room_ceiling`: Ceiling Lamp [Int: hue | Light: color_temp, xy]
```

## Configuration

<details>
<summary>Show script configuration options</summary>

Edit the `CONFIG` object at the top of `ha-ai-context-exporter.user.js` to adjust export behavior:

| Option | Default | Description |
| :--- | :--- | :--- |
| `excludeDomains` | `update`, `tts`, `stt`, `conversation`, `persistent_notification` | Entity domains omitted from entity and diagnostics exports. |
| `excludeHidden` | `false` | Set to `true` to omit hidden entities instead of tagging them `hidden`. |
| `maxListItems` | `15` | Caps long list attributes (`options`, `source_list`, etc.). |
| `maxDisabledEntities` | `250` | Maximum number of disabled entities listed at the end of the entity section. |
| `maxErrorLogLines` | `140` | Maximum trailing `ERROR`/`CRITICAL`/`WARNING` log lines in `ha_diagnostics.txt`. |
| `requestTimeoutMs` | `30000` | Timeout in milliseconds per HTTP API request. |
| `fetchConcurrency` | `5` | Maximum parallel requests when fetching automation, script, and scene configs. |

</details>

<details>
<summary>Show exported data, privacy details, and limitations</summary>

- **Exported sections:** System profile (HA version, locale, unit system, Supervisor/host info and add-ons if available, custom components, UI config entries, additional YAML-loaded components, dashboards, frontend resources), Energy Dashboard mapping, active entities grouped by Floor and Area (plus disabled entities summary), services (`notify.*`, custom `script.*` fields, nested service sections, and `response_variable` indicators), blueprints, and UI-managed automations, scripts, and scenes.
- **Local processing and redaction:** Runs locally in your browser without external requests. Permanent exports omit GPS coordinates and live sensor states, and automatically replace common secret patterns (`password`, `token`, `secret`, `api_key`, `webhook_id`, `Bearer`/`Basic` headers, URL credentials, sensitive query parameters, and `code` fields inside `alarm_control_panel.*`/`lock.*` actions) with `[REDACTED]`. Review the output before uploading, as integration titles or custom notification messages may still contain personal data.
- **Known limitations:** Automations, scripts, and scenes defined manually in YAML/packages are listed with their `entity_id`, but their source code is not exposed by Home Assistant's browser config API. Internal options of UI helpers are not exposed by `config_entries/get`.

</details>

## Support

If this project saves you time or helps your workflow, you can leave a small tip on [Ko-fi](https://ko-fi.com/haveyoutriedducktape). Thank you!

## License

[TODO: Add license name and a `LICENSE` file in the repository root (the userscript header currently specifies MIT).]
