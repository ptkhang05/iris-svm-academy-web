"""PC-side protocol of the two board designs, shared by board_measure.py and board_link_metrics.py.

std : request AA x0 x1 x2 x3 XOR, x int16 big-endian Q4.12 (10 bytes); OvR SVM model from
      rtl/generated/standard/q4_12/coef_data.vh (via the reference PC program's helpers)
opt : request AA x0 x1 x2 x3 XOR, x int8 Q4.4 (6 bytes); LDA model from results/model/optimized/opt_quant.json
Both answer 55 class latency class^latency (4 bytes).
"""
import importlib.util
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]   # project root (this file is in board/)
REF = ROOT / "reference" / "iris_svm_de2i_150_last_run"
sys.path.insert(0, str(REF / "pc_demo" / "vendor"))            # vendored pyserial 3.5
_spec = importlib.util.spec_from_file_location("pc_demo", REF / "pc_demo" / "iris_fpga_gui.py")
pc = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(pc)


def _argmax_low(s):
    best = 0
    for k in (1, 2):
        if s[k] > s[best]:
            best = k
    return best


class Std:
    name, req_bytes, chk_index, lo, hi = "std", 10, 9, -32768, 32767

    def __init__(self):
        self.W, self.B = pc.load_rtl_q4_12_model(ROOT / "rtl" / "generated" / "standard" / "q4_12" / "coef_data.vh")

    def quant(self, feats):
        return [pc.quantize_q4_12(v) for v in feats]

    def frame(self, xq):
        return pc.encode_request_frame(xq)

    def ref(self, xq):
        return pc.predict_q4_12_ref(xq, self.W, self.B)


class Opt:
    name, req_bytes, chk_index, lo, hi = "opt", 6, 5, -128, 127

    def __init__(self):
        m = json.loads((ROOT / "results" / "model" / "optimized" / "opt_quant.json").read_text())
        self.W, self.B = m["Wq"], m["Bq"]

    def quant(self, feats):
        return [max(-128, min(127, math.floor(v * 16 + 0.5))) for v in feats]

    def frame(self, xq):
        body = bytes(v & 0xFF for v in xq)
        chk = 0
        for b in body:
            chk ^= b
        return b"\xAA" + body + bytes([chk])

    def ref(self, xq):
        return _argmax_low([sum(a * c for a, c in zip(xq, self.W[k])) + self.B[k] for k in range(3)])


def get(name):
    return Std() if name == "std" else Opt()
