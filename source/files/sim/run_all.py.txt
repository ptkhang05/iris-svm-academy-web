"""Run every self-checking testbench with ModelSim/Questa and print a summary.

Usage (from the project root or anywhere):
    python sim/run_all.py                 # run all tests
    python sim/run_all.py core uart       # run tests whose name contains 'core' or 'uart'
    python sim/run_all.py --list          # list test names
    python sim/run_all.py --do-only       # only (re)write the GUI .do files

For every test it also writes sim/do/standard/<test>.do. To look at waveforms in the GUI:
    cd <project root>
    vsim -do sim/do/standard/<test>.do
Results: results/verification/results.txt (summary) and results/verification/logs/<test>.log (full transcript).

Simulator: the first 'vsim' found in PATH, or the folder given in the environment
variable SIM_BIN (for example C:/intelFPGA/20.1/modelsim_ase/win32aloem).
"""
import os
import re
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]   # project root (this file is in sim/)
os.chdir(ROOT)

CORE = ["rtl/standard/mul_unit.v", "rtl/standard/adder_tree4.v", "rtl/standard/argmax3.v",
        "rtl/standard/coef_rom.v", "rtl/standard/class_score.v", "rtl/standard/controller.v",
        "rtl/standard/iris_svm_parallel.v", "rtl/standard/iris_svm_shared.v"]
SYS = ["rtl/common/sync_2ff.v", "rtl/common/reset_sync.v", "rtl/common/key_press.v",
       "rtl/common/uart_rx.v", "rtl/common/uart_tx.v", "rtl/standard/frame_parser.v",
       "rtl/common/resp_sender.v", "rtl/common/infer_ctrl.v", "rtl/common/demo_rom.v",
       "rtl/common/bist_rom.v", "rtl/common/bist_ctrl.v", "rtl/common/bin2dec.v",
       "rtl/common/hex7seg.v"]
# RTL that was run on the board (reference/, read-only). Several module names
# (uart_rx, hex7seg, iris_svm_parallel...) are the same as ours, and one simulation
# cannot hold two modules with one name. So make_ref_copy() writes a copy to
# build/sim/ref_copy/ where only the module names get the prefix "ref_"; nothing else changes.
REF = "reference/iris_svm_de2i_150_last_run/rtl/"
REF_FILES = ("iris_svm_parallel.v", "iris_svm_shared4.v", "uart_rx.v", "uart_tx.v",
             "hex7seg.v", "de2_115_top.v", "de2i_150_top.v")
REF_MODULES = [f[:-2] for f in REF_FILES]
REF_RTL = ["build/sim/ref_copy/" + f for f in REF_FILES]


def make_ref_copy():
    out = ROOT / "build" / "sim" / "ref_copy"
    out.mkdir(parents=True, exist_ok=True)
    pat = re.compile(r"\b(%s)\b" % "|".join(REF_MODULES))
    for f in REF_FILES:
        text = (ROOT / REF / f).read_text()
        (out / f).write_text("// COPY of %s%s with module names prefixed ref_ (sim/run_all.py).\n" % (REF, f)
                             + pat.sub(r"ref_\1", text))
FMT_W = {"q4_4": 8, "q4_8": 12, "q4_12": 16}


def T(name, tb, rtl, fmt="q4_12", gen=None, plus=None, ref=None, grp="standard"):
    # grp: standard / optimized / board_tools -> include paths and the sim/do/<grp>/ folder
    return dict(name=name, tb=tb, rtl=rtl, fmt=fmt, gen=gen or {}, plus=plus or {}, ref=ref or [], grp=grp)


COMMON = [f for f in SYS if "/common/" in f]
OPT = ["rtl/optimized/frame_parser8.v", "rtl/optimized/diff_score.v", "rtl/optimized/decide3.v",
       "rtl/optimized/iris_svm_diff.v", "rtl/optimized/iris_svm_diff_shared.v", "rtl/optimized/de2i150_top_opt.v"]


def tb_file(name):
    """Testbenches live in tb/common, tb/standard, tb/optimized or tb/board_tools."""
    hits = sorted(Path("tb").glob("*/%s.v" % name))
    if len(hits) != 1:
        sys.exit("testbench %s: expected one file under tb/*/, found %s" % (name, hits))
    return hits[0].as_posix()


TESTS = [
    T("mul_unit_w16", "tb_mul_unit", ["rtl/standard/mul_unit.v"], gen={"DATA_W": 16}),
    T("mul_unit_w4_exhaustive", "tb_mul_unit", ["rtl/standard/mul_unit.v"], gen={"DATA_W": 4}),
    T("adder_tree4", "tb_adder_tree4", ["rtl/standard/adder_tree4.v"]),
    T("argmax3", "tb_argmax3", ["rtl/standard/argmax3.v"]),
]
for f, w in FMT_W.items():
    TESTS.append(T("coef_rom_" + f, "tb_coef_rom", ["rtl/standard/coef_rom.v"], fmt=f,
                   gen={"DATA_W": w}, plus={"COEF": "tb/vectors/standard/coef_%s.mem" % f}))
