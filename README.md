# SD WebUI Style Toggle

Small extension for Stable Diffusion WebUI / Forge that adds non-destructive on/off checkboxes to selected **Styles**.

Instead of removing a style from the Styles multiselect, you can temporarily disable it with a checkbox. Disabled styles stay visible in the UI, but are filtered out before generation.

## Features

- Adds a checkbox to each selected Style chip.
- Adds a bulk toggle button to enable or disable all selected styles at once.
- Keeps disabled/enabled state in browser `localStorage`.
- Does not edit, delete, or modify your saved style presets.
- Works only during generation request filtering.

## Installation

### Install from WebUI

1. Open the **Extensions** tab.
2. Open **Install from URL**.
3. Paste this repository URL:

```text
https://github.com/abzaloff/sd-webui-style-toggle
```

4. Click **Install**.
5. Restart Stable Diffusion WebUI / Forge.

### Manual install

Clone this repository into your WebUI extensions folder:

```bash
git clone https://github.com/abzaloff/sd-webui-style-toggle.git extensions/sd-webui-style-toggle
```

Then restart Stable Diffusion WebUI / Forge.

## Usage

1. Select one or more entries in the **Styles** multiselect.
2. Use the checkbox next to each style to enable or disable it.
3. Generate as usual.

Unchecked styles will be skipped for that generation while remaining selected in the UI.

## Settings

The extension adds a **Style Toggle** section in WebUI settings:

- Enable checkboxes for selected Styles
- Remember disabled styles in browser

## License

See [LICENSE.md](LICENSE.md).

## Notes

This extension is designed for Forge / A1111-style WebUI interfaces. It modifies the browser UI and generation payloads defensively, so if the expected Styles component is not found, it should fail without breaking generation.
