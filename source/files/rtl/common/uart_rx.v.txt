// uart_rx: 8N1 UART receiver (1 start bit, 8 data bits LSB first, 1 stop bit).
// Requirement: FR-12 (PC link), NFR-06 (synchronized input).
// Structure: FSM (L5.18) that drives a bit-timer counter (L5.19-21).
// Bits per second -> clock cycles per bit, as in L5.22:
//   CLKS_PER_BIT = CLK_FREQ / BAUD = 50e6 / 115200 = 434 (rounded)
// Each bit is sampled in its middle, so the receiver tolerates a few percent
// of baud-rate error between PC and board (tested in tb_uart_rx).
module uart_rx #(
    parameter CLK_FREQ = 50_000_000,
    parameter BAUD     = 115_200
) (
    input  wire       clk,
    input  wire       rst_n,
    input  wire       rx_async,    // UART_RXD pin, idle high
    output reg  [7:0] data,        // received byte
    output reg        valid,       // 1 cycle: data holds a new byte
    output reg        frame_err    // 1 cycle: stop bit was 0, byte dropped
);

    localparam CLKS_PER_BIT = (CLK_FREQ + BAUD/2) / BAUD;
    localparam HALF_BIT     = CLKS_PER_BIT / 2;
    localparam CNT_W        = 16;   // enough for CLKS_PER_BIT up to 65535

    localparam [1:0] IDLE  = 2'd0,
                     START = 2'd1,
                     DATA  = 2'd2,
                     STOP  = 2'd3;

    // Synchronize the pin before any logic looks at it.
    wire rx;
    sync_2ff #(.WIDTH(1), .RESET_VAL(1'b1)) u_sync (
        .clk(clk), .rst_n(rst_n), .d_async(rx_async), .q(rx)
    );

    reg [1:0]       state, nxt_state;
    reg             rx_prev;      // rx one cycle ago, for falling-edge detection
    reg [CNT_W-1:0] baud_cnt;
    reg [2:0]       bit_cnt;
    reg [7:0]       shreg;

    // FSM outputs: commands for the counters and shift register
    reg clr_baud, clr_bit, shift, done, ferr;

    wire half_bit = (baud_cnt == HALF_BIT - 1);
    wire full_bit = (baud_cnt == CLKS_PER_BIT - 1);

    // State register
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n)
            state <= IDLE;
        else
            state <= nxt_state;
    end

    // Next state and outputs
    always @(*) begin
        nxt_state = state;
        clr_baud  = 1'b0;
        clr_bit   = 1'b0;
        shift     = 1'b0;
        done      = 1'b0;
        ferr      = 1'b0;
        case (state)
            IDLE: begin
                clr_baud = 1'b1;
                clr_bit  = 1'b1;
                // Start on a falling EDGE, not on a low level: after a frame
                // error the line may still be low and must not look like a new start bit.
                if (rx_prev && !rx)
                    nxt_state = START;
            end
            START: begin
                if (half_bit) begin            // middle of the start bit
                    clr_baud = 1'b1;
                    if (!rx)
                        nxt_state = DATA;      // still low: real start bit
                    else
                        nxt_state = IDLE;      // short glitch: ignore
                end
            end
            DATA: begin
                if (full_bit) begin            // middle of a data bit
                    clr_baud = 1'b1;
                    shift    = 1'b1;
                    if (bit_cnt == 3'd7)
                        nxt_state = STOP;
                end
            end
            STOP: begin
                if (full_bit) begin            // middle of the stop bit
                    clr_baud = 1'b1;
                    if (rx)
                        done = 1'b1;
                    else
                        ferr = 1'b1;
                    nxt_state = IDLE;
                end
            end
            default: nxt_state = IDLE;
        endcase
    end

    always @(posedge clk or negedge rst_n) begin
        if (!rst_n)
            rx_prev <= 1'b1;
        else
            rx_prev <= rx;
    end

    // Bit timer
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n)
            baud_cnt <= {CNT_W{1'b0}};
        else if (clr_baud)
            baud_cnt <= {CNT_W{1'b0}};
        else
            baud_cnt <= baud_cnt + 1'b1;
    end

    // Bit counter and shift register (LSB arrives first, so shift right)
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            bit_cnt <= 3'd0;
            shreg   <= 8'd0;
        end else if (clr_bit) begin
            bit_cnt <= 3'd0;
        end else if (shift) begin
            bit_cnt <= bit_cnt + 1'b1;
            shreg   <= {rx, shreg[7:1]};
        end
    end

    // Registered outputs
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            data      <= 8'd0;
            valid     <= 1'b0;
            frame_err <= 1'b0;
        end else begin
            valid     <= done;
            frame_err <= ferr;
            if (done)
                data <= shreg;
        end
    end

endmodule
