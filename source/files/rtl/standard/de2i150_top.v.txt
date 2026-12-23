// de2i150_top: Iris SVM classifier on the Terasic DE2i-150 (EP4CGX150DF31C7).
// Requirement: FR-10..FR-15, NFR-04..NFR-06.
//
// The board interface (pins, switches, keys, LEDs, 7-segment digits, UART frames)
// is the same as the build that was run on the board on 2026-12-15
// (reference/iris_svm_de2i_150_last_run), so the same wiring, PC program and test
// procedure apply. Inside, the design keeps the project's module split and coding rules.
//
// Controls:
//   KEY[0]   reset (hold to reset)
//   KEY[1]   run: one ROM sample (stand-alone mode) or one self-test sweep (BIST mode)
//   SW[4]=0, SW[0]=0   PC mode: frames from the PC over UART (115200 8N1)
//   SW[4]=0, SW[0]=1   stand-alone mode: SW[3:1] selects one of 8 ROM samples
//   SW[4]=1            self-test (BIST): SW[5]=0 all 150 samples, SW[5]=1 the 30 test
//                      samples; after a sweep, SW[3]=1 shows the core latency
// Displays (HEX3..HEX0):
//   PC / stand-alone:  " C-k" after a result (k = class 0/1/2), " ---" before
//   self-test:         "P142" (all answers equal to the integer model, 142 correct),
//                      "E..." if any answer differed, "L-03"/"L-06" latency, "----" before
// LEDs (on = 1):
//   LEDG[2:0] class one-hot (PC/stand-alone) | pass, fail, running (self-test)
//   LEDG[3]   result shown                    | sweep finished
//   LEDG[4]   architecture: 0 parallel, 1 shared
//   LEDG[5]   stand-alone or self-test mode
//   LEDG[6]   toggles on every received UART byte | 30-sample subset (self-test)
//   LEDG[7]   last PC frame had a bad checksum
//   LEDR[7:0] finished ROM/UART inferences (wraps) | samples evaluated (self-test)
//
// ARCH selects the core at compile time (generate, L8.13-17), so the two
// architectures are two separate .sof files built from the same source.
module de2i150_top #(
    parameter ARCH       = 0,            // 0: iris_svm_parallel, 1: iris_svm_shared
    parameter OVERLAP    = 1,            // shared core only
    parameter CLK_FREQ   = 50_000_000,
    parameter BAUD       = 115_200,
    parameter RX_TIMEOUT = 1_000_000,    // 20 ms without a byte drops a partial frame
    parameter DEBOUNCE   = 500_000       // KEY[1] filter, 10 ms
) (
    input  wire       CLOCK_50,
    input  wire [1:0] KEY,
    input  wire [5:0] SW,
    input  wire       UART_RXD,
    output wire       UART_TXD,
    output wire [7:0] LEDG,
    output wire [7:0] LEDR,
    output wire [6:0] HEX0,
    output wire [6:0] HEX1,
    output wire [6:0] HEX2,
    output wire [6:0] HEX3
);

    localparam DATA_W = 16;                  // board path uses Q4.12 (UART frame is 16-bit)
    localparam ACC_W  = 2*DATA_W + 4;

    // ---------------- reset and inputs ----------------
    wire rst_n;
    reset_sync u_rst (.clk(CLOCK_50), .rst_n_async(KEY[0]), .rst_n_sync(rst_n));

    wire [5:0] sw_s;
    sync_2ff #(.WIDTH(6)) u_sw (.clk(CLOCK_50), .rst_n(rst_n), .d_async(SW), .q(sw_s));

    wire       bist_mode = sw_s[4];
    wire       rom_mode  = !bist_mode && sw_s[0];
    wire       pc_mode   = !bist_mode && !sw_s[0];
    wire [2:0] rom_idx   = sw_s[3:1];
    wire       show_lat  = sw_s[3];
    wire       test30    = sw_s[5];

    wire key1_press;
    key_press #(.DEBOUNCE(DEBOUNCE)) u_key1 (
        .clk(CLOCK_50), .rst_n(rst_n), .key_n_async(KEY[1]), .press(key1_press)
    );

    // ---------------- stand-alone ROM ----------------
    wire signed [15:0] rom_x0, rom_x1, rom_x2, rom_x3;
    wire        [1:0]  rom_label;                     // not displayed; kept for debug
    demo_rom u_rom (
        .idx(rom_idx), .x0(rom_x0), .x1(rom_x1), .x2(rom_x2), .x3(rom_x3), .label(rom_label)
    );

    // ---------------- UART receive path ----------------
    wire [7:0] rx_byte;
    wire       rx_valid, rx_ferr;
    uart_rx #(.CLK_FREQ(CLK_FREQ), .BAUD(BAUD)) u_rx (
        .clk(CLOCK_50), .rst_n(rst_n), .rx_async(UART_RXD),
        .data(rx_byte), .valid(rx_valid), .frame_err(rx_ferr)
    );

    wire               frame_valid, chk_err;
    wire signed [15:0] ux0, ux1, ux2, ux3;
    frame_parser #(.TIMEOUT_CYCLES(RX_TIMEOUT)) u_parser (
        .clk(CLOCK_50), .rst_n(rst_n), .byte_in(rx_byte), .byte_valid(rx_valid),
        .frame_valid(frame_valid), .chk_err(chk_err),
        .x0(ux0), .x1(ux1), .x2(ux2), .x3(ux3)
    );

    // ---------------- self-test ----------------
    wire [7:0]         bist_pos, bist_correct, bist_count, bist_lat;
    wire               bist_sub30, bist_go, bist_running, bist_finished, bist_mismatch;
    wire signed [15:0] bx0, bx1, bx2, bx3;
    wire [1:0]         b_label, b_gold;
    wire               bist_done;
    wire [1:0]         res_class;
    wire [7:0]         res_lat;

    bist_rom u_brom (
        .clk(CLOCK_50), .pos(bist_pos), .test30(bist_sub30),
        .x0(bx0), .x1(bx1), .x2(bx2), .x3(bx3), .label(b_label), .gold(b_gold)
    );

    bist_ctrl u_bist (
        .clk(CLOCK_50), .rst_n(rst_n),
        .start(key1_press & bist_mode), .test30(test30),
        .pos(bist_pos), .sub30(bist_sub30), .rom_label(b_label), .rom_gold(b_gold),
        .go(bist_go), .done(bist_done), .done_class(res_class), .done_lat(res_lat),
        .running(bist_running), .finished(bist_finished), .mismatch(bist_mismatch),
        .correct(bist_correct), .count(bist_count), .lat(bist_lat)
    );

    // ---------------- request control ----------------
    wire               core_valid, core_ready, core_valid_out;
    wire signed [15:0] cx0, cx1, cx2, cx3;
    wire        [1:0]  core_class;
    wire signed [ACC_W-1:0] core_s0, core_s1, core_s2;   // kept for SignalTap / debug

    wire       has_result, send_resp, sender_busy;
    wire [7:0] infer_cnt;

    // Frames that arrive outside PC mode are dropped (no late answer to the PC).
    infer_ctrl u_ctrl (
        .clk(CLOCK_50), .rst_n(rst_n),
        .demo_go(key1_press & rom_mode),
        .demo_x0(rom_x0), .demo_x1(rom_x1), .demo_x2(rom_x2), .demo_x3(rom_x3),
        .uart_go(frame_valid & pc_mode),
        .uart_x0(ux0), .uart_x1(ux1), .uart_x2(ux2), .uart_x3(ux3),
        .bist_go(bist_go),
        .bist_x0(bx0), .bist_x1(bx1), .bist_x2(bx2), .bist_x3(bx3),
        .core_valid(core_valid), .core_ready(core_ready),
        .core_x0(cx0), .core_x1(cx1), .core_x2(cx2), .core_x3(cx3),
        .core_valid_out(core_valid_out), .core_class(core_class),
        .has_result(has_result), .res_class(res_class), .res_lat(res_lat),
        .infer_cnt(infer_cnt), .bist_done(bist_done),
        .send_resp(send_resp), .sender_busy(sender_busy)
    );

    // ---------------- SVM core (chosen at compile time) ----------------
    generate
        if (ARCH == 0) begin : g_parallel
            iris_svm_parallel #(.DATA_W(DATA_W), .ACC_W(ACC_W)) u_core (
                .clk(CLOCK_50), .rst_n(rst_n),
                .valid_in(core_valid), .ready_in(core_ready),
                .x0(cx0), .x1(cx1), .x2(cx2), .x3(cx3),
                .valid_out(core_valid_out), .pred_class(core_class),
                .score0(core_s0), .score1(core_s1), .score2(core_s2)
            );
        end else begin : g_shared
            iris_svm_shared #(.DATA_W(DATA_W), .ACC_W(ACC_W), .OVERLAP(OVERLAP)) u_core (
                .clk(CLOCK_50), .rst_n(rst_n),
                .valid_in(core_valid), .ready_in(core_ready),
                .x0(cx0), .x1(cx1), .x2(cx2), .x3(cx3),
                .valid_out(core_valid_out), .pred_class(core_class),
                .score0(core_s0), .score1(core_s1), .score2(core_s2)
            );
        end
    endgenerate

    // ---------------- UART transmit path ----------------
    wire       tx_start, tx_done, tx_busy;
    wire [7:0] tx_data;
    resp_sender u_sender (
        .clk(CLOCK_50), .rst_n(rst_n), .send(send_resp),
        .cls(res_class), .lat(res_lat),
        .tx_start(tx_start), .tx_data(tx_data), .tx_done(tx_done), .busy(sender_busy)
    );

    uart_tx #(.CLK_FREQ(CLK_FREQ), .BAUD(BAUD)) u_tx (
        .clk(CLOCK_50), .rst_n(rst_n), .start(tx_start), .din(tx_data),
        .tx(UART_TXD), .busy(tx_busy), .done(tx_done)
    );

    // ---------------- status flags ----------------
    reg rx_toggle, chk_flag;
    always @(posedge CLOCK_50 or negedge rst_n) begin
        if (!rst_n) begin
            rx_toggle <= 1'b0;
            chk_flag  <= 1'b0;
        end else begin
            if (rx_valid)
                rx_toggle <= ~rx_toggle;
            if (chk_err)
                chk_flag <= 1'b1;            // stays on until a good frame arrives
            else if (frame_valid)
                chk_flag <= 1'b0;
        end
    end

    // ---------------- display ----------------
    localparam [4:0] C_DASH = 5'd16, C_P = 5'd17, C_L = 5'd18, C_BLANK = 5'd31,
                     C_C = 5'd12, C_E = 5'd14;

    wire [1:0] d_hund;
    wire [3:0] d_tens, d_ones;
    bin2dec u_dec (.bin(bist_correct), .hundreds(d_hund), .tens(d_tens), .ones(d_ones));

    reg [4:0] code3, code2, code1, code0;
    always @(*) begin
        if (bist_mode) begin
            if (!bist_finished) begin
                code3 = C_DASH; code2 = C_DASH; code1 = C_DASH; code0 = C_DASH;
            end else if (show_lat) begin
                code3 = C_L; code2 = C_DASH; code1 = 5'd0; code0 = {1'b0, bist_lat[3:0]};
            end else begin
                code3 = bist_mismatch ? C_E : C_P;
                code2 = {3'd0, d_hund};
                code1 = {1'b0, d_tens};
                code0 = {1'b0, d_ones};
            end
        end else begin
            code3 = C_BLANK;
            code2 = has_result ? C_C : C_DASH;
            code1 = C_DASH;
            code0 = has_result ? {3'd0, res_class} : C_DASH;
        end
    end

    hex7seg u_hex3 (.code(code3), .seg(HEX3));
    hex7seg u_hex2 (.code(code2), .seg(HEX2));
    hex7seg u_hex1 (.code(code1), .seg(HEX1));
    hex7seg u_hex0 (.code(code0), .seg(HEX0));

    assign LEDG[0] = bist_mode ? (bist_finished && !bist_mismatch) : (has_result && (res_class == 2'd0));
    assign LEDG[1] = bist_mode ? (bist_finished &&  bist_mismatch) : (has_result && (res_class == 2'd1));
    assign LEDG[2] = bist_mode ? bist_running                       : (has_result && (res_class == 2'd2));
    assign LEDG[3] = bist_mode ? bist_finished                      : has_result;
    assign LEDG[4] = (ARCH != 0);
    assign LEDG[5] = bist_mode | sw_s[0];
    assign LEDG[6] = bist_mode ? test30 : rx_toggle;
    assign LEDG[7] = chk_flag;

    assign LEDR = bist_mode ? bist_count : infer_cnt;

endmodule
