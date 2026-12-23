// uart_tx: 8N1 UART transmitter.
// Requirement: FR-12. Same idea as the usart_tx example in L5.22-23
// (start command in, done pulse out).
// The whole frame {stop, data[7:0], start} sits in a 10-bit shift register and
// bit 0 drives the line, so the TX pin comes straight from a flip-flop (no glitches).
module uart_tx #(
    parameter CLK_FREQ = 50_000_000,
    parameter BAUD     = 115_200
) (
    input  wire       clk,
    input  wire       rst_n,
    input  wire       start,     // 1 cycle: send din (ignored while busy)
    input  wire [7:0] din,
    output wire       tx,        // UART_TXD pin, idle high
    output wire       busy,
    output reg        done       // 1 cycle after the stop bit has been sent
);

    localparam CLKS_PER_BIT = (CLK_FREQ + BAUD/2) / BAUD;
    localparam CNT_W        = 16;

    localparam IDLE = 1'b0,
               SEND = 1'b1;

    reg             state, nxt_state;
    reg [CNT_W-1:0] baud_cnt;
    reg [3:0]       bit_cnt;     // 0..9: start, 8 data bits, stop
    reg [9:0]       shreg;

    // FSM outputs
    reg load, shift, clr_baud, finish;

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
        load      = 1'b0;
        shift     = 1'b0;
        clr_baud  = 1'b0;
        finish    = 1'b0;
        case (state)
            IDLE: begin
                clr_baud = 1'b1;
                if (start) begin
                    load      = 1'b1;
                    nxt_state = SEND;
                end
            end
            SEND: begin
                if (full_bit) begin            // current bit has lasted one bit time
                    clr_baud = 1'b1;
                    shift    = 1'b1;
                    if (bit_cnt == 4'd9) begin // stop bit finished
                        finish    = 1'b1;
                        nxt_state = IDLE;
                    end
                end
            end
            default: nxt_state = IDLE;
        endcase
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

    // Frame shift register and bit counter. Ones shift in from the top,
    // so after the stop bit the line simply stays at the idle level 1.
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            shreg   <= 10'h3FF;
            bit_cnt <= 4'd0;
        end else if (load) begin
            shreg   <= {1'b1, din, 1'b0};
            bit_cnt <= 4'd0;
        end else if (shift) begin
            shreg   <= {1'b1, shreg[9:1]};
            bit_cnt <= bit_cnt + 1'b1;
        end
    end

    always @(posedge clk or negedge rst_n) begin
        if (!rst_n)
            done <= 1'b0;
        else
            done <= finish;
    end

    assign tx   = shreg[0];
    assign busy = (state == SEND);

endmodule
