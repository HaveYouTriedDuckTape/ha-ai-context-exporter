<div align="center">

# Home Assistant AI Context Exporter

**Turn your Home Assistant setup into clean, AI-ready context files in one click.**  
Built for **Gemini Notebooks**, **NotebookLM**, **Claude Projects**, and **ChatGPT**.

[![Version](https://img.shields.io/badge/version-2.2.0-2563eb?style=flat-square)](https://github.com/HaveYouTriedDuckTape/ha-ai-context-exporter/blob/main/ha-ai-context-exporter.user.js)
[![License: MIT](https://img.shields.io/github/license/HaveYouTriedDuckTape/ha-ai-context-exporter?style=flat-square)](LICENSE)
[![Home Assistant](https://img.shields.io/badge/Home%20Assistant-2024.4%2B-18BCF2?style=flat-square&logo=homeassistant&logoColor=white)](https://www.home-assistant.io/)
[![Tampermonkey](https://img.shields.io/badge/Tampermonkey-Userscript-00485B?style=flat-square&logo=tampermonkey&logoColor=white)](https://www.tampermonkey.net/)

[**Install Userscript**](https://raw.githubusercontent.com/HaveYouTriedDuckTape/ha-ai-context-exporter/main/ha-ai-context-exporter.user.js) · [Sample Output](#what-the-export-looks-like) · [Quick Start](#quick-start) · [Export Modes](#export-modes) · [Details](#details--configuration)

</div>

---

## Why Use This?

When asking an AI to write Home Assistant automations or debug issues, you usually waste time copying entity IDs, explaining room layouts, and fixing hallucinated service parameters.

This Tampermonkey userscript extracts everything an LLM actually needs directly from your browser session:

- **Room-first hierarchy:** Groups entities by **Floor → Area** so related devices stay in the same context chunk for RAG/Notebooks.
- **No guessed parameters:** Exports valid modes (`hvac_modes`, `options`, `event_types`, `supported_color_modes`), `notify.*` targets, script fields, and `[response:required]` actions.
- **Conflict & bug awareness:** Includes your existing UI automations, scripts, scenes, integrations, and custom dashboard cards.
- **Zero token setup:** Uses your active Home Assistant session locally in the browser—no Long-Lived Access Tokens stored in scripts.

---

## What the Export Looks Like

```markdown
### Floor: Ground Floor

#### Living Room [Labels: Heating Zone 1]
- `climate.living_room`: Radiator Thermostat [Int: mqtt | Device: Aqara E1 | HVAC: off, heat | Presets: none, boost, eco]
- `light.living_room_ceiling`: Ceiling Lamp [Int: hue | Light: color_temp, xy | Labels: Ground Lights]
- `sensor.living_room_temp`: Climate Sensor – Temperature [Int: zha | temperature | °C]

### Custom Script Calls & Parameters (`script.*`)
- `script.announce_tts` (TTS Announcement) -> fields: message*, target_speaker
```

---

## Quick Start

1. **Install [Tampermonkey](https://www.tampermonkey.net/)** in your browser.  
   *(Chrome / Edge: enable **Allow User Scripts** in the Tampermonkey extension settings.)*
2. **Install the script** by opening the raw file:  
   **[Install `ha-ai-context-exporter.user.js`](https://raw.githubusercontent.com/HaveYouTriedDuckTape/ha-ai-context-exporter/main/ha-ai-context-exporter.user.js)**
3. **Export your setup:** Open Home Assistant as an **Administrator**, click the **Tampermonkey icon**, and choose an export mode.

> [!NOTE]
> The script matches `http://homeassistant.local/*`, `http://homeassistant.local:8123/*`, and `https://*.ui.nabu.casa/*` out of the box. If you access Home Assistant via a custom IP or domain, add a matching `// @match` line in the script header and save (`Command+S` on Mac or `Ctrl+S` on Windows/Linux).

---

## Export Modes

Click the Tampermonkey icon while on your Home Assistant tab to choose the right export for your workflow:

| Menu Action | Output | Best For |
| :--- | :--- | :--- |
| **📦 Full Export** | `ha_context_full.txt` | Permanent all-in-one source for an AI Notebook or Project. |
| **🧩 System, Entities & Services Only** | `ha_context_base.txt` | Keeping your base inventory separate from automation YAML. |
| **⚙️ Automations, Scripts & Scenes Only** | `ha_context_logic.txt` | Fast standalone updates after editing automations or scripts. |
| **🩺 Acute Diagnostics** | `ha_diagnostics.txt` | Pasting into a chat for live troubleshooting (Repairs, failed integrations, `unavailable`/`unknown` entities, recent `ERROR`/`WARNING` logs). |
| **📋 Copy Full Export to Clipboard** | *(Clipboard)* | Instant copy-paste into any chat or text source. |

> [!TIP]
> **Power-user tip for AI Notebooks:** Upload `ha_context_full.txt` alongside a tiny manual note (`ha_rules.txt`, ~10 lines) describing personal preferences HA cannot know—such as your preferred YAML style, primary `notify.*` device, guest/vacation helper, and solar/heating priorities. Keep **Acute Diagnostics** out of your permanent notebook so stale logs don't pollute future answers.

---

## Details & Configuration

<details>
<summary><strong>What gets exported in detail</strong></summary>

- **System & Frontend Profile:** Home Assistant version, locale/unit system, Supervisor/OS info & installed Add-ons (when available), Custom Components (HACS), UI Config Entries, additional YAML-loaded integrations, dashboards, and installed Lovelace custom card resources.
- **Energy Dashboard:** Mapped grid consumption/return, solar, battery, gas, water, and individual device sensors.
- **Entities & Devices:** Active entities grouped by Floor → Area (plus unassigned entities by domain), including integration platform, device manufacturer/model, entity/device/area labels, categories, group members, person trackers, numeric ranges (`min`/`max`/`step`), and a compact summary of disabled entities.
- **Services & Blueprints:** `notify.*` targets, custom `script.*` parameter fields, compact domain actions (including nested `sections` and `response_variable` tags), and installed automation/script blueprints.
- **Existing Logic:** Clean YAML of UI-managed automations, scripts (including renamed UI scripts resolved via `unique_id`), and scene targets.

</details>

<details>
<summary><strong>Configuration options</strong></summary>

Edit the `CONFIG` object at the top of `ha-ai-context-exporter.user.js` to customize behavior:

| Option | Default | Description |
| :--- | :--- | :--- |
| `excludeDomains` | `update`, `tts`, `stt`, `conversation`, `persistent_notification` | Entity domains omitted from the export. |
| `excludeHidden` | `false` | Set to `true` to drop hidden entities instead of tagging them `[hidden]`. |
| `maxListItems` | `15` | Caps long attribute lists (`options`, `source_list`, etc.) to save tokens. |
| `maxDisabledEntities` | `250` | Maximum number of disabled entities listed at the bottom of the entity section. |
| `maxErrorLogLines` | `140` | Maximum trailing `ERROR`/`WARNING` log lines in the diagnostics export. |

</details>

<details>
<summary><strong>Privacy, redaction & known limitations</strong></summary>

**Privacy & Security**
- Runs **100% locally** in your browser; nothing is transmitted to any third party.
- Permanent exports omit GPS coordinates and live sensor states.
- Automatically replaces common secrets (`password`, `token`, `secret`, `api_key`, `webhook_id`, `Bearer`/`Basic` headers, URL credentials, query secrets, and `code` fields inside `alarm_control_panel.*`/`lock.*` actions) with `[REDACTED]`.
- Always skim the exported file before uploading—integration titles (e.g. email addresses) or custom notification texts may still contain personal info.

**Known Limitations**
- **YAML-defined automations & scripts:** Home Assistant's browser config API only exposes UI-managed items. Manually defined YAML/package items still appear with their `entity_id`, but their source code cannot be read from the browser.
- **Helper internals:** Some UI-created helper options (such as source sensors of statistics/integral helpers) are not exposed by `config_entries/get`.
- **Subpath hosting:** Expects Home Assistant to be served at the domain root (`/`), not under a custom reverse-proxy subpath.

</details>

---

## License

Licensed under the [MIT License](LICENSE).