TESTS += [
    T("controller_overlap0", "tb_controller", ["rtl/standard/controller.v"], gen={"OVERLAP": 0}),
    T("controller_overlap1", "tb_controller", ["rtl/standard/controller.v"], gen={"OVERLAP": 1}),
]
for f, w in FMT_W.items():
    TESTS.append(T("core_parallel_" + f, "tb_iris_core", CORE, fmt=f,
                   gen={"ARCH": 0, "DATA_W": w, "EXP_LAT": 3, "EXP_II": 1},
                   plus={"VEC": "tb/vectors/standard/vectors_%s.mem" % f}))
    TESTS.append(T("core_shared_" + f, "tb_iris_core", CORE, fmt=f,
                   gen={"ARCH": 1, "OVERLAP": 1, "DATA_W": w, "EXP_LAT": 6, "EXP_II": 3},
                   plus={"VEC": "tb/vectors/standard/vectors_%s.mem" % f}))
TESTS.append(T("core_shared_overlap0_q4_12", "tb_iris_core", CORE,
               gen={"ARCH": 1, "OVERLAP": 0, "DATA_W": 16, "EXP_LAT": 6, "EXP_II": 4},
               plus={"VEC": "tb/vectors/standard/vectors_q4_12.mem"}))
TESTS += [
    T("sync_2ff", "tb_sync_2ff", ["rtl/common/sync_2ff.v"]),
    T("reset_sync", "tb_reset_sync", ["rtl/common/reset_sync.v"]),
    T("key_press", "tb_key_press", ["rtl/common/sync_2ff.v", "rtl/common/key_press.v"]),
    T("key_press_debounce", "tb_key_press", ["rtl/common/sync_2ff.v", "rtl/common/key_press.v"],
      gen={"DEBOUNCE": 20}),
    T("uart_tx", "tb_uart_tx", ["rtl/common/uart_tx.v"]),
    T("uart_rx", "tb_uart_rx", ["rtl/common/sync_2ff.v", "rtl/common/uart_rx.v"]),
    T("frame_parser", "tb_frame_parser", ["rtl/standard/frame_parser.v"]),
    T("resp_sender", "tb_resp_sender", ["rtl/common/resp_sender.v", "rtl/common/uart_tx.v"]),
    T("hex7seg", "tb_hex7seg", ["rtl/common/hex7seg.v"]),
    T("demo_rom", "tb_demo_rom", ["rtl/common/demo_rom.v"]),
    T("bist_rom", "tb_bist_rom", ["rtl/common/bist_rom.v"]),
    T("bist_ctrl", "tb_bist_ctrl", ["rtl/common/bist_ctrl.v"]),
    T("bin2dec", "tb_bin2dec", ["rtl/common/bin2dec.v"]),
    T("infer_ctrl", "tb_infer_ctrl", ["rtl/common/infer_ctrl.v"]),
    T("top_parallel", "tb_de2i150_top", CORE + SYS + ["rtl/standard/de2i150_top.v"],
      gen={"ARCH": 0, "EXP_LAT": 3}),
    T("top_shared", "tb_de2i150_top", CORE + SYS + ["rtl/standard/de2i150_top.v"],
      gen={"ARCH": 1, "EXP_LAT": 6}),
    T("board_io_test", "tb_board_io_test", SYS + ["rtl/board_tools/board_io_test.v"]),
    T("lockstep_ref_parallel", "tb_lockstep_ref", CORE + SYS + ["rtl/standard/de2i150_top.v"],
      gen={"ARCH": 0}, ref=REF_RTL),
    T("lockstep_ref_shared", "tb_lockstep_ref", CORE + SYS + ["rtl/standard/de2i150_top.v"],
      gen={"ARCH": 1}, ref=REF_RTL),
    # optimized design (rtl/optimized, data in rtl/generated/optimized)
    T("opt_core", "tb_iris_svm_diff", OPT[1:4], grp="optimized"),
    T("opt_top", "tb_de2i150_top_opt", COMMON + OPT, grp="optimized"),
    T("opt_shared_core", "tb_iris_svm_diff_shared", ["rtl/optimized/decide3.v", "rtl/optimized/iris_svm_diff_shared.v"],
      grp="optimized"),
    T("opt_shared_top", "tb_de2i150_top_opt", COMMON + OPT, gen={"ARCH": 1, "EXP_LAT": 5}, grp="optimized"),
    # the board test sequence at the real baud rate (a few minutes each)
    T("opt_sequence_parallel", "tb_opt_sequence", COMMON + OPT, gen={"ARCH": 0, "EXP_LAT": 3}, grp="optimized"),
    T("opt_sequence_shared", "tb_opt_sequence", COMMON + OPT, gen={"ARCH": 1, "EXP_LAT": 5}, grp="optimized"),
    # board diagnostics (not part of the SVM)
    T("gpio_scan", "tb_gpio_scan", ["rtl/common/sync_2ff.v", "rtl/common/reset_sync.v", "rtl/common/uart_tx.v",
                                    "rtl/board_tools/gpio_scan.v"], grp="board_tools"),
    T("pin_finder", "tb_pin_finder", ["rtl/common/sync_2ff.v", "rtl/common/reset_sync.v", "rtl/common/uart_tx.v",
                                      "rtl/board_tools/pin_finder.v"], grp="board_tools"),
]


