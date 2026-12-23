# GUI script for test core_parallel_q4_12. From the project root:  vsim -do sim/do/standard/core_parallel_q4_12.do
# To change a parameter, edit the -G option on the vsim line (for example -GDATA_W=8).
if {[file exists build/sim/lib/core_parallel_q4_12]} { vdel -lib build/sim/lib/core_parallel_q4_12 -all }
vlib build/sim/lib/core_parallel_q4_12
vlog -work build/sim/lib/core_parallel_q4_12 +incdir+tb +incdir+rtl/generated/standard/q4_12 +incdir+rtl/generated/standard/rom rtl/standard/mul_unit.v rtl/standard/adder_tree4.v rtl/standard/argmax3.v rtl/standard/coef_rom.v rtl/standard/class_score.v rtl/standard/controller.v rtl/standard/iris_svm_parallel.v rtl/standard/iris_svm_shared.v tb/standard/tb_iris_core.v
vsim -voptargs=+acc -lib build/sim/lib/core_parallel_q4_12 -GARCH=0 -GDATA_W=16 -GEXP_LAT=3 -GEXP_II=1 +VEC=tb/vectors/standard/vectors_q4_12.mem tb_iris_core
add wave -r /tb_iris_core/*
run -all
wave zoom full
