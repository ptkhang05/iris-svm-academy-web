// tb_de2i150_top: system test of de2i150_top through its board pins only
// (KEY, SW, UART, LED, HEX), like a person and a PC would use the board.
// Requirement: FR-10..FR-15, NFR-02/03.
// Ownership: Phong (Phong took over the top-level testbench / scoreboard work
// originally assigned to Khang, decision of 2026-12-15). This is the official top testbench.
//
// UART runs at 3.125 Mbaud (16 cycles per bit) to keep the run short. The real
// 115200 baud path is covered by tb_uart_rx / tb_uart_tx.
//
//   T1 reset: dashes, counters 0, architecture LED
//   T2 stand-alone mode, all 8 ROM samples: SW[3:1] selects, KEY[1] runs
//   T3 PC mode: 166 frames (150 Iris + 16 directed), every answer checked
//   T4 bad checksum: no answer, error LED; next good frame clears it
//   T5 partial frame + timeout, then a good frame
//   T6 KEY[1] ignored in PC mode
//   T7 frame sent in stand-alone mode is dropped (no late answer in PC mode)
//   T8 self-test, 150 samples: "P142", LEDR=150, latency display "L-03"/"L-06"
//   T9 self-test, 30 test samples: "P027", LEDR=30; KEY[1] while running ignored
//   T10 back to PC mode: last result and counter kept, frames work again
//   T11 KEY[0] reset during a self-test
`timescale 1ns/1ps
module tb_de2i150_top;
    parameter ARCH    = 0;
    parameter EXP_LAT = 3;
    localparam CPB     = 16;
    localparam TIMEOUT = 2000;
    localparam DEB     = 4;

    reg        clk = 1'b0;
    reg  [1:0] KEY = 2'b10;                 // KEY[0] pressed = reset
    reg  [5:0] SW  = 6'd0;
    reg        rxd = 1'b1;
    wire       txd;
    wire [7:0] LEDR, LEDG;
    wire [6:0] HEX0, HEX1, HEX2, HEX3;

    `include "tb_util.vh"

    de2i150_top #(.ARCH(ARCH), .CLK_FREQ(50_000_000), .BAUD(50_000_000 / CPB),
                  .RX_TIMEOUT(TIMEOUT), .DEBOUNCE(DEB)) dut (
        .CLOCK_50(clk), .KEY(KEY), .SW(SW), .UART_RXD(rxd), .UART_TXD(txd),
        .LEDG(LEDG), .LEDR(LEDR), .HEX0(HEX0), .HEX1(HEX1), .HEX2(HEX2), .HEX3(HEX3)
    );

    always #10 clk = ~clk;

    // ---------- 7-segment expectations, built from segment letters ----------
    localparam [4:0] DASH = 16, P = 17, L = 18, BLANK = 31, C = 12, E = 14;
    function [6:0] seg;
        input [4:0] code;
        reg [8*7:1] l;
        integer i;
        reg [7:0] ch;
        begin
            case (code)
                0: l = "abcdef";   1: l = "bc";      2: l = "abdeg";   3: l = "abcdg";
                4: l = "bcfg";     5: l = "acdfg";   6: l = "acdefg";  7: l = "abc";
                8: l = "abcdefg";  9: l = "abcdfg";  10: l = "abcefg"; 11: l = "cdefg";
                12: l = "adef";    13: l = "bcdeg";  14: l = "adefg";  15: l = "aefg";
                16: l = "g";       17: l = "abefg";  18: l = "def";
                default: l = "";
            endcase
            seg = 7'b1111111;
            for (i = 0; i < 7; i = i + 1) begin
                ch = l[i*8+1 +: 8];
                if (ch >= "a" && ch <= "g") seg[ch - "a"] = 1'b0;
            end
        end
    endfunction

    // ---------- data ----------
    reg [15:0] dx [0:7][0:3];
    integer dpred [0:7];
    reg [15:0] ux [0:165][0:3];
    integer ucls [0:165];
    integer blab [0:149], bgold [0:149], bmap [0:29];

    // ---------- UART helpers (PC side) ----------
    task pc_send;
        input [7:0] v;
        integer b;
        begin
            rxd = 1'b0; repeat (CPB) @(posedge clk);
            for (b = 0; b < 8; b = b + 1) begin rxd = v[b]; repeat (CPB) @(posedge clk); end
            rxd = 1'b1; repeat (CPB) @(posedge clk);
        end
    endtask

    task pc_recv;
        output [7:0] v;
        output       ok;
        integer b, t;
        begin
            t = 0; ok = 1'b0; v = 8'h00;
            while (txd === 1'b1 && t < 3000) begin @(posedge clk); t = t + 1; end
            if (t < 3000) begin
                ok = 1'b1;
                repeat (CPB/2) @(posedge clk);
                for (b = 0; b < 8; b = b + 1) begin repeat (CPB) @(posedge clk); v[b] = txd; end
                repeat (CPB) @(posedge clk);
            end
        end
    endtask

    reg [7:0] chk;
    task pc_frame;
        input [15:0] a, b, c, d;
        input        corrupt;
        begin
            chk = a[15:8] ^ a[7:0] ^ b[15:8] ^ b[7:0] ^ c[15:8] ^ c[7:0] ^ d[15:8] ^ d[7:0];
            pc_send(8'hAA);
            pc_send(a[15:8]); pc_send(a[7:0]); pc_send(b[15:8]); pc_send(b[7:0]);
            pc_send(c[15:8]); pc_send(c[7:0]); pc_send(d[15:8]); pc_send(d[7:0]);
            pc_send(corrupt ? ~chk : chk);
        end
    endtask

    // White-box scoreboard: the 4 features the core really accepted (valid_in && ready_in).
    // Through the pins only the class is visible, and a wrong feature can still give
    // the right class (the reference testbench missed exactly that bug).
    reg [63:0] accepted;
    integer    n_acc;
    initial n_acc = 0;
    always @(posedge clk)
        if (dut.core_valid && dut.core_ready) begin
            accepted <= {dut.cx0, dut.cx1, dut.cx2, dut.cx3};
            n_acc     = n_acc + 1;
        end

    reg [7:0] r0, r1, r2, r3;
    reg       g0, g1, g2, g3;
    integer   cnt;
    task pc_query;                            // send frame n and check the answer
        input integer n;
        begin
            cnt = LEDR;
            pc_frame(ux[n][0], ux[n][1], ux[n][2], ux[n][3], 1'b0);
            pc_recv(r0, g0); pc_recv(r1, g1); pc_recv(r2, g2); pc_recv(r3, g3);
            check(g0 & g1 & g2 & g3, 1, "PC got 4 bytes");
            check(r0, 8'h55, "answer header");
            check(r1, ucls[n], "answer class");
            check(r2, EXP_LAT, "answer latency");
            check(r3, r1 ^ r2, "answer checksum");
            repeat (4) @(negedge clk);
            check(HEX3, seg(BLANK), "HEX3 blank");
            check(HEX2, seg(C), "HEX2 C");
            check(HEX1, seg(DASH), "HEX1 dash");
            check(HEX0, seg(ucls[n]), "HEX0 shows PC result");
            check(accepted, {ux[n][0], ux[n][1], ux[n][2], ux[n][3]}, "core got the frame features");
            check(LEDG[2:0], 3'b001 << ucls[n], "LEDG one-hot");
            check(LEDR, (cnt + 1) % 256, "counter +1");
        end
    endtask

    task press_key1;
        begin
            #3 KEY[1] = 1'b0; repeat (DEB + 10) @(posedge clk);
            #3 KEY[1] = 1'b1; repeat (DEB + 30) @(posedge clk);
            @(negedge clk);
        end
    endtask

    task wait_bist;
        integer t;
        begin
            t = 0;
            while (!LEDG[3] && t < 50000) begin @(negedge clk); t = t + 1; end
            check(t < 50000, 1, "self-test finishes");
            repeat (5) @(negedge clk);
        end
    endtask

    integer fd, rc, n, s, i, iris, lab, prd, a, gol, exp150, exp30, last30;
    reg [35:0] sc0, sc1, sc2;
    reg [3:0]  tmp;
    reg [15:0] t0, t1, t2, t3;
    initial begin
        // stand-alone ROM expectations
        fd = $fopen("tb/vectors/standard/demo_rom.mem", "r");
        for (n = 0; n < 8; n = n + 1) begin
            rc = $fscanf(fd, "%d %d %h %h %h %h %d %d\n", s, iris, dx[n][0], dx[n][1], dx[n][2], dx[n][3], lab, prd);
            dpred[n] = prd;
        end
        $fclose(fd);
        // PC vectors (Q4.12)
        fd = $fopen("tb/vectors/standard/vectors_q4_12.mem", "r");
        for (n = 0; n < 166; n = n + 1) begin
            rc = $fscanf(fd, "%h %h %h %h %h %h %h %h\n", ux[n][0], ux[n][1], ux[n][2], ux[n][3], sc0, sc1, sc2, tmp);
            ucls[n] = tmp;
        end
        $fclose(fd);
        // self-test expectations
        fd = $fopen("tb/vectors/standard/bist_rom.mem", "r");
        exp150 = 0;
        for (n = 0; n < 150; n = n + 1) begin
            rc = $fscanf(fd, "%d %h %h %h %h %d %d\n", a, t0, t1, t2, t3, lab, gol);
            blab[a] = lab; bgold[a] = gol;
            if (lab == gol) exp150 = exp150 + 1;
        end
        $fclose(fd);
        fd = $fopen("tb/vectors/standard/bist_map.mem", "r");
        exp30 = 0;
        for (n = 0; n < 30; n = n + 1) begin
            rc = $fscanf(fd, "%d\n", bmap[n]);
            if (blab[bmap[n]] == bgold[bmap[n]]) exp30 = exp30 + 1;
        end
        $fclose(fd);
        last30 = bgold[bmap[29]];

        // T1 reset
        repeat (5) @(negedge clk);
        KEY[0] = 1'b1;
        repeat (5) @(negedge clk);
        check(HEX3, seg(BLANK), "T1 HEX3 blank");
        check(HEX2, seg(DASH), "T1 HEX2 dash");
        check(HEX1, seg(DASH), "T1 HEX1 dash");
        check(HEX0, seg(DASH), "T1 HEX0 dash");
        check(LEDR, 0, "T1 counter 0");
        check(LEDG[4], (ARCH != 0), "T1 architecture LED");
        check(LEDG[3], 0, "T1 no result");
        check(LEDG[5], 0, "T1 PC mode");
        check(LEDG[7], 0, "T1 no checksum error");

        // T2 stand-alone mode, every ROM sample
        SW[0] = 1'b1;
        for (s = 0; s < 8; s = s + 1) begin
            SW[3:1] = s;
            repeat (5) @(negedge clk);
            check(LEDG[5], 1, "T2 stand-alone LED");
            press_key1;
            check(HEX2, seg(C), "T2 HEX2 C");
            check(HEX1, seg(DASH), "T2 HEX1 dash");
            check(HEX0, seg(dpred[s]), "T2 HEX0 prediction");
            check(accepted, {dx[s][0], dx[s][1], dx[s][2], dx[s][3]}, "T2 core got the ROM features");
            check(LEDG[2:0], 3'b001 << dpred[s], "T2 LEDG one-hot");
            check(LEDG[3], 1, "T2 result shown");
            check(LEDR, s + 1, "T2 counter");
        end

        // T3 PC mode
        SW = 6'd0;
        repeat (5) @(negedge clk);
        check(LEDG[5], 0, "T3 PC mode LED");
        for (n = 0; n < 166; n = n + 1)
            pc_query(n);

        // T4 bad checksum
        cnt = LEDR;
        pc_frame(ux[0][0], ux[0][1], ux[0][2], ux[0][3], 1'b1);
        pc_recv(r0, g0);
        check(g0, 0, "T4 no answer to a bad frame");
        check(LEDG[7], 1, "T4 error LED");
        check(LEDR, cnt, "T4 no inference");
        pc_query(60);
        check(LEDG[7], 0, "T4 error LED cleared");

        // T5 partial frame, timeout, good frame
        pc_send(8'hAA); pc_send(8'h12); pc_send(8'h34);
        repeat (TIMEOUT + 50) @(negedge clk);
        pc_query(120);

        // T6 KEY[1] in PC mode
        cnt = LEDR;
        press_key1;
        check(LEDR, cnt, "T6 KEY ignored in PC mode");

        // T7 frame in stand-alone mode: dropped, no late answer after switching back
        SW[0] = 1'b1;
        repeat (5) @(negedge clk);
        cnt = LEDR;
        pc_frame(ux[100][0], ux[100][1], ux[100][2], ux[100][3], 1'b0);
        pc_recv(r0, g0);
        check(g0, 0, "T7 no answer in stand-alone mode");
        SW[0] = 1'b0;
        repeat (5) @(negedge clk);
        pc_recv(r0, g0);
        check(g0, 0, "T7 no late answer in PC mode");
        check(LEDR, cnt, "T7 no inference");

        // T8 self-test, 150 samples
        SW = 6'b010000;
        repeat (5) @(negedge clk);
        check(HEX3, seg(DASH), "T8 dashes before run");
        check(HEX0, seg(DASH), "T8 dashes before run");
        check(LEDR, 0, "T8 LEDR = samples evaluated");
        check(LEDG[5], 1, "T8 mode LED");
        check(LEDG[6], 0, "T8 subset LED off");
        press_key1;
        check(LEDG[2], 1, "T8 running LED");
        wait_bist;
        check(HEX3, seg(P), "T8 HEX3 P");
        check(HEX2, seg(exp150 / 100), "T8 hundreds");
        check(HEX1, seg((exp150 / 10) % 10), "T8 tens");
        check(HEX0, seg(exp150 % 10), "T8 ones");
        check(LEDR, 150, "T8 150 evaluated");
        check(accepted, {t0, t1, t2, t3}, "T8 last self-test sample = Iris#149");
        check(LEDG[0], 1, "T8 pass LED");
        check(LEDG[1], 0, "T8 fail LED");
        check(LEDG[2], 0, "T8 not running");
        SW[3] = 1'b1;
        repeat (5) @(negedge clk);
        check(HEX3, seg(L), "T8 HEX3 L");
        check(HEX2, seg(DASH), "T8 HEX2 dash");
        check(HEX1, seg(0), "T8 HEX1 0");
        check(HEX0, seg(EXP_LAT), "T8 latency digit");
        SW[3] = 1'b0;

        // T9 self-test, 30 test samples; KEY[1] while running is ignored
        SW[5] = 1'b1;
        repeat (5) @(negedge clk);
        check(LEDG[6], 1, "T9 subset LED");
        press_key1;
        press_key1;                           // second press during the sweep
        wait_bist;
        check(HEX3, seg(P), "T9 HEX3 P");
        check(HEX2, seg(exp30 / 100), "T9 hundreds");
        check(HEX1, seg((exp30 / 10) % 10), "T9 tens");
        check(HEX0, seg(exp30 % 10), "T9 ones");
        check(LEDR, 30, "T9 30 evaluated");
        repeat (300) @(negedge clk);
        check(LEDG[2], 0, "T9 no second sweep");

        // T10 back to PC mode: counter of ROM/UART inferences kept
        SW = 6'd0;
        repeat (5) @(negedge clk);
        check(LEDR, cnt, "T10 counter kept");
        check(HEX0, seg(last30), "T10 HEX0 = last class computed by the core");
        pc_query(149);

        // T11 reset during a self-test
        SW = 6'b010000;
        repeat (5) @(negedge clk);
        press_key1;
        repeat (100) @(negedge clk);
        #3 KEY[0] = 1'b0; repeat (3) @(negedge clk); KEY[0] = 1'b1;
        repeat (5) @(negedge clk);
        check(HEX3, seg(DASH), "T11 dashes after reset");
        check(LEDR, 0, "T11 count cleared");
        check(LEDG[2], 0, "T11 not running");
        SW = 6'd0;
        repeat (5) @(negedge clk);
        check(HEX0, seg(DASH), "T11 no result after reset");
        pc_query(7);

        report("tb_de2i150_top");
        $finish;
    end
endmodule
