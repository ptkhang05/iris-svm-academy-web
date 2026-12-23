// tb_iris_core: self-checking testbench for BOTH SVM cores.
// Requirement: FR-01..FR-09, NFR-01 (100 % score and label match), NFR-02/03 (latency, II).
//
// Expected results come from the integer reference model in model/standard/gen_data.py
// (tb/vectors/standard/vectors_<fmt>.mem: 150 Iris samples, 16 directed edge vectors, 84 random).
// The file is read with $fopen/$fscanf (L6.17, L6.20).
//
// Timing convention: inputs change at the falling edge; the monitor samples at the
// rising edge, before the registers update. A sample is "accepted in cycle c" when
// valid_in && ready_in at the end of cycle c; latency = cycle of valid_out - c.
//
// Tests
//   T1 reset: no valid_out, ready_in low during reset
//   T2 stream: valid_in always high, all vectors back to back, measures latency and II
//   T3 random valid_in gaps (valid stays high until accepted), all vectors again
//   T4 reset in the middle of a stream: nothing leaks out afterwards
//   T5 recovery: 20 more vectors after that reset
//   T6 idle: no valid_out without input
`timescale 1ns/1ps
module tb_iris_core;
    parameter ARCH    = 0;                 // 0 parallel, 1 shared
    parameter OVERLAP = 1;                 // shared only
    parameter DATA_W  = 16;
    parameter ACC_W   = 2*DATA_W + 4;
    parameter NVEC    = 250;
    parameter EXP_LAT = 3;                 // expected latency (cycles)
    parameter EXP_II  = 1;                 // expected minimum initiation interval

    reg clk = 1'b0, rst_n = 1'b0, valid_in = 1'b0;
    reg  signed [DATA_W-1:0] x0 = 0, x1 = 0, x2 = 0, x3 = 0;
    wire ready_in, valid_out;
    wire [1:0] pred_class;
    wire signed [ACC_W-1:0] score0, score1, score2;

    `include "tb_util.vh"

    generate
        if (ARCH == 0) begin : g_par
            iris_svm_parallel #(.DATA_W(DATA_W), .ACC_W(ACC_W)) dut (
                .clk(clk), .rst_n(rst_n), .valid_in(valid_in), .ready_in(ready_in),
                .x0(x0), .x1(x1), .x2(x2), .x3(x3),
                .valid_out(valid_out), .pred_class(pred_class),
                .score0(score0), .score1(score1), .score2(score2));
        end else begin : g_sh
            iris_svm_shared #(.DATA_W(DATA_W), .ACC_W(ACC_W), .OVERLAP(OVERLAP)) dut (
                .clk(clk), .rst_n(rst_n), .valid_in(valid_in), .ready_in(ready_in),
                .x0(x0), .x1(x1), .x2(x2), .x3(x3),
                .valid_out(valid_out), .pred_class(pred_class),
                .score0(score0), .score1(score1), .score2(score2));
        end
    endgenerate

    always #10 clk = ~clk;

    // ---------------- expected values ----------------
    reg signed [DATA_W-1:0] vx0 [0:NVEC-1], vx1 [0:NVEC-1], vx2 [0:NVEC-1], vx3 [0:NVEC-1];
    reg signed [ACC_W-1:0]  vs0 [0:NVEC-1], vs1 [0:NVEC-1], vs2 [0:NVEC-1];
    reg        [1:0]        vcl [0:NVEC-1];

    // ---------------- scoreboard (FIFO of accepted samples) ----------------
    integer fifo_idx [0:1023];
    integer fifo_cyc [0:1023];
    integer head, tail;
    integer cyc;                 // cycle counter
    integer cur;                 // index of the vector on the inputs
    reg     accepted;            // set by the monitor, read by the driver
    integer last_acc, min_ii, max_ii, lat_min, lat_max, n_out;
    reg     sb_on;

    reg signed [ACC_W-1:0] e0, e1, e2;
    reg        [1:0]       ec;
    integer k;

    always @(posedge clk) begin
        cyc = cyc + 1;
        if (!rst_n) begin
            head = 0; tail = 0;
        end else begin
            if (valid_in && ready_in) begin
                fifo_idx[tail % 1024] = cur;
                fifo_cyc[tail % 1024] = cyc;
                tail = tail + 1;
                accepted = 1'b1;
                if (last_acc >= 0 && sb_on) begin
                    if (cyc - last_acc < min_ii) min_ii = cyc - last_acc;
                    if (cyc - last_acc > max_ii) max_ii = cyc - last_acc;
                end
                last_acc = cyc;
            end
            if (valid_out) begin
                if (head == tail) begin
                    check(1, 0, "valid_out with no sample in flight");
                end else begin
                    k = fifo_idx[head % 1024];
                    e0 = vs0[k]; e1 = vs1[k]; e2 = vs2[k]; ec = vcl[k];
                    check(score0, e0, "score0");
                    check(score1, e1, "score1");
                    check(score2, e2, "score2");
                    check(pred_class, ec, "pred_class");
                    if (cyc - fifo_cyc[head % 1024] < lat_min) lat_min = cyc - fifo_cyc[head % 1024];
                    if (cyc - fifo_cyc[head % 1024] > lat_max) lat_max = cyc - fifo_cyc[head % 1024];
                    head = head + 1;
                    n_out = n_out + 1;
                end
            end
        end
    end

    // Present vectors first..last. mode 0: valid always high; mode 1: random gaps.
    task stream;
        input integer first, last, mode;
        begin
            cur = first;
            accepted = 1'b0;
            while (cur <= last) begin
                @(negedge clk);
                if (accepted) begin
                    accepted = 1'b0;
                    cur = cur + 1;
                end
                if (cur <= last) begin
                    x0 = vx0[cur]; x1 = vx1[cur]; x2 = vx2[cur]; x3 = vx3[cur];
                    // once valid is high it stays high until the sample is taken
                    if (mode == 0 || valid_in)
                        valid_in = 1'b1;
                    else
                        valid_in = $random;
                end else begin
                    valid_in = 1'b0;
                end
            end
            valid_in = 1'b0;
        end
    endtask

    task drain;
        begin
            repeat (EXP_LAT + 10) @(negedge clk);
            check(head == tail, 1, "every accepted sample produced an output");
        end
    endtask

    reg [8*200:1] path;
    integer fd, rc, n, n_expected;
    reg [3:0] tmp;
    initial begin
        if (!$value$plusargs("VEC=%s", path))
            path = "tb/vectors/standard/vectors_q4_12.mem";
        fd = $fopen(path, "r");
        if (fd == 0) begin
            $display("FAIL: cannot open %0s", path);
            $finish;
        end
        for (n = 0; n < NVEC; n = n + 1) begin
            rc = $fscanf(fd, "%h %h %h %h %h %h %h %h\n",
                         vx0[n], vx1[n], vx2[n], vx3[n], vs0[n], vs1[n], vs2[n], tmp);
            vcl[n] = tmp[1:0];
            if (rc != 8) begin
                $display("FAIL: bad line %0d in %0s", n, path);
                $finish;
            end
        end
        $fclose(fd);

        cyc = 0; head = 0; tail = 0; cur = 0; accepted = 0; n_out = 0;
        last_acc = -1; min_ii = 1000; max_ii = -1; lat_min = 1000; lat_max = -1;
        sb_on = 1'b0;

        // T1 reset
        valid_in = 1'b1; x0 = vx0[0]; x1 = vx1[0]; x2 = vx2[0]; x3 = vx3[0];
        repeat (3) @(negedge clk);
        check(valid_out, 0, "T1 valid_out in reset");
        check(ready_in, 0, "T1 ready_in in reset");
        valid_in = 1'b0;
        rst_n = 1'b1;
        repeat (5) @(negedge clk);
        check(n_out, 0, "T1 nothing after reset");

        // T2 back-to-back stream
        sb_on = 1'b1;
        stream(0, NVEC-1, 0);
        drain;
        check(min_ii, EXP_II, "T2 minimum II");
        check(max_ii, EXP_II, "T2 II constant while valid is high");
        check(lat_min, EXP_LAT, "T2 latency min");
        check(lat_max, EXP_LAT, "T2 latency max");
        sb_on = 1'b0;

        // T3 random gaps
        last_acc = -1;
        stream(0, NVEC-1, 1);
        drain;

        // T4 reset in the middle of a stream
        fork
            stream(0, 40, 0);
            begin
                repeat (20) @(negedge clk);
                rst_n = 1'b0;
                @(negedge clk);
                rst_n = 1'b1;
            end
        join
        n = n_out;
        repeat (EXP_LAT + 10) @(negedge clk);
        drain;

        // T5 recovery
        stream(100, 119, 0);
        drain;

        // T6 idle
        n = n_out;
        repeat (20) @(negedge clk);
        check(n_out, n, "T6 no output without input");

        n_expected = 2*NVEC;
        check(n_out > n_expected, 1, "enough outputs checked");
        $display("INFO: ARCH=%0d OVERLAP=%0d DATA_W=%0d outputs=%0d latency=%0d II=%0d",
                 ARCH, OVERLAP, DATA_W, n_out, lat_min, min_ii);
        report("tb_iris_core");
        $finish;
    end
endmodule
