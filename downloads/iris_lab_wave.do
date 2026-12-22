# Run from the Iris repository root. Teaching macro; upstream RTL is unchanged.
quietly catch {quit -sim}
set lib build/sim/lib/iris_lab_wave
file mkdir build/sim/lib
if {[file exists $lib]} {vdel -lib $lib -all}
vlib $lib
vlog -work $lib +incdir+tb +incdir+rtl/generated/standard/q4_12 +incdir+rtl/generated/standard/rom rtl/standard/mul_unit.v rtl/standard/adder_tree4.v rtl/standard/argmax3.v rtl/standard/coef_rom.v rtl/standard/class_score.v rtl/standard/controller.v rtl/standard/iris_svm_parallel.v rtl/standard/iris_svm_shared.v tb/standard/tb_iris_core.v
vsim -onfinish stop -voptargs=+acc -lib $lib -GARCH=0 -GDATA_W=16 -GEXP_LAT=3 -GEXP_II=1 +VEC=tb/vectors/standard/vectors_q4_12.mem tb_iris_core
view wave
add wave -label clk /tb_iris_core/clk
add wave -label reset_n /tb_iris_core/rst_n
add wave -label valid_in /tb_iris_core/valid_in
add wave -label ready_in /tb_iris_core/ready_in
add wave -label valid_out /tb_iris_core/valid_out
add wave -label class -unsigned /tb_iris_core/pred_class
add wave -label score0 -decimal /tb_iris_core/score0
add wave -label score1 -decimal /tb_iris_core/score1
add wave -label score2 -decimal /tb_iris_core/score2
configure wave -namecolwidth 170 -valuecolwidth 110 -timelineunits ns
run -all
wave zoom range 0ns 400ns
echo "Iris Lab: PASS should appear above; core Parallel latency 3 cycles, II 1."
