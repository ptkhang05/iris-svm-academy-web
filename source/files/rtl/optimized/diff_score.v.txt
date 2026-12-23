// diff_score: one difference score d = s_k - s_2 = D0*x0 + D1*x1 + D2*x2 + D3*x3 + DB
// for the optimized core (rtl/opt). Two pipeline stages, same as class_score:
//   stage 1: four products (registered when mul_en)
//   stage 2: sum of the products and the bias (registered when add_en)
// Widths: x is DATA_W (8) bits, D is DIFF_W (9) bits -> product DATA_W+DIFF_W = 17 bits.
// ACC_W comes from the worst case over all inputs (model/optimized/gen_opt_data.py), so the sum
// cannot overflow. The coefficients are constants, so Quartus builds each product from
// adders (no multiplier block is needed).
module diff_score #(
    parameter DATA_W = 8,
    parameter DIFF_W = 9,
    parameter ACC_W  = 17,
    parameter K      = 0                 // 0: d0 = s0 - s2, 1: d1 = s1 - s2
) (
    input  wire                     clk,
    input  wire                     rst_n,
    input  wire                     mul_en,
    input  wire                     add_en,
    input  wire signed [DATA_W-1:0] x0,
    input  wire signed [DATA_W-1:0] x1,
    input  wire signed [DATA_W-1:0] x2,
    input  wire signed [DATA_W-1:0] x3,
    output reg  signed [ACC_W-1:0]  d
);
    localparam PW = DATA_W + DIFF_W;     // signed x signed product width

    `include "coef_diff.vh"

    generate
        if ((COEF_DATA_W != DATA_W) || (COEF_DIFF_W != DIFF_W) || (COEF_ACC_W != ACC_W)) begin : g_check
            ERROR_coef_diff_width_mismatch u_stop ();
        end
    endgenerate

    wire signed [DIFF_W-1:0] c0 = (K == 0) ? D0_0 : D1_0;
    wire signed [DIFF_W-1:0] c1 = (K == 0) ? D0_1 : D1_1;
    wire signed [DIFF_W-1:0] c2 = (K == 0) ? D0_2 : D1_2;
    wire signed [DIFF_W-1:0] c3 = (K == 0) ? D0_3 : D1_3;
    wire signed [ACC_W-1:0]  cb = (K == 0) ? DB0  : DB1;

    reg signed [PW-1:0] p0, p1, p2, p3;
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            p0 <= {PW{1'b0}}; p1 <= {PW{1'b0}}; p2 <= {PW{1'b0}}; p3 <= {PW{1'b0}};
        end else if (mul_en) begin
            p0 <= x0 * c0;
            p1 <= x1 * c1;
            p2 <= x2 * c2;
            p3 <= x3 * c3;
        end
    end

    // Sign-extend each product to ACC_W before adding (ACC_W >= PW, checked by the generator).
    wire signed [ACC_W-1:0] e0 = {{(ACC_W-PW){p0[PW-1]}}, p0};
    wire signed [ACC_W-1:0] e1 = {{(ACC_W-PW){p1[PW-1]}}, p1};
    wire signed [ACC_W-1:0] e2 = {{(ACC_W-PW){p2[PW-1]}}, p2};
    wire signed [ACC_W-1:0] e3 = {{(ACC_W-PW){p3[PW-1]}}, p3};

    always @(posedge clk or negedge rst_n) begin
        if (!rst_n)
            d <= {ACC_W{1'b0}};
        else if (add_en)
            d <= (e0 + e1) + (e2 + e3) + cb;
    end
endmodule
