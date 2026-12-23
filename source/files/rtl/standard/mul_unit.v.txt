// mul_unit: signed multiplier with a registered product (one pipeline stage).
// Requirement: FR-03 (score arithmetic), NFR-01 (exact integer match).
// Used 12 times in iris_svm_parallel and 4 times in iris_svm_shared.
module mul_unit #(
    parameter DATA_W = 16                      // operand width, Q4.(DATA_W-4)
) (
    input  wire                       clk,
    input  wire                       rst_n,   // asynchronous, active low
    input  wire                       en,      // capture a new product this cycle
    input  wire signed [DATA_W-1:0]   a,       // feature x_i
    input  wire signed [DATA_W-1:0]   b,       // weight w_k,i
    output reg  signed [2*DATA_W-1:0] p        // a*b, exact
);

    // Both operands are declared signed, so '*' is a two's-complement multiply.
    // A DATA_W x DATA_W product needs 2*DATA_W bits, so nothing is cut off.
    // Holding p when en=0 saves switching when no sample is in flight.
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n)
            p <= {2*DATA_W{1'b0}};
        else if (en)
            p <= a * b;
    end

endmodule
