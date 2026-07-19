"""
ComfyUI-AdvancedColorPicker — Backend Node
Production-grade Photoshop-style color picker with solid color IMAGE output.
Outputs: HEX, R, G, B, H, S, V, IMAGE, MASK

╔══════════════════════════════════════════════════════════════╗
║           ADVANCED COLOR PICKER — ComfyUI Custom Node       ║
║                                                              ║
║  Built by : SAYED ABDULL BIYA BANI                          ║
║  Contact  : abdulbiyabani7934@gmail.com                     ║
╚══════════════════════════════════════════════════════════════╝
"""

import numpy as np
import torch


# ─────────────────────────────────────────────────────────────────────────────
# COLOR MATH UTILITIES
# ─────────────────────────────────────────────────────────────────────────────

def hex_to_rgb(hex_color: str) -> tuple:
    """Convert #RRGGBB or RRGGBB to (r, g, b). Returns (255,0,0) on error."""
    h = str(hex_color).strip().lstrip("#")
    if len(h) == 3:
        h = h[0]*2 + h[1]*2 + h[2]*2
    if len(h) != 6:
        return (255, 0, 0)
    try:
        return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))
    except ValueError:
        return (255, 0, 0)


def rgb_to_hex(r: int, g: int, b: int) -> str:
    r = max(0, min(255, int(r)))
    g = max(0, min(255, int(g)))
    b = max(0, min(255, int(b)))
    return f"#{r:02X}{g:02X}{b:02X}"


def rgb_to_hsv(r: int, g: int, b: int) -> tuple:
    """RGB (0-255) → HSV (0-360, 0-100, 0-100)."""
    r2, g2, b2 = r / 255.0, g / 255.0, b / 255.0
    mx = max(r2, g2, b2)
    mn = min(r2, g2, b2)
    d = mx - mn
    if d < 1e-10:
        hh = 0
    elif mx == r2:
        hh = (60 * ((g2 - b2) / d) + 360) % 360
    elif mx == g2:
        hh = (60 * ((b2 - r2) / d) + 120) % 360
    else:
        hh = (60 * ((r2 - g2) / d) + 240) % 360
    ss = 0 if mx < 1e-10 else (d / mx) * 100
    vv = mx * 100
    return (int(round(hh)), int(round(ss)), int(round(vv)))


def hsv_to_rgb(h: float, s: float, v: float) -> tuple:
    """HSV (0-360, 0-100, 0-100) → RGB (0-255)."""
    h = float(h) % 360.0
    s = max(0.0, min(100.0, float(s))) / 100.0
    v = max(0.0, min(100.0, float(v))) / 100.0
    if s < 1e-10:
        val = int(round(v * 255))
        return (val, val, val)
    i = int(h / 60.0) % 6
    f = (h / 60.0) - int(h / 60.0)
    p = v * (1.0 - s)
    q = v * (1.0 - s * f)
    t = v * (1.0 - s * (1.0 - f))
    lut = [(v,t,p),(q,v,p),(p,v,t),(p,q,v),(t,p,v),(v,p,q)]
    r, g, b = lut[i]
    return (int(round(r*255)), int(round(g*255)), int(round(b*255)))


# ─────────────────────────────────────────────────────────────────────────────
# NODE
# ─────────────────────────────────────────────────────────────────────────────

class AdvancedColorPicker:
    """
    Photoshop-style Advanced Color Picker.
    The frontend JS widget drives all values; the backend generates outputs.
    Outputs: HEX (string), R, G, B, H, S, V (ints), IMAGE, MASK
    """

    CATEGORY = "🎨 Color"
    FUNCTION = "pick_color"
    RETURN_TYPES = ("STRING", "INT", "INT", "INT", "INT", "INT", "INT", "IMAGE", "MASK")
    RETURN_NAMES = ("HEX",    "R",   "G",   "B",   "H",   "S",   "V",   "IMAGE", "MASK")

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "hex_color": ("STRING",  {"default": "#FF0000", "multiline": False}),
                "r":         ("INT",     {"default": 255, "min": 0,   "max": 255,  "step": 1}),
                "g":         ("INT",     {"default": 0,   "min": 0,   "max": 255,  "step": 1}),
                "b":         ("INT",     {"default": 0,   "min": 0,   "max": 255,  "step": 1}),
                "h":         ("INT",     {"default": 0,   "min": 0,   "max": 360,  "step": 1}),
                "s":         ("INT",     {"default": 100, "min": 0,   "max": 100,  "step": 1}),
                "v":         ("INT",     {"default": 100, "min": 0,   "max": 100,  "step": 1}),
                "alpha":     ("FLOAT",   {"default": 1.0, "min": 0.0, "max": 1.0,  "step": 0.01}),
                "width":     ("INT",     {"default": 512, "min": 1,   "max": 8192, "step": 1}),
                "height":    ("INT",     {"default": 512, "min": 1,   "max": 8192, "step": 1}),
                "batch_size":("INT",     {"default": 1,   "min": 1,   "max": 4096, "step": 1}),
            }
        }

    def pick_color(self, hex_color, r, g, b, h, s, v, alpha, width, height, batch_size):
        # hex_color is the primary source of truth (set by JS widget)
        hc = str(hex_color).strip().lstrip("#")
        if len(hc) in (3, 6):
            try:
                int(hc, 16)
                pr, pg, pb = hex_to_rgb(hex_color)
            except ValueError:
                pr, pg, pb = max(0,min(255,int(r))), max(0,min(255,int(g))), max(0,min(255,int(b)))
        else:
            pr, pg, pb = max(0,min(255,int(r))), max(0,min(255,int(g))), max(0,min(255,int(b)))

        pr = max(0, min(255, pr))
        pg = max(0, min(255, pg))
        pb = max(0, min(255, pb))
        alpha      = max(0.0, min(1.0, float(alpha)))
        width      = max(1, min(8192, int(width)))
        height     = max(1, min(8192, int(height)))
        batch_size = max(1, min(4096, int(batch_size)))

        out_hex = rgb_to_hex(pr, pg, pb)

        # Derive HSV from the final RGB (source of truth)
        ph, ps, pv = rgb_to_hsv(pr, pg, pb)

        # Solid color tensor: [batch_size, H, W, 3] float32 0-1
        img = np.full((batch_size, height, width, 3),
                      [pr/255.0, pg/255.0, pb/255.0],
                      dtype=np.float32)
        tensor = torch.from_numpy(img)

        # Mask tensor: [batch_size, H, W] float32 0-1
        mask_np = np.full((batch_size, height, width), alpha, dtype=np.float32)
        mask_tensor = torch.from_numpy(mask_np)

        return (out_hex, pr, pg, pb, ph, ps, pv, tensor, mask_tensor)

    @classmethod
    def IS_CHANGED(cls, **kwargs):
        return float("nan")


# ─────────────────────────────────────────────────────────────────────────────
# REGISTRATION
# ─────────────────────────────────────────────────────────────────────────────

NODE_CLASS_MAPPINGS = {
    "AdvancedColorPicker": AdvancedColorPicker,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "AdvancedColorPicker": "Advanced Color Picker 🎨",
}
