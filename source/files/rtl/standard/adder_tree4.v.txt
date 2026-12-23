// adder_tree4: sum = (p0 + p1) + (p2 + p3) + bias, registered.
// Requirement: FR-03, NFR-01. Together with four mul_unit it forms one class score.
//
// Width rule (checked in tb_adder_tree4):
//   each product fits in PROD_W = 2*DATA_W bits;
//   a sum of four products needs PROD_W + 2 bits;
//   adding the bias needs at most one more bit, so ACC_W >= PROD_W + 3.
//   The default ACC_W = 2*DATA_W + 4 keeps one spare bit.
module adder_tree4 #(
    parameter DATA_W = 16,
    parameter ACC_W  = 2*DATA_W + 4
) (
    input  wire                       clk,
    input  wire                       rst_n,
    input  wire                       en,      // capture a new sum this cycle
    input  wire signed [2*DATA_W-1:0] p0,
    input  wire signed [2*DATA_W-1:0] p1,
    input  wire signed [2*DATA_W-1:0] p2,
    input  wire signed [2*DATA_W-1:0] p3,
    input  wire signed [ACC_W-1:0]    bias,    // already scaled to 2*FRAC_W fraction bits
    output reg  signed [ACC_W-1:0]    sum
);

    localparam PROD_W = 2*DATA_W;
    localparam EXT_W  = ACC_W - PROD_W;        // copies of the sign bit to add

    // Sign extension: replicate the MSB (L3.34) so negative products stay negative.
    wire signed [ACC_W-1:0] e0 = {{EXT_W{p0[PROD_W-1]}}, p0};
    wire signed [ACC_W-1:0] e1 = {{EXT_W{p1[PROD_W-1]}}, p1};
    wire signed [ACC_W-1:0] e2 = {{EXT_W{p2[PROD_W-1]}}, p2};
    wire signed [ACC_W-1:0] e3 = {{EXT_W{p3[PROD_W-1]}}, p3};

    // Tree, not chain: two adder levels instead of three (L8.27-28).
    wire signed [ACC_W-1:0] s01 = e0 + e1;
    wire signed [ACC_W-1:0] s23 = e2 + e3;

    always @(posedge clk or negedge rst_n) begin
        if (!rst_n)
            sum <= {ACC_W{1'b0}};
        else if (en)
            sum <= (s01 + s23) + bias;
    end

endmodule
