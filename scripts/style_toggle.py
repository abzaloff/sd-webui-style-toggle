import json
import gradio as gr

from modules import scripts, shared

# --- Settings toggle (Settings -> "Style Toggle") ---
def on_ui_settings():
    section = ("style_toggle", "Style Toggle")
    shared.opts.add_option(
        "style_toggle_enable",
        shared.OptionInfo(
            True,
            "Enable checkboxes for selected Styles (non-destructive on/off)",
            section=section,
        )
    )
    shared.opts.add_option(
        "style_toggle_remember",
        shared.OptionInfo(
            True,
            "Remember disabled styles in browser (localStorage)",
            section=section,
        )
    )

# Forge/A1111 register settings
try:
    from modules import script_callbacks
    script_callbacks.on_ui_settings(on_ui_settings)
except Exception:
    # If Forge Neo uses a slightly different callback wiring, it still won't break startup.
    pass


class StyleToggleScript(scripts.Script):
    """
    Adds a hidden textbox to receive JSON state from JS:
      {"Flat Color": true, "sai-anime": false, ...}
    Then filters p.styles (or equivalent) before styles are applied.
    """

    def title(self):
        return "Style Toggle (checkboxes for Styles chips)"

    def show(self, is_img2img):
        # Always active; UI itself can be disabled by option.
        return scripts.AlwaysVisible

    def ui(self, is_img2img):
        # Hidden state channel: JS writes JSON here.
        state = gr.Textbox(
            value="{}",
            elem_id="style_toggle_state",
            visible=False,
            interactive=True,
            label="style_toggle_state"
        )
        return [state]

    def process(self, p, style_toggle_state: str, *args, **kwargs):
        if not getattr(shared.opts, "style_toggle_enable", True):
            return

        # Parse JSON from hidden textbox (written by JS)
        disabled = set()
        try:
            data = json.loads(style_toggle_state or "{}")
            if isinstance(data, dict):
                for k, v in data.items():
                    if v is False:
                        disabled.add(str(k))
        except Exception:
            # If parsing fails, do nothing (fail-safe)
            return

        if not disabled:
            return

        # Try common attribute names used in A1111/Forge forks
        # We only filter if it's a list of style names.
        for attr in ("styles", "style", "prompt_styles", "selected_styles"):
            if hasattr(p, attr):
                val = getattr(p, attr)
                if isinstance(val, (list, tuple)):
                    filtered = [s for s in val if str(s) not in disabled]
                    setattr(p, attr, filtered)
                    break
