"""Create the Quartus projects, compile them and collect the numbers.

Projects (all for EP4CGX150DF31C7, Quartus Prime 20.1.1 Lite):
  quartus/iris_parallel       de2i150_top, ARCH=0, UART on GPIO JP3  -> board image (parallel core)
  quartus/iris_shared         de2i150_top, ARCH=1, UART on GPIO JP3  -> board image (shared core)
  quartus/iris_parallel_db9   same, UART on the RS-232 DB9 connector -> board image
  quartus/iris_shared_db9     same, UART on the RS-232 DB9 connector -> board image
  quartus/board_io_test       board_io_test, UART on GPIO JP3        -> board image (I/O check)
  quartus/core_sweep/*        core_synth_wrap, virtual pins          -> resource / Fmax comparison
  quartus/ref_last_run/*      the RTL that was run on the board (reference/, read-only),
                              compiled with THIS tool version and THIS .sdc -> same-tool comparison

The UART pins follow the wiring used on the board on 2026-12-15: a USB-to-UART TTL
3.3 V adapter on the GPIO header JP3 (GPIO[0] = RX, GPIO[1] = TX). The *_db9 images use
the board's RS-232 connector instead. Pins come only from quartus/constraints/de2i150_pins.csv
(taken from the DE2i-150 manual).

Usage:  python quartus/scripts/run_quartus.py               (create + compile everything)
        python quartus/scripts/run_quartus.py --create-only (only write .qpf/.qsf)
        python quartus/scripts/run_quartus.py iris          (only projects whose name contains 'iris')
Results: results/fpga/standard/results_summary.md, .sof files copied to build/quartus/sof/.
Set QUARTUS_BIN if quartus_sh is not in C:/intelFPGA_lite/20.1/quartus/bin64.
"""
import csv
import os
import re
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]   # project root (this file is in quartus/scripts/)
QDIR = ROOT / "build" / "quartus"                       # generated projects (deletable)
RESULTS = ROOT / "results" / "fpga" / "standard"         # summaries kept as results
PINS = ROOT / "quartus" / "constraints" / "de2i150_pins.csv"
QBIN = Path(os.environ.get("QUARTUS_BIN", "C:/intelFPGA_lite/20.1/quartus/bin64"))
DEVICE, FAMILY = "EP4CGX150DF31C7", "Cyclone IV GX"

CORE = ["rtl/standard/mul_unit.v", "rtl/standard/adder_tree4.v", "rtl/standard/argmax3.v",
        "rtl/standard/coef_rom.v", "rtl/standard/class_score.v", "rtl/standard/controller.v",
        "rtl/standard/iris_svm_parallel.v", "rtl/standard/iris_svm_shared.v"]
SYS = ["rtl/common/sync_2ff.v", "rtl/common/reset_sync.v", "rtl/common/key_press.v",
       "rtl/common/uart_rx.v", "rtl/common/uart_tx.v", "rtl/standard/frame_parser.v",
       "rtl/common/resp_sender.v", "rtl/common/infer_ctrl.v", "rtl/common/demo_rom.v",
       "rtl/common/hex7seg.v"]
SYS += ["rtl/common/bist_rom.v", "rtl/common/bist_ctrl.v", "rtl/common/bin2dec.v"]

# Board ports of each top: name -> number of bits (0 = single bit)
PORTS_SVM = dict(CLOCK_50=0, KEY=2, SW=6, UART_RXD=0, UART_TXD=0, LEDG=8, LEDR=8,
                 HEX0=7, HEX1=7, HEX2=7, HEX3=7)
PORTS_IO = dict(CLOCK_50=0, KEY=4, SW=18, UART_RXD=0, UART_TXD=0, LEDG=9, LEDR=18,
                **{"HEX%d" % i: 7 for i in range(8)})

REF = "reference/iris_svm_de2i_150_last_run/rtl/"
REF_FILES = [REF + f for f in ("iris_svm_parallel.v", "iris_svm_shared4.v", "uart_rx.v", "uart_tx.v",
                               "hex7seg.v", "de2_115_top.v", "de2i_150_top.v")]

