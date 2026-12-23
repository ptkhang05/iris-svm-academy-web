// iris_svm_shared: 3-class linear SVM with only 4 multipliers.
// The multipliers compute class 0, 1, 2 in three consecutive cycles (L8.29-31).
// Requirement: FR-01..FR-08, NFR-03 (latency 6, II 3 with OVERLAP=1, II 4 without).
//
// Pipeline of one sample accepted in cycle 0:
//   cycle   : 0      1        2        3        4        5        6
//   ctrl    : IDLE   MUL0     MUL1     MUL2
//   mul out :        -> p(c0) -> p(c1) -> p(c2)
//   add out :                 -> s(c0) -> s(c1) -> s(c2)
//   s0_r/s1_r:                         s0_r     s1_r
//   argmax  :                                            -> valid_out (cycle 6)
// With OVERLAP=1 the next sample is accepted in cycle 3 while class 2 is multiplied.
// Its class 0 score lands in s0_r at the end of cycle 6, after argmax has
// already read the old s0_r at the end of cycle 5, so the two samples never mix.
module iris_svm_shared #(
    parameter DATA_W  = 16,
    parameter ACC_W   = 2*DATA_W + 4,
    parameter OVERLAP = 1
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

    localparam PROD_W = 2*DATA_W;

    // ---------------- control ----------------
    wire       ctrl_ready, load_x, mul_en;
    wire [1:0] cls;

    controller #(.OVERLAP(OVERLAP)) u_ctrl (
        .clk(clk), .rst_n(rst_n), .valid_in(valid_in),
        .ready(ctrl_ready), .load_x(load_x), .mul_en(mul_en), .cls(cls)
    );

    // Not ready while reset is active, same as the parallel core.
    assign ready_in = rst_n & ctrl_ready;

    // ---------------- input sample register ----------------
    // Held for the three class passes; load_x is only high when ready.
    reg signed [DATA_W-1:0] x0_r, x1_r, x2_r, x3_r;
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            x0_r <= {DATA_W{1'b0}};
            x1_r <= {DATA_W{1'b0}};
            x2_r <= {DATA_W{1'b0}};
            x3_r <= {DATA_W{1'b0}};
        end else if (load_x) begin
            x0_r <= x0;
            x1_r <= x1;
            x2_r <= x2;
            x3_r <= x3;
        end
    end

    // ---------------- stage 1: 4 shared multipliers ----------------
    wire signed [DATA_W-1:0] w0, w1, w2, w3;
    wire signed [ACC_W-1:0]  bias;
    wire signed [PROD_W-1:0] p0, p1, p2, p3;

    coef_rom #(.DATA_W(DATA_W), .ACC_W(ACC_W)) u_rom (
        .cls(cls), .w0(w0), .w1(w1), .w2(w2), .w3(w3), .bias(bias)
    );

    mul_unit #(.DATA_W(DATA_W)) u_mul0 (.clk(clk), .rst_n(rst_n), .en(mul_en), .a(x0_r), .b(w0), .p(p0));
    mul_unit #(.DATA_W(DATA_W)) u_mul1 (.clk(clk), .rst_n(rst_n), .en(mul_en), .a(x1_r), .b(w1), .p(p1));
    mul_unit #(.DATA_W(DATA_W)) u_mul2 (.clk(clk), .rst_n(rst_n), .en(mul_en), .a(x2_r), .b(w2), .p(p2));
    mul_unit #(.DATA_W(DATA_W)) u_mul3 (.clk(clk), .rst_n(rst_n), .en(mul_en), .a(x3_r), .b(w3), .p(p3));

    // Tag of the products now in p0..p3: valid bit, class, and that class's bias.
    // The bias is registered here so it reaches the adder in the same cycle as its products.
    reg                    m_valid;
    reg [1:0]              m_cls;
    reg signed [ACC_W-1:0] m_bias;
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            m_valid <= 1'b0;
            m_cls   <= 2'd0;
            m_bias  <= {ACC_W{1'b0}};
        end else begin
            m_valid <= mul_en;
            if (mul_en) begin
                m_cls  <= cls;
                m_bias <= bias;
            end
        end
    end

    // ---------------- stage 2: shared adder tree ----------------
    wire signed [ACC_W-1:0] sum;

    adder_tree4 #(.DATA_W(DATA_W), .ACC_W(ACC_W)) u_add (
        .clk(clk), .rst_n(rst_n), .en(m_valid),
        .p0(p0), .p1(p1), .p2(p2), .p3(p3), .bias(m_bias), .sum(sum)
    );

    reg       a_valid;
    reg [1:0] a_cls;
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            a_valid <= 1'b0;
            a_cls   <= 2'd0;
        end else begin
            a_valid <= m_valid;
            if (m_valid)
                a_cls <= m_cls;
        end
    end

    // ---------------- score storage ----------------
    // Classes 0 and 1 wait here; class 2 goes straight from the adder to argmax3.
    reg signed [ACC_W-1:0] s0_r, s1_r;
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            s0_r <= {ACC_W{1'b0}};
            s1_r <= {ACC_W{1'b0}};
        end else begin
            if (a_valid && (a_cls == 2'd0)) s0_r <= sum;
            if (a_valid && (a_cls == 2'd1)) s1_r <= sum;
        end
    end

    wire last_class = a_valid && (a_cls == 2'd2);

    argmax3 #(.ACC_W(ACC_W)) u_argmax (
        .clk(clk), .rst_n(rst_n), .valid_in(last_class),
        .s0(s0_r), .s1(s1_r), .s2(sum),
        .valid_out(valid_out), .pred_class(pred_class),
        .score0(score0), .score1(score1), .score2(score2)
    );

endmodule
