// frame_parser8: compact PC frame for the optimized design (6 bytes instead of 10).
//   byte 0      : 0xAA header
//   bytes 1..4  : x0, x1, x2, x3 as signed 8-bit Q4.4
//   byte 5      : XOR of bytes 1..4
// Same FSM and timeout rule as frame_parser. Outputs are sign-extended to 16 bits so the
// unchanged infer_ctrl can be reused; the optimized core takes the low 8 bits.
module frame_parser8 #(
    parameter TIMEOUT_CYCLES = 1_000_000
) (
    input  wire               clk,
    input  wire               rst_n,
    input  wire [7:0]         byte_in,
    input  wire               byte_valid,
    output reg                frame_valid,
    output reg                chk_err,
    output reg  signed [15:0] x0,
    output reg  signed [15:0] x1,
    output reg  signed [15:0] x2,
    output reg  signed [15:0] x3
);
    localparam [7:0] HEADER = 8'hAA;
    localparam       TO_W   = 24;

    localparam [1:0] WAIT_HDR = 2'd0,
                     PAYLOAD  = 2'd1,
                     CHECK    = 2'd2;

    reg [1:0]      state, nxt_state;
    reg [31:0]     payload;                  // 4 bytes, first byte ends up in [31:24]
    reg [1:0]      byte_cnt;
    reg [7:0]      chk;
    reg [TO_W-1:0] idle_cnt;

    reg clr, store, ok, bad, clr_idle;
    wire timeout = (idle_cnt == TIMEOUT_CYCLES - 1);

    always @(posedge clk or negedge rst_n) begin
        if (!rst_n)
            state <= WAIT_HDR;
        else
            state <= nxt_state;
    end

    always @(*) begin
        nxt_state = state;
        clr       = 1'b0;
        store     = 1'b0;
        ok        = 1'b0;
        bad       = 1'b0;
        clr_idle  = byte_valid;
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
                    if (byte_cnt == 2'd3)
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

    always @(posedge clk or negedge rst_n) begin
        if (!rst_n)
            idle_cnt <= {TO_W{1'b0}};
        else if (clr_idle)
            idle_cnt <= {TO_W{1'b0}};
        else
            idle_cnt <= idle_cnt + 1'b1;
    end

    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            payload  <= 32'd0;
            byte_cnt <= 2'd0;
            chk      <= 8'd0;
        end else if (clr) begin
            byte_cnt <= 2'd0;
            chk      <= 8'd0;
        end else if (store) begin
            payload  <= {payload[23:0], byte_in};
            byte_cnt <= byte_cnt + 1'b1;
            chk      <= chk ^ byte_in;
        end
    end

    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            frame_valid <= 1'b0;
            chk_err     <= 1'b0;
            x0 <= 16'd0; x1 <= 16'd0; x2 <= 16'd0; x3 <= 16'd0;
        end else begin
            frame_valid <= ok;
            chk_err     <= bad;
            if (ok) begin                            // sign extension (L3.34)
                x0 <= {{8{payload[31]}}, payload[31:24]};
                x1 <= {{8{payload[23]}}, payload[23:16]};
                x2 <= {{8{payload[15]}}, payload[15:8]};
                x3 <= {{8{payload[7]}},  payload[7:0]};
            end
        end
    end
endmodule