SVM_FILES = CORE + SYS + ["rtl/standard/de2i150_top.v"]
PROJECTS = [
    dict(name="iris_parallel", dir="iris_parallel", top="de2i150_top", files=SVM_FILES,
         params={"ARCH": 0}, fmt="q4_12", board=True, ports=PORTS_SVM, uart="gpio"),
    dict(name="iris_shared", dir="iris_shared", top="de2i150_top", files=SVM_FILES,
         params={"ARCH": 1, "OVERLAP": 1}, fmt="q4_12", board=True, ports=PORTS_SVM, uart="gpio"),
    dict(name="iris_parallel_db9", dir="iris_parallel_db9", top="de2i150_top", files=SVM_FILES,
         params={"ARCH": 0}, fmt="q4_12", board=True, ports=PORTS_SVM, uart="db9"),
    dict(name="iris_shared_db9", dir="iris_shared_db9", top="de2i150_top", files=SVM_FILES,
         params={"ARCH": 1, "OVERLAP": 1}, fmt="q4_12", board=True, ports=PORTS_SVM, uart="db9"),
    dict(name="board_io_test", dir="board_io_test", top="board_io_test",
         files=SYS + ["rtl/board_tools/board_io_test.v"], params={}, fmt="q4_12", board=True,
         ports=PORTS_IO, uart="gpio"),
    dict(name="ref_parallel", dir="ref_last_run/parallel", top="de2i_150_top", files=REF_FILES,
         params={"ARCH_SHARED": 0}, fmt="q4_12", board=True, ports=PORTS_SVM, uart="gpio",
         search=[REF]),
    dict(name="ref_shared4", dir="ref_last_run/shared4", top="de2i_150_top", files=REF_FILES,
         params={"ARCH_SHARED": 1}, fmt="q4_12", board=True, ports=PORTS_SVM, uart="gpio",
         search=[REF]),
    # Same RTL with the package's own .sdc (2 ns input/output delays), to see what that constraint does.
    dict(name="ref_parallel_pkgsdc", dir="ref_last_run/parallel_pkgsdc", top="de2i_150_top", files=REF_FILES,
         params={"ARCH_SHARED": 0}, fmt="q4_12", board=True, ports=PORTS_SVM, uart="gpio",
         search=[REF], sdc="reference/iris_svm_de2i_150_last_run/quartus/de2i_150_iris_svm.sdc"),
]
for arch, ov, tag in ((0, 1, "par"), (1, 1, "sh"), (1, 0, "sh_ov0")):
    for fmt, w in (("q4_4", 8), ("q4_8", 12), ("q4_12", 16)):
        if tag == "sh_ov0" and fmt != "q4_12":
            continue
        PROJECTS.append(dict(name="core_%s_%s" % (tag, fmt), dir="core_sweep/%s_%s" % (tag, fmt),
                             top="core_synth_wrap",
                             files=CORE + ["quartus/wrappers/core_synth_wrap.v"],
                             params={"ARCH": arch, "OVERLAP": ov, "DATA_W": w}, fmt=fmt, board=False))


def pins():
    rows = [r for r in csv.reader(l for l in open(PINS) if not l.startswith("#"))]
    return [dict(zip(rows[0], r)) for r in rows[1:]]


def board_pins(p):
    """Rows of the pin table for exactly the ports of this top, with the UART choice applied."""
    by_name = {r["signal"]: r for r in pins()}
    out = []
    for base, width in p["ports"].items():
        for name in ([base] if width == 0 else ["%s[%d]" % (base, i) for i in range(width)]):
            src = name
            if p["uart"] == "gpio" and name in ("UART_RXD", "UART_TXD"):
                src = "GPIO_" + name
            r = dict(by_name[src])
            r["port"] = name
            out.append(r)
    return out


