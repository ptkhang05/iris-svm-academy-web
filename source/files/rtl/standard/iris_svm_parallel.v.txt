// iris_svm_parallel: 3-class linear SVM (one-vs-rest), all 12 products at once.
// Requirement: FR-01..FR-08, NFR-02 (latency 3, II 1).
//
//   cycle 0  sample accepted (valid_in && ready_in)
//   cycle 1  12 products registered        (class_score stage 1)
//   cycle 2  3 class scores registered     (class_score stage 2)
//   cycle 3  label + scores, valid_out = 1 (argmax3)
// A new sample can be accepted every cycle.
module iris_svm_parallel #(
    parameter DATA_W = 16,
    parameter ACC_W  = 2*DATA_W + 4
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
    output wire signed [ACC_W-1:0]  score0,
    output wire signed [ACC_W-1:0]  score1,
    output wire signed [ACC_W-1:0]  score2
);

    // Always ready outside reset: every stage finishes in one cycle.
    assign ready_in = rst_n;
    wire accept = valid_in & ready_in;

    // Valid bits travel alongside the data, one register per stage.
    reg v1, v2;
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            v1 <= 1'b0;
            v2 <= 1'b0;
        end else begin
            v1 <= accept;      // products are valid
            v2 <= v1;          // scores are valid
        end
    end

    wire signed [ACC_W-1:0] s0, s1, s2;

    class_score #(.DATA_W(DATA_W), .ACC_W(ACC_W), .CLASS(2'd0)) u_class0 (
        .clk(clk), .rst_n(rst_n), .mul_en(accept), .add_en(v1),
        .x0(x0), .x1(x1), .x2(x2), .x3(x3), .score(s0)
    );
    class_score #(.DATA_W(DATA_W), .ACC_W(ACC_W), .CLASS(2'd1)) u_class1 (
        .clk(clk), .rst_n(rst_n), .mul_en(accept), .add_en(v1),
        .x0(x0), .x1(x1), .x2(x2), .x3(x3), .score(s1)
    );
    class_score #(.DATA_W(DATA_W), .ACC_W(ACC_W), .CLASS(2'd2)) u_class2 (
        .clk(clk), .rst_n(rst_n), .mul_en(accept), .add_en(v1),
        .x0(x0), .x1(x1), .x2(x2), .x3(x3), .score(s2)
    );

    argmax3 #(.ACC_W(ACC_W)) u_argmax (
        .clk(clk), .rst_n(rst_n), .valid_in(v2),
        .s0(s0), .s1(s1), .s2(s2),
        .valid_out(valid_out), .pred_class(pred_class),
        .score0(score0), .score1(score1), .score2(score2)
    );

endmodule
