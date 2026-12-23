// infer_ctrl: takes one request (stand-alone ROM via KEY, UART frame, or the
// self-test), hands it to the SVM core with the valid/ready handshake, waits for
// the result, measures the core latency and, for UART requests, asks resp_sender
// to answer the PC.
// Requirement: FR-06, FR-11, FR-12, FR-15, NFR-02/03 (latency measured on the board).
//
//   IDLE --request && !sender_busy--> ISSUE --core_ready--> WAIT --core_valid_out--> IDLE
//
// Result registers follow the board-tested build: res_class/res_lat hold the
// last answer of the core from ANY source; has_result and infer_cnt count only
// ROM and UART requests (the self-test keeps its own counters in bist_ctrl).
module infer_ctrl (
    input  wire               clk,
    input  wire               rst_n,
    // requests (1-cycle pulses; the features must be valid in the same cycle)
    input  wire               demo_go,        // KEY[1] in stand-alone ROM mode
    input  wire signed [15:0] demo_x0,
    input  wire signed [15:0] demo_x1,
    input  wire signed [15:0] demo_x2,
    input  wire signed [15:0] demo_x3,
    input  wire               uart_go,        // frame_parser.frame_valid in PC mode
    input  wire signed [15:0] uart_x0,
    input  wire signed [15:0] uart_x1,
    input  wire signed [15:0] uart_x2,
    input  wire signed [15:0] uart_x3,
    input  wire               bist_go,        // bist_ctrl.go
    input  wire signed [15:0] bist_x0,
    input  wire signed [15:0] bist_x1,
    input  wire signed [15:0] bist_x2,
    input  wire signed [15:0] bist_x3,
    // SVM core
    output reg                core_valid,
    input  wire               core_ready,
    output reg  signed [15:0] core_x0,
    output reg  signed [15:0] core_x1,
    output reg  signed [15:0] core_x2,
    output reg  signed [15:0] core_x3,
    input  wire               core_valid_out,
    input  wire [1:0]         core_class,
    // results
    output reg                has_result,     // a ROM or UART inference has finished
    output reg  [1:0]         res_class,      // class of the last inference (any source)
    output reg  [7:0]         res_lat,        // cycles from acceptance to valid_out
    output reg  [7:0]         infer_cnt,      // finished ROM + UART inferences (wraps)
    output reg                bist_done,      // 1 cycle: res_* now hold a self-test result
    // response to the PC
    output reg                send_resp,
    input  wire               sender_busy
);

    localparam [1:0] IDLE  = 2'd0,
                     ISSUE = 2'd1,
                     WAIT  = 2'd2;

    localparam [1:0] SRC_DEMO = 2'd0,
                     SRC_UART = 2'd1,
                     SRC_BIST = 2'd2;

    reg [1:0] state, nxt_state;
    reg       demo_pend, uart_pend, bist_pend;   // requests waiting for the core
    reg [1:0] src;                               // source of the sample in flight
    reg [7:0] lat_cnt;

    // FSM outputs
    reg take, clr_lat, inc_lat, capture, req_send;

    // State register
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n)
            state <= IDLE;
        else
            state <= nxt_state;
    end

    // Next state and outputs
    always @(*) begin
        nxt_state  = state;
        take       = 1'b0;
        clr_lat    = 1'b0;
        inc_lat    = 1'b0;
        capture    = 1'b0;
        core_valid = 1'b0;
        req_send   = 1'b0;
        case (state)
            IDLE: begin
                // Wait for the previous answer to leave, so answers never overlap.
                if ((bist_pend || uart_pend || demo_pend) && !sender_busy && !send_resp) begin
                    take      = 1'b1;
                    nxt_state = ISSUE;
                end
            end
            ISSUE: begin
                core_valid = 1'b1;            // held until the core is ready
                if (core_ready) begin
                    clr_lat   = 1'b1;
                    nxt_state = WAIT;
                end
            end
            WAIT: begin
                inc_lat = 1'b1;
                if (core_valid_out) begin
                    capture   = 1'b1;
                    req_send  = (src == SRC_UART);
                    nxt_state = IDLE;
                end
            end
            default: nxt_state = IDLE;
        endcase
    end

    // Which pending request is taken: self-test first, then UART, then ROM.
    wire take_bist = take && bist_pend;
    wire take_uart = take && !bist_pend && uart_pend;
    wire take_demo = take && !bist_pend && !uart_pend;

    // Pending requests: set by the pulses, cleared when taken.
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            demo_pend <= 1'b0;
            uart_pend <= 1'b0;
            bist_pend <= 1'b0;
        end else begin
            if (demo_go)        demo_pend <= 1'b1;
            else if (take_demo) demo_pend <= 1'b0;
            if (uart_go)        uart_pend <= 1'b1;
            else if (take_uart) uart_pend <= 1'b0;
            if (bist_go)        bist_pend <= 1'b1;
            else if (take_bist) bist_pend <= 1'b0;
        end
    end

    // Sample in flight: copy the chosen source, keep it stable during ISSUE.
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            core_x0 <= 16'd0; core_x1 <= 16'd0; core_x2 <= 16'd0; core_x3 <= 16'd0;
            src     <= SRC_DEMO;
        end else if (take_bist) begin
            core_x0 <= bist_x0; core_x1 <= bist_x1; core_x2 <= bist_x2; core_x3 <= bist_x3;
            src     <= SRC_BIST;
        end else if (take_uart) begin
            core_x0 <= uart_x0; core_x1 <= uart_x1; core_x2 <= uart_x2; core_x3 <= uart_x3;
            src     <= SRC_UART;
        end else if (take_demo) begin
            core_x0 <= demo_x0; core_x1 <= demo_x1; core_x2 <= demo_x2; core_x3 <= demo_x3;
            src     <= SRC_DEMO;
        end
    end

    // The features are copied at 'take', not at the request pulse. This is safe
    // because each source holds them: frame_parser keeps x0..x3 until the next
    // frame, bist_rom keeps its word until bist_ctrl moves on after the result,
    // and the ROM index (SW[3:1]) is a slow manual input.

    // Latency counter: 0 at the acceptance edge, +1 per cycle while waiting.
    // valid_out is seen in cycle lat_cnt+1 after acceptance (saturates at 255).
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n)
            lat_cnt <= 8'd0;
        else if (clr_lat)
            lat_cnt <= 8'd0;
        else if (inc_lat && (lat_cnt != 8'hFF))
            lat_cnt <= lat_cnt + 1'b1;
    end

    // Results
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            has_result <= 1'b0;
            res_class  <= 2'd0;
            res_lat    <= 8'd0;
            infer_cnt  <= 8'd0;
            bist_done  <= 1'b0;
        end else begin
            bist_done <= 1'b0;
            if (capture) begin
                res_class <= core_class;
                res_lat   <= (lat_cnt == 8'hFF) ? 8'hFF : lat_cnt + 1'b1;
                if (src == SRC_BIST) begin
                    bist_done <= 1'b1;
                end else begin
                    has_result <= 1'b1;
                    infer_cnt  <= infer_cnt + 1'b1;
                end
            end
        end
    end

    // send_resp is one cycle after capture, so resp_sender latches the NEW
    // res_class / res_lat (they are written by the capture edge).
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n)
            send_resp <= 1'b0;
        else
            send_resp <= req_send;
    end

endmodule