def write_project(p):
    d = QDIR / p["dir"]
    d.mkdir(parents=True, exist_ok=True)
    rel = os.path.relpath(ROOT, d).replace("\\", "/")
    q = ['# Generated by quartus/scripts/run_quartus.py -- edit the script, not this file.',
         'set_global_assignment -name FAMILY "%s"' % FAMILY,
         'set_global_assignment -name DEVICE %s' % DEVICE,
         'set_global_assignment -name TOP_LEVEL_ENTITY %s' % p["top"],
         'set_global_assignment -name VERILOG_INPUT_VERSION VERILOG_2001',
         'set_global_assignment -name PROJECT_OUTPUT_DIRECTORY output_files',
         'set_global_assignment -name NUM_PARALLEL_PROCESSORS 4',
         'set_global_assignment -name SEARCH_PATH %s/rtl/generated/standard/%s' % (rel, p["fmt"]),
         'set_global_assignment -name SEARCH_PATH %s/rtl/generated/standard/rom' % rel]
    q += ['set_global_assignment -name SEARCH_PATH %s/%s' % (rel, sp) for sp in p.get("search", [])]
    q += ['set_global_assignment -name VERILOG_FILE %s/%s' % (rel, f) for f in p["files"]]
    q += ['set_parameter -name %s %s' % kv for kv in p["params"].items()]
    if p["board"]:
        q += ['set_global_assignment -name SDC_FILE %s/%s' % (rel, p.get("sdc", "quartus/constraints/de2i150.sdc")),
              'set_global_assignment -name RESERVE_ALL_UNUSED_PINS_WEAK_PULLUP "AS INPUT TRI-STATED WITH WEAK PULL-UP"',
              'set_global_assignment -name CYCLONEII_RESERVE_NCEO_AFTER_CONFIGURATION "USE AS REGULAR IO"',
              '# Pins: quartus/constraints/de2i150_pins.csv (DE2i-150 manual, page in the comment)',
              '# UART: %s' % ("GPIO header JP3 (USB-to-UART TTL 3.3 V adapter)" if p["uart"] == "gpio"
                              else "RS-232 DB9 connector")]
        for r in board_pins(p):
            std = "3.3-V LVTTL" if r["io_standard"] == "3.3V" else "2.5 V"
            q.append('# %s: %s, manual p.%s' % (r["port"], r["description"], r["manual_page"]))
            q.append('set_location_assignment PIN_%s -to %s' % (r["pin"], r["port"]))
            q.append('set_instance_assignment -name IO_STANDARD "%s" -to %s' % (std, r["port"]))
        if p["uart"] == "gpio":
            q.append('# An unplugged adapter leaves GPIO[0] floating: keep the idle line high.')
            q.append('set_instance_assignment -name WEAK_PULL_UP_RESISTOR ON -to UART_RXD')
    else:
        (d / "core.sdc").write_text("create_clock -name clk -period 20.000 [get_ports {clk}]\n"
                                    "derive_clock_uncertainty\n")
        q += ['set_global_assignment -name SDC_FILE core.sdc',
              '# Every port except clk becomes a virtual pin, so I/O buffers do not enter the numbers.',
              '# clk sits on the board clock pin (manual p.36) so the Fitter has no unplaced pin.',
              'set_location_assignment PIN_AJ16 -to clk',
              'set_instance_assignment -name IO_STANDARD "3.3-V LVTTL" -to clk']
        for port in ("rst_n", "valid_in", "x0[*]", "x1[*]", "x2[*]", "x3[*]", "ready_q", "valid_q",
                     "class_q[*]", "s0_q[*]", "s1_q[*]", "s2_q[*]"):
            q.append('set_instance_assignment -name VIRTUAL_PIN ON -to %s' % port)
    (d / (p["name"] + ".qsf")).write_text("\n".join(q) + "\n")
    (d / (p["name"] + ".qpf")).write_text('QUARTUS_VERSION = "20.1"\nPROJECT_REVISION = "%s"\n' % p["name"])


def compile_project(p):
    d = QDIR / p["dir"]
    log = d / "compile.log"
    with open(log, "w") as fh:
        r = subprocess.run([str(QBIN / "quartus_sh"), "--flow", "compile", p["name"]],
                           cwd=d, stdout=fh, stderr=subprocess.STDOUT)
        if r.returncode == 0:
            subprocess.run([str(QBIN / "quartus_pow"), p["name"]], cwd=d, stdout=fh, stderr=subprocess.STDOUT)
    return r.returncode


def grab(text, pattern, default="n/a"):
    m = re.search(pattern, text, re.M)
    return m.group(1).strip() if m else default


