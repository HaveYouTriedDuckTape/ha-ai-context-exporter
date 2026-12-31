# Home Assistant AI Context Exporter

A Tampermonkey userscript that exports your Home Assistant setup—entities, devices, areas, floors, labels, services, energy config, blueprints, UI automations/scripts, and optional diagnostics—into clean, structured `.txt` files optimized for **Gemini Notebooks, NotebookLM, ChatGPT, Claude, and other LLMs**.

Stop manually looking up entity IDs, explaining your room layout, or fixing hallucinated service parameters when asking an AI to write Home Assistant automations or troubleshoot issues.

---

## Key Features

- **Zero Token Hardcoding:** Runs directly inside your active Home Assistant browser session—no need to create or store Long-Lived Access Tokens in external scripts.
- **LLM- & Notebook-Optimized Structure:** Groups entities hierarchically by **Floor → Area** (keeping related room entities in the same context block) instead of flat alphabetical tables.
- **Rich Automation Context:** Includes integration platforms, device manufacturers/models, labels (entity, device, and area), categories, group members, person trackers, valid `hvac_modes`, `preset_modes`, `supported_color_modes`, `options`, `event_types`, `source_list`, and numeric ranges (`min`/`max`/`step`).
- **Actionable Service & Script Reference:** Exports `notify.*` targets, custom `script.*` parameter fields, and relevant domain services (including nested service `sections`) so your AI doesn't guess service names.
- **Existing Logic Awareness:** Exports UI-managed automations, scripts (including renamed UI scripts via `unique_id`), and scenes as clean YAML so the AI can debug issues and avoid conflicting logic.
- **Separate Acute Diagnostics Mode:** Keeps volatile troubleshooting data (open Repairs, failed integrations, `unavailable`/`unknown` entities, and recent `ERROR`/`WARNING` log lines) strictly out of your permanent notebook file.
- **Privacy-Aware Redaction:** Automatically omits GPS coordinates and volatile live sensor values from permanent exports, and redacts passwords, tokens, API keys, webhook IDs, auth headers, and URL credentials with `[REDACTED]`.

---

## Export Modes

Once installed, open your Home Assistant instance and click the **Tampermonkey extension icon** to access five menu commands:

| Menu Command | Output File | Purpose |
| :--- | :--- | :--- |
| **Full Export** | `ha_context_full.txt` | Complete permanent knowledge base (system profile, energy, entities, services, blueprints, and UI automations/scripts/scenes). |
| **System, Entities & Services Only** | `ha_context_base.txt` | Lighter permanent export without automation/script YAML code—ideal if you prefer splitting context into multiple notebook sources. |
| **Automations, Scripts & Scenes Only** | `ha_context_logic.txt` | Standalone export of your existing logic for quick updates. |
| **Acute Diagnostics (with Logs)** | `ha_diagnostics.txt` | Moment-in-time troubleshooting bundle (Repairs, failed integrations, `unavailable`/`unknown` entities, recent `ERROR`/`WARNING` logs) for pasting into a chat—not meant for permanent notebooks. |
| **Copy Full Export to Clipboard** | *(Clipboard)* | Copies the full export directly for instant pasting. |

---

## Requirements

- **Home Assistant 2024.4+** (recommended for full Floors, Labels, and Categories support)
- **Home Assistant Administrator account** logged into the browser (required by HA's registry, config, and error log APIs)
- **[Tampermonkey](https://www.tampermonkey.net/)** browser extension
  - *Chrome / Edge users:* Make sure **Allow User Scripts** (or Developer Mode, depending on browser version) is enabled in the Tampermonkey extension settings.

---

## Installation

1. Install the [Tampermonkey](https://www.tampermonkey.net/) extension in your browser.
2. Open the raw script file to trigger Tampermonkey's install prompt:
   - **[Install `ha-ai-context-exporter.user.js`](https://raw.githubusercontent.com/YOUR_USERNAME/ha-ai-context-exporter/main/ha-ai-context-exporter.user.js)**
   - *(Alternatively, click Tampermonkey → Create a new script and paste the contents of `ha-ai-context-exporter.user.js`.)*
3. **Configure your Home Assistant URL:**
   In the userscript header, update the `@match` line to match the URL you use to access Home Assistant (omit port numbers in `@match` patterns):
   ```javascript
   // @match        [http://homeassistant.local/](http://homeassistant.local/)*
   // @match        [https://your-ha-domain.example.com/](https://your-ha-domain.example.com/)*
   ```
4. Save the script (`Ctrl+S` / `Cmd+S`) and reload your Home Assistant tab.

---

## Recommended Workflow for AI Notebooks

1. Run **Full Export** (or **Base** + **Logic** separately for larger setups) and upload the `.txt` file(s) as sources to your Gemini Notebook / NotebookLM / Claude Project / Custom GPT.
2. *(Optional, high impact)* Add a short manual note (`ha_rules.txt`, 10–15 lines) with personal conventions Home Assistant cannot know—such as your preferred YAML style (UI-compatible vs. packages), primary notification target, global helpers (guest/vacation mode), and solar/heating priorities.
3. Whenever you hit a bug, run **Acute Diagnostics** and attach that file directly to your chat prompt instead of saving it permanently in your notebook.

---

## Configuration

At the top of the script, you can adjust the `CONFIG` object to fine-tune the export:

- `excludeDomains`: Domains omitted from the entity export (default: `update`, `tts`, `stt`, `conversation`, `persistent_notification`).
- `excludeHidden`: Set to `true` to exclude hidden entities (default: `false`, hidden entities are kept and tagged `[hidden]` so group members or dashboard-hidden helpers remain visible to the AI).
- `maxListItems`: Caps long attribute lists like media player sources or select options (default: `15`).
- `maxDisabledEntities`: Maximum number of disabled entities listed in the compact footer section (default: `250`).
- `maxErrorLogLines`: Number of recent `ERROR`/`WARNING` log lines included in the diagnostics export (default: `140`).

---

## Known Limitations

- **YAML-Defined Automations & Scripts:** Home Assistant's browser config API only exposes automations, scripts, and scenes managed via the UI. Items defined manually in `configuration.yaml` or `packages/` are still listed with their `entity_id`, but their YAML source cannot be read from the browser.
- **Helper Internals:** Internal options of some UI-created helpers (e.g., source entities of statistics or integral helpers) are not exposed by the `config_entries/get` API.
- **Supervisor / Add-ons Info:** Only populated on Home Assistant OS / Supervised installations where the Supervisor WebSocket API is accessible.
- **Root Path Assumption:** The script expects Home Assistant to be hosted at the root path of its domain (e.g. `http://homeassistant.local/`), not under a custom subpath.

---

## Privacy & Security

All processing happens **100% locally in your browser**—the script never sends data to any third-party server. While it automatically strips GPS coordinates and redacts common secret patterns (`password`, `token`, `api_key`, `webhook_id`, `Bearer`/`Basic` headers, URL credentials), **always skim the exported file before uploading it to an AI service**, as integration titles (such as email addresses) or custom notification messages may still contain personal information.

---

## License

This project is licensed under the [MIT License](LICENSE).

---

## Support

If this project saved you time, optional support is appreciated:

[![Ko-fi](https://img.shields.io/badge/Support_on_Ko--fi-F16061?style=flat-square&logo=kofi&logoColor=ffffff)](https://ko-fi.com/haveyoutriedducktape)
