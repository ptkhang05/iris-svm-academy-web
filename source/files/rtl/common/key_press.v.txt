// key_press: one clock-wide pulse each time a push-button is pressed.
// Requirement: FR-11 (run one inference per KEY press).
// The DE2i-150 keys already have a Schmitt-trigger debouncer (manual p.30).
// The board-tested build (reference/iris_svm_de2i_150_last_run) still filtered
// KEY[1] for 10 ms; DEBOUNCE does the same here: the key level is accepted only
// after it has stayed the same for DEBOUNCE+1 clock cycles. DEBOUNCE = 0 turns
// the filter off (used by the fast testbenches).
module key_press #(
    parameter DEBOUNCE = 0            // 500_000 = 10 ms at 50 MHz on the board
) (
    input  wire clk,
    input  wire rst_n,
    input  wire key_n_async,   // 0 while the button is held down
    output reg  press          // 1 for exactly one cycle per press
);

    localparam CNT_W = 20;     // counts up to 1_048_575 cycles (21 ms at 50 MHz)

    wire             key_n;
    reg              key_stable;   // filtered key level
    reg  [CNT_W-1:0] cnt;

    sync_2ff #(.WIDTH(1), .RESET_VAL(1'b1)) u_sync (
        .clk(clk), .rst_n(rst_n), .d_async(key_n_async), .q(key_n)
    );

    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            key_stable <= 1'b1;
            cnt        <= {CNT_W{1'b0}};
            press      <= 1'b0;
        end else begin
            press <= 1'b0;
            if (key_n == key_stable) begin
                cnt <= {CNT_W{1'b0}};          // no change: restart the timer
            end else if (cnt >= DEBOUNCE) begin
                key_stable <= key_n;           // changed and stayed changed: accept
                cnt        <= {CNT_W{1'b0}};
                press      <= ~key_n;          // accepted change to 0 = a press
            end else begin
                cnt <= cnt + 1'b1;
            end
        end
    end

endmodule
