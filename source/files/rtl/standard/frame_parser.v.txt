// frame_parser: turns UART bytes from the PC into one feature vector.
// Requirement: FR-12, FR-13 (frame check). Frame format (TEMPORARY, kept identical
// to the reference PC program pc_demo/iris_fpga_gui.py until agreed with Vu):
//   byte 0      : 0xAA header
//   bytes 1..8  : x0, x1, x2, x3 as signed 16-bit Q4.12, big-endian (MSB first)
//   byte 9      : XOR of bytes 1..8
// A frame that stops arriving for TIMEOUT_CYCLES is dropped, so one lost byte
// cannot shift every later frame.
module frame_parser #(
    parameter TIMEOUT_CYCLES = 1_000_000     // 20 ms at 50 MHz
) (
    input  wire               clk,
    input  wire               rst_n,
    input  wire [7:0]         byte_in,
    input  wire               byte_valid,
    output reg                frame_valid,   // 1 cycle: x0..x3 hold a new sample
    output reg                chk_err,       // 1 cycle: checksum wrong, frame dropped
    output reg  signed [15:0] x0,
    output reg  signed [15:0] x1,
    output reg  signed [15:0] x2,
    output reg  signed [15:0] x3
);

    localparam [7:0] HEADER = 8'hAA;
    localparam       TO_W   = 24;            // timeout counter width (max 16.7 M cycles)

    localparam [1:0] WAIT_HDR = 2'd0,
                     PAYLOAD  = 2'd1,
                     CHECK    = 2'd2;

    reg [1:0]      state, nxt_state;
    reg [63:0]     payload;                  // 8 bytes, first byte ends up in [63:56]
    reg [2:0]      byte_cnt;
    reg [7:0]      chk;
    reg [TO_W-1:0] idle_cnt;

    // FSM outputs
    reg clr, store, ok, bad, clr_idle;

    wire timeout = (idle_cnt == TIMEOUT_CYCLES - 1);

    // State register
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n)
            state <= WAIT_HDR;
        else
            state <= nxt_state;
    end

    // Next state and outputs
    always @(*) begin
        nxt_state = state;
        clr       = 1'b0;
        store     = 1'b0;
        ok        = 1'b0;
        bad       = 1'b0;
        clr_idle  = byte_valid;              // any byte restarts the timeout
        case (state)
            WAIT_HDR: begin
                clr_idle = 1'b1;
                if (byte_valid && (byte_in == HEADER)) begin
                    clr       = 1'b1;
                    nxt_state = PAYLOAD;
                end
            end
            PAYLOAD: begin
                if (byte_valid) begin
                    store = 1'b1;
                    if (byte_cnt == 3'd7)
                        nxt_state = CHECK;
                end else if (timeout) begin
                    nxt_state = WAIT_HDR;
                end
            end
            CHECK: begin
                if (byte_valid) begin
                    if (byte_in == chk)
                        ok = 1'b1;
                    else
                        bad = 1'b1;
                    nxt_state = WAIT_HDR;
                end else if (timeout) begin
                    nxt_state = WAIT_HDR;
                end
            end
            default: nxt_state = WAIT_HDR;
        endcase
    end

    // Inter-byte timeout counter
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n)
            idle_cnt <= {TO_W{1'b0}};
        else if (clr_idle)
            idle_cnt <= {TO_W{1'b0}};
        else
            idle_cnt <= idle_cnt + 1'b1;
    end

    // Payload shift register, byte counter, running XOR
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            payload  <= 64'd0;
            byte_cnt <= 3'd0;
            chk      <= 8'd0;
        end else if (clr) begin
            byte_cnt <= 3'd0;
            chk      <= 8'd0;
        end else if (store) begin
            payload  <= {payload[55:0], byte_in};
            byte_cnt <= byte_cnt + 1'b1;
            chk      <= chk ^ byte_in;
        end
    end

    // Outputs: features are copied only from a frame whose checksum is right.
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            frame_valid <= 1'b0;
            chk_err     <= 1'b0;
            x0 <= 16'd0; x1 <= 16'd0; x2 <= 16'd0; x3 <= 16'd0;
        end else begin
            frame_valid <= ok;
            chk_err     <= bad;
            if (ok) begin
                x0 <= payload[63:48];
                x1 <= payload[47:32];
                x2 <= payload[31:16];
                x3 <= payload[15:0];
            end
        end
    end

endmodule
