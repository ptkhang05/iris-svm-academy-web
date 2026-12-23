// reset_sync: turns the push-button reset into a reset that is asserted at once
// (asynchronously) but released on a clock edge (synchronously).
// Requirement: NFR-06. If every FF left reset on a random moment of the button,
// some would see the release before a clock edge and some after it.
module reset_sync (
    input  wire clk,
    input  wire rst_n_async,   // KEY[0]: 0 when pressed
    output wire rst_n_sync     // use this as rst_n everywhere else
);

    reg [1:0] ff;

    always @(posedge clk or negedge rst_n_async) begin
        if (!rst_n_async)
            ff <= 2'b00;
        else
            ff <= {ff[0], 1'b1};   // a 1 walks in: release after two clock edges
    end

    assign rst_n_sync = ff[1];

endmodule
