# ComfyUI-AdvancedColorPicker 🎨

A production-grade **Photoshop-style color picker** node for ComfyUI, rendered directly on the LiteGraph canvas.

---

## Features

| Feature | Details |
|---|---|
| **SV Square** | Large interactive saturation/value picker with crosshair |
| **Hue Slider** | Vertical rainbow bar with draggable handle |
| **Alpha Slider** | Checkerboard transparency slider |
| **Live Preview** | Split panel showing previous vs current colour |
| **Field Inputs** | Editable HEX / RGB / HSV / Alpha fields (click to edit) |
| **Recent Swatches** | Up to 20 recent colours, persisted in localStorage |
| **Eyedropper** | Browser EyeDropper API (Chrome/Edge 95+) |
| **Right-click Menu** | Copy HEX, Paste HEX, preset colours, clear recents |
| **IMAGE Output** | Solid colour tensor `[1, H, W, 3]` float32 |
| **Workflow Save/Load** | Full state serialised in `acp_state` |

---

## Installation

```bash
cd ComfyUI/custom_nodes
git clone https://github.com/your-repo/ComfyUI-AdvancedColorPicker
```

Then restart ComfyUI. The node appears under **🎨 Color → Advanced Color Picker 🎨**.

---

## Folder Structure

```
ComfyUI-AdvancedColorPicker/
├── __init__.py
├── nodes.py
├── requirements.txt
├── README.md
├── LICENSE
├── .gitignore
└── web/
    ├── js/
    │   └── advanced_color_picker.js
    └── css/
        └── advanced_color_picker.css
```

---

## Outputs

| Output | Type | Description |
|---|---|---|
| HEX | STRING | `#RRGGBB` uppercase |
| R | INT | Red 0–255 |
| G | INT | Green 0–255 |
| B | INT | Blue 0–255 |
| IMAGE | IMAGE | Solid colour tensor `[1, H, W, 3]` |

---

## Usage

1. Add the node from **🎨 Color → Advanced Color Picker 🎨**
2. Drag the **SV square** to pick saturation/brightness
3. Drag the **hue bar** to change hue
4. Drag the **alpha bar** to set transparency
5. Click any **field** (HEX/RGB/HSV/A) to type a value directly
6. Click the **💧 eyedropper** to sample any screen colour
7. Right-click the node for preset colours and clipboard actions
8. Connect **IMAGE** output to any downstream node

---

## Compatibility

- ComfyUI (latest)
- Windows / macOS / Linux
- Chrome / Edge (eyedropper); Firefox (eyedropper unavailable, graceful fallback)
- Portable ComfyUI installs

---

## Troubleshooting

**Node shows plain widgets instead of the colour picker UI**
→ Make sure `WEB_DIRECTORY = "./web"` is set in `__init__.py` and restart ComfyUI.

**Eyedropper button does nothing**
→ EyeDropper API requires Chrome or Edge 95+. A toast notification will appear on unsupported browsers.

**Colours don't persist after workflow reload**
→ Ensure the workflow was saved *after* selecting a colour. State is stored in `acp_state` inside the node JSON.
