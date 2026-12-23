// iris_svm_diff: optimized core. Same interface and timing as iris_svm_parallel
// (valid/ready, latency 3 cycles, one sample per cycle), but
//   - 8-bit Q4.4 inputs instead of 16-bit Q4.12,
//   - two difference scores (8 products) instead of three class scores (12 products),
//   - 17-bit accumulator/comparator instead of 36-bit.
// The model behind the coefficients (LDA) is chosen in model/optimized/opt_ai_select.py.
//
//   x0..x3 -> [diff_score K=0] -> d0 \
//          -> [diff_score K=1] -> d1  -> [decide3] -> pred_class
//   cycle:      1 (products) 2 (sums)       3 (class)
module iris_svm_diff #(
    parameter DATA_W = 8,
    parameter DIFF_W = 9,
    parameter ACC_W  = 17
) (
    input  wire                     clk,
    input  wire                     rst_n,
    input  wire                     valid_in,
    output wire                     ready_in,
    input  wire signed [DATA_W-1:0] x0,
    input  wire signed [DATA_W-1:0] x1,
    input  wire signed [DATA_W-1:0] x2,
    input  wire signed [DATA_W-1:0] x3,
    output wire                     valid_out,
    output wire        [1:0]        pred_class,
    output wire signed [ACC_W-1:0]  d0,
    output wire signed [ACC_W-1:0]  d1
);
    assign ready_in = rst_n;              // fully pipelined: always ready out of reset
    wire accept = valid_in & ready_in;

    reg v1, v2;
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            v1 <= 1'b0;
            v2 <= 1'b0;
        end else begin
            v1 <= accept;                 // products valid
            v2 <= v1;                     // difference scores valid
        end
    end

    wire signed [ACC_W-1:0] s_d0, s_d1;
    diff_score #(.DATA_W(DATA_W), .DIFF_W(DIFF_W), .ACC_W(ACC_W), .K(0)) u_d0 (
        .clk(clk), .rst_n(rst_n), .mul_en(accept), .add_en(v1),
        .x0(x0), .x1(x1), .x2(x2), .x3(x3), .d(s_d0)
    );
    diff_score #(.DATA_W(DATA_W), .DIFF_W(DIFF_W), .ACC_W(ACC_W), .K(1)) u_d1 (
        .clk(clk), .rst_n(rst_n), .mul_en(accept), .add_en(v1),
        .x0(x0), .x1(x1), .x2(x2), .x3(x3), .d(s_d1)
    );

    decide3 #(.ACC_W(ACC_W)) u_dec (
        .clk(clk), .rst_n(rst_n), .valid_in(v2), .d0(s_d0), .d1(s_d1),
        .valid_out(valid_out), .pred_class(pred_class), .d0_out(d0), .d1_out(d1)
    );
endmodule