def sim_bin():
    if os.environ.get("SIM_BIN"):
        return Path(os.environ["SIM_BIN"])
    found = shutil.which("vsim")
    if found:
        return Path(found).parent
    sys.exit("vsim not found: add ModelSim/Questa to PATH or set SIM_BIN")


def incdirs(t):
    if t["grp"] == "optimized":
        return ["+incdir+tb", "+incdir+rtl/generated/optimized/rom", "+incdir+rtl/generated/optimized"]
    return ["+incdir+tb", "+incdir+rtl/generated/standard/" + t["fmt"], "+incdir+rtl/generated/standard/rom"]


def vlog_args(t, lib):
    ref = ["+incdir+" + REF] + t["ref"] if t["ref"] else []
    return ["-work", lib] + incdirs(t) + ref + t["rtl"] + [tb_file(t["tb"])]


def vsim_args(t, lib):
    args = ["-lib", lib] + ["-G%s=%s" % kv for kv in t["gen"].items()]
    args += ["+%s=%s" % kv for kv in t["plus"].items()]
    return args + [t["tb"]]


def write_do(t):
    lib = "build/sim/lib/" + t["name"]
    lines = [
        "# GUI script for test %s. From the project root:  vsim -do sim/do/%s/%s.do" % (t["name"], t["grp"], t["name"]),
        "# To change a parameter, edit the -G option on the vsim line (for example -GDATA_W=8).",
        "if {[file exists %s]} { vdel -lib %s -all }" % (lib, lib),
        "vlib " + lib,
    ]
    if t["ref"]:
        lines += ["# build/sim/ref_copy/ is written by: python sim/run_all.py --do-only"]
    lines += [
        "vlog " + " ".join(vlog_args(t, lib)),
        "vsim -voptargs=+acc " + " ".join(vsim_args(t, lib)),
        "add wave -r /%s/*" % t["tb"],
        "run -all",
        "wave zoom full",
    ]
    out = ROOT / "sim" / "do" / t["grp"] / (t["name"] + ".do")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text("\n".join(lines) + "\n")


def run(t, binp):
    lib = "build/sim/lib/" + t["name"]
    if Path(lib).exists():
        shutil.rmtree(lib)
    Path("build/sim/lib").mkdir(parents=True, exist_ok=True)
    log = []
    r = subprocess.run([str(binp / "vlib"), lib], capture_output=True, text=True)
    r = subprocess.run([str(binp / "vlog")] + vlog_args(t, lib), capture_output=True, text=True)
    log.append(r.stdout + r.stderr)
    if r.returncode != 0:
        return "COMPILE_ERROR", "".join(log)
    r = subprocess.run([str(binp / "vsim"), "-c"] + vsim_args(t, lib) + ["-do", "run -all; quit -f"],
                       capture_output=True, text=True)
    log.append(r.stdout + r.stderr)
    text = "".join(log)
    m = re.search(r"^# (PASS|FAIL): .*$", text, re.M)
    if not m:
        return "NO_VERDICT", text
    return m.group(0)[2:], text


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if "--list" in sys.argv:
        for t in TESTS:
            print(t["name"])
        return
    selected = [t for t in TESTS if not args or any(a in t["name"] for a in args)]
    make_ref_copy()
    for t in selected:
        write_do(t)
    if "--do-only" in sys.argv:
        print("wrote %d .do files in sim/do" % len(selected))
        return
    binp = sim_bin()
    (ROOT / "results" / "verification" / "logs").mkdir(parents=True, exist_ok=True)
    rows, n_fail = [], 0
    # every test has its own library, so four can run at a time; the longest start first
    order = sorted(selected, key=lambda t: not t["name"].startswith("opt_sequence"))
    pool = ThreadPoolExecutor(max_workers=4)
    jobs = {t["name"]: pool.submit(run, t, binp) for t in order}
    for t in selected:
        verdict, text = jobs[t["name"]].result()
        (ROOT / "results" / "verification" / "logs" / (t["name"] + ".log")).write_text(text)
        info = re.search(r"^# INFO: (.*)$", text, re.M)
        ok = verdict.startswith("PASS")
        n_fail += 0 if ok else 1
        line = "%-30s %s%s" % (t["name"], verdict, ("   [" + info.group(1) + "]") if info else "")
        print(line, flush=True)
        rows.append(line)
    summary = "%d tests, %d passed, %d failed" % (len(selected), len(selected) - n_fail, n_fail)
    print(summary)
    if not args:
        (ROOT / "results" / "verification" / "results.txt").write_text("\n".join(rows + [summary]) + "\n")
    sys.exit(1 if n_fail else 0)


if __name__ == "__main__":
    main()
