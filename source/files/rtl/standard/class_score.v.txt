// class_score: score of ONE class in the parallel core.
//   stage 1: four mul_unit compute x_i * w_k,i       (en = mul_en)
//   stage 2: adder_tree4 adds the products and b_k     (en = add_en)
// Requirement: FR-03, FR-08 (parallel architecture).
// iris_svm_parallel instantiates this module three times (CLASS = 0, 1, 2).
module class_score #(
    parameter DATA_W = 16,
    parameter ACC_W  = 2*DATA_W + 4,
    parameter [1:0] CLASS = 2'd0               // which class this copy computes (2 bits, no truncation)
) (
    input  wire                     clk,
    input  wire                     rst_n,
    input  wire                     mul_en,
    input  wire                     add_en,
    input  wire signed [DATA_W-1:0] x0,
    input  wire signed [DATA_W-1:0] x1,
    input  wire signed [DATA_W-1:0] x2,
    input  wire signed [DATA_W-1:0] x3,
    output wire signed [ACC_W-1:0]  score
);

    wire signed [DATA_W-1:0]   w0, w1, w2, w3;
    wire signed [ACC_W-1:0]    bias;
    wire signed [2*DATA_W-1:0] p0, p1, p2, p3;

    // Constant class index: the weights become constants after synthesis.
    coef_rom #(.DATA_W(DATA_W), .ACC_W(ACC_W)) u_rom (
        .cls(CLASS), .w0(w0), .w1(w1), .w2(w2), .w3(w3), .bias(bias)
    );

    mul_unit #(.DATA_W(DATA_W)) u_mul0 (.clk(clk), .rst_n(rst_n), .en(mul_en), .a(x0), .b(w0), .p(p0));
    mul_unit #(.DATA_W(DATA_W)) u_mul1 (.clk(clk), .rst_n(rst_n), .en(mul_en), .a(x1), .b(w1), .p(p1));
    mul_unit #(.DATA_W(DATA_W)) u_mul2 (.clk(clk), .rst_n(rst_n), .en(mul_en), .a(x2), .b(w2), .p(p2));
    mul_unit #(.DATA_W(DATA_W)) u_mul3 (.clk(clk), .rst_n(rst_n), .en(mul_en), .a(x3), .b(w3), .p(p3));

    adder_tree4 #(.DATA_W(DATA_W), .ACC_W(ACC_W)) u_add (
        .clk(clk), .rst_n(rst_n), .en(add_en),
        .p0(p0), .p1(p1), .p2(p2), .p3(p3), .bias(bias), .sum(score)
    );

endmodule