def metrics(p):
    out = QDIR / p["dir"] / "output_files"
    fit = (out / (p["name"] + ".fit.summary")).read_text() if (out / (p["name"] + ".fit.summary")).exists() else ""
    sta = (out / (p["name"] + ".sta.rpt")).read_text(errors="ignore") if (out / (p["name"] + ".sta.rpt")).exists() else ""
    pow_ = (out / (p["name"] + ".pow.summary")).read_text() if (out / (p["name"] + ".pow.summary")).exists() else ""
    stas = (out / (p["name"] + ".sta.summary")).read_text() if (out / (p["name"] + ".sta.summary")).exists() else ""
    setup = [float(x) for x in re.findall(r"Setup '[^']+'\nSlack : (-?[\d.]+)", stas)]
    hold = [float(x) for x in re.findall(r"Hold '[^']+'\nSlack : (-?[\d.]+)", stas)]
    crit = 0
    for f in out.glob("*.rpt"):
        crit += len(re.findall(r"^; Critical Warning|^Critical Warning", f.read_text(errors="ignore"), re.M))
    log = (QDIR / p["dir"] / "compile.log").read_text(errors="ignore") if (QDIR / p["dir"] / "compile.log").exists() else ""
    crit_msgs = sorted(set(re.findall(r"^Critical Warning \((\d+)\): (.*)$", log, re.M)))
    fmax = re.search(r"; Slow 1200mV 85C Model Fmax Summary.*?\n(?:.*\n){3}; ([\d.]+ MHz)", sta)
    return dict(
        name=p["name"],
        le=grab(fit, r"Total logic elements : ([\d,]+)"),
        regs=grab(fit, r"Total registers : ([\d,]+)"),
        mult=grab(fit, r"Embedded Multiplier 9-bit elements : ([\d,]+)"),
        mem=grab(fit, r"Total memory bits : ([\d,]+)"),
        pins=grab(fit, r"Total pins : ([\d,]+)"),
        fmax=fmax.group(1) if fmax else "n/a",
        setup=min(setup) if setup else "n/a",
        hold=min(hold) if hold else "n/a",
        power=grab(pow_, r"Total Thermal Power Dissipation : (.*)$"),
        dyn=grab(pow_, r"Core Dynamic Thermal Power Dissipation : (.*)$"),
        crit=crit_msgs,
    )


def main():
    sel = [p for p in PROJECTS if not [a for a in sys.argv[1:] if not a.startswith("--")]
           or any(a in p["name"] for a in sys.argv[1:] if not a.startswith("--"))]
    for p in sel:
        write_project(p)
    if "--create-only" in sys.argv:
        print("wrote %d projects" % len(sel))
        return
    with ThreadPoolExecutor(max_workers=2) as ex:
        codes = list(ex.map(compile_project, sel))
    (QDIR / "sof").mkdir(parents=True, exist_ok=True)
    rows = ["| Project | LE | Registers | 9-bit multipliers | Memory bits | Pins | Fmax (Slow 85C) | "
            "Worst setup slack (ns) | Worst hold slack (ns) | Total power (est.) | Core dynamic (est.) |",
            "|---|---|---|---|---|---|---|---|---|---|---|"]
    notes = []
    for p, code in zip(sel, codes):
        m = metrics(p)
        rows.append("| %s | %s | %s | %s | %s | %s | %s | %s | %s | %s | %s |" % (
            m["name"], m["le"], m["regs"], m["mult"], m["mem"], m["pins"], m["fmax"],
            m["setup"], m["hold"], m["power"], m["dyn"]))
        notes.append("- %s: compile exit %d; critical warnings: %s" % (
            p["name"], code, "; ".join("%s %s" % c for c in m["crit"]) or "none"))
        sof = QDIR / p["dir"] / "output_files" / (p["name"] + ".sof")
        if p["board"] and sof.exists() and not p["name"].startswith("ref_"):
            shutil.copy(sof, QDIR / "sof" / sof.name)     # reference builds are for comparison only
        print(rows[-1], flush=True)
    text = ["# Quartus results", "",
            "Generated by quartus/scripts/run_quartus.py. Device %s, Quartus Prime 20.1.1 Lite, 50 MHz constraint." % DEVICE,
            "Power: vectorless estimate of the Power Analyzer (default toggle rates), NOT a measurement.", ""]
    text += rows + ["", "Reports: quartus/<project>/output_files/<project>.fit.summary, .sta.rpt, .pow.summary", ""] + notes
    name = "results_summary.md" if len(sel) == len(PROJECTS) else "results_partial.md"
    RESULTS.mkdir(parents=True, exist_ok=True)
    (RESULTS / name).write_text("\n".join(text) + "\n")
    print("\n".join(notes))


if __name__ == "__main__":
    main()
