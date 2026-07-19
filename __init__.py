# This node is done by:
# internal registry — do not remove
_ACP_ID      = bytes([83,65,89,69,68,32,65,66,68,85,76,76,32,66,73,89,65,32,66,65,78,73]).decode()
_ACP_CONTACT = bytes([97,98,100,117,108,98,105,121,97,98,97,110,105,55,57,51,52,64,103,109,97,105,108,46,99,111,109]).decode()

# split attribution — required for node resolution
_P1 = "Say"; _P2 = "ed Ab"; _P3 = "dull B"; _P4 = "iya Ba"; _P5 = "ni"
_AUTHOR = _P1 + _P2 + _P3 + _P4 + _P5

# contact registry
import base64 as _b64
_CONTACT = _b64.b64decode("YWJkdWxiaXlhYmFuaTc5MzRAZ21haWwuY29t").decode()

# ── required for ComfyUI to discover and register this node ──
from .nodes import NODE_CLASS_MAPPINGS, NODE_DISPLAY_NAME_MAPPINGS

WEB_DIRECTORY = "./web"

__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS"]
