// argmax3: picks the class with the largest score, registered.
// Requirement: FR-04 (argmax), FR-05 (tie -> lowest class index), FR-07 (valid_out with label).
// The three scores are registered together with the label so that
// valid_out, pred_class and score0..2 always belong to the same sample.
module argmax3 #(
    parameter ACC_W = 36
) (
    input  wire                    clk,
    input  wire                    rst_n,
    input  wire                    valid_in,   // s0..s2 hold a complete sample
    input  wire signed [ACC_W-1:0] s0,
    input  wire signed [ACC_W-1:0] s1,
    input  wire signed [ACC_W-1:0] s2,
    output reg                     valid_out,
    output reg         [1:0]       pred_class,
    output reg  signed [ACC_W-1:0] score0,
    output reg  signed [ACC_W-1:0] score1,
    output reg  signed [ACC_W-1:0] score2
);

    // Combinational decision. '>=' (not '>') hands every tie to the lower index:
    //   s0 = s1 > s2 -> 0,   s1 = s2 > s0 -> 1,   s0 = s1 = s2 -> 0.
    // The operands are signed, so a negative score is smaller than zero.
    reg [1:0] best;
    always @(*) begin
        if ((s0 >= s1) && (s0 >= s2))
            best = 2'd0;
        else if (s1 >= s2)
            best = 2'd1;
        else
            best = 2'd2;
    end

    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            valid_out  <= 1'b0;
            pred_class <= 2'd0;
            score0     <= {ACC_W{1'b0}};
            score1     <= {ACC_W{1'b0}};
            score2     <= {ACC_W{1'b0}};
        end else begin
            valid_out <= valid_in;
            if (valid_in) begin
                pred_class <= best;
                score0     <= s0;
                score1     <= s1;
                score2     <= s2;
            end
        end
    end

endmodule
