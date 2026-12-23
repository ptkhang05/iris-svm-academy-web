// controller: FSM of the shared core. It feeds the 4 shared multipliers with
// the weights of class 0, then 1, then 2, one class per cycle.
// Requirement: FR-06 (handshake), FR-08 (shared architecture), NFR-03 (II).
// Coding style follows L5.18: state register in its own always block (<=),
// next-state and output logic in one combinational always block (=),
// default values first, and a default branch in the case statement.
//
//   IDLE --valid_in--> MUL0 --> MUL1 --> MUL2 --> IDLE
//                                          \--valid_in (OVERLAP=1)--> MUL0
//
// OVERLAP = 0: ready only in IDLE                -> II = 4 cycles
// OVERLAP = 1: also ready in MUL2, so the next   -> II = 3 cycles
//              sample is loaded while class 2 of the current one is multiplied.
module controller #(
    parameter OVERLAP = 1
) (
    input  wire       clk,
    input  wire       rst_n,
    input  wire       valid_in,
    output reg        ready,     // can accept a sample this cycle
    output reg        load_x,    // capture the input sample into x*_r
    output reg        mul_en,    // multipliers work on class 'cls' this cycle
    output reg  [1:0] cls        // class whose weights the ROM must output
);

    localparam [1:0] IDLE = 2'd0,
                     MUL0 = 2'd1,
                     MUL1 = 2'd2,
                     MUL2 = 2'd3;

    reg [1:0] state, nxt_state;

    // State register
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n)
            state <= IDLE;
        else
            state <= nxt_state;
    end

    // Next state and outputs
    always @(*) begin
        nxt_state = state;
        ready     = 1'b0;
        load_x    = 1'b0;
        mul_en    = 1'b0;
        cls       = 2'd0;
        case (state)
            IDLE: begin
                ready = 1'b1;
                if (valid_in) begin
                    load_x    = 1'b1;
                    nxt_state = MUL0;
                end
            end
            MUL0: begin
                mul_en    = 1'b1;
                cls       = 2'd0;
                nxt_state = MUL1;
            end
            MUL1: begin
                mul_en    = 1'b1;
                cls       = 2'd1;
                nxt_state = MUL2;
            end
            MUL2: begin
                mul_en    = 1'b1;
                cls       = 2'd2;
                nxt_state = IDLE;
                if (OVERLAP != 0) begin
                    ready = 1'b1;
                    if (valid_in) begin
                        load_x    = 1'b1;
                        nxt_state = MUL0;
                    end
                end
            end
            default: nxt_state = IDLE;
        endcase
    end

endmodule
