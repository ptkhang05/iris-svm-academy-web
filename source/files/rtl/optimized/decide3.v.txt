// decide3: class from the two difference scores d0 = s0 - s2 and d1 = s1 - s2.
// Same result as argmax3 on (s0, s1, s2) with ties going to the lower index:
//   s0 >= s1  <=>  d0 >= d1        s0 >= s2  <=>  d0 >= 0        s1 >= s2  <=>  d1 >= 0
// One registered stage; d0/d1 are kept with the class for debug.
module decide3 #(
    parameter ACC_W = 17
) (
    input  wire                    clk,
    input  wire                    rst_n,
    input  wire                    valid_in,
    input  wire signed [ACC_W-1:0] d0,
    input  wire signed [ACC_W-1:0] d1,
    output reg                     valid_out,
    output reg         [1:0]       pred_class,
    output reg  signed [ACC_W-1:0] d0_out,
    output reg  signed [ACC_W-1:0] d1_out
);
    reg [1:0] best;
    always @(*) begin
        if ((d0 >= d1) && !d0[ACC_W-1])      // d0 >= d1 and d0 >= 0
            best = 2'd0;
        else if (!d1[ACC_W-1])               // d1 >= 0
            best = 2'd1;
        else
            best = 2'd2;
    end

    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            valid_out  <= 1'b0;
            pred_class <= 2'd0;
            d0_out     <= {ACC_W{1'b0}};
            d1_out     <= {ACC_W{1'b0}};
        end else begin
            valid_out <= valid_in;
            if (valid_in) begin
                pred_class <= best;
                d0_out     <= d0;
                d1_out     <= d1;
            end
        end
    end
endmodule
