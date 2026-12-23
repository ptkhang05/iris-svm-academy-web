# Kiến thức nền cho dự án

Đọc từ trên xuống. Mỗi mục có: ý chính, ví dụ bằng số thật của dự án, và chỗ nó xuất hiện trong code. Ký hiệu `L5.18` = Lecture 5, slide 18. Những gì **không có trong slide** được ghi rõ để bạn biết phải tự giải thích.

---

## Phần A. Bài toán

### A1. Bộ dữ liệu Iris
150 bông hoa, 3 loài, mỗi loài 50 bông. Mỗi bông có 4 số đo (cm): x0 dài đài (sepal length), x1 rộng đài, x2 dài cánh (petal length), x3 rộng cánh. Nhãn: 0 = setosa, 1 = versicolor, 2 = virginica (thứ tự lớp này là quy ước của nhóm, mạch dùng đúng thứ tự đó).

Nhóm chia cố định 120 mẫu huấn luyện, 30 mẫu kiểm tra (`reference/iris_svm_de2_115/data/split_indices.json`, random_state 42, chia đều 10 mẫu mỗi loài).

### A2. SVM tuyến tính là gì
Với 2 loài, SVM tuyến tính tìm một "mặt phẳng" trong không gian 4 chiều để tách hai loài: `s = w0*x0 + w1*x1 + w2*x2 + w3*x3 + b`. Nếu `s > 0` thì thuộc loài A, ngược lại loài B. Việc **tìm** w và b (huấn luyện) làm trên PC bằng Python (phần của Vũ). FPGA chỉ làm việc **dùng** w và b để tính s (suy luận).

### A3. Ba loài: one-vs-rest (OvR)
Huấn luyện 3 bộ phân loại: "setosa hay không", "versicolor hay không", "virginica hay không". Mỗi bộ có 4 trọng số và 1 bias, tổng cộng 12 trọng số và 3 bias. Với một bông hoa:

```
s_k = w_k0*x0 + w_k1*x1 + w_k2*x2 + w_k3*x3 + b_k        k = 0, 1, 2      (báo cáo, công thức 3.1)
nhãn = k có s_k lớn nhất                                                   (công thức 3.2)
nếu hai điểm bằng nhau: chọn k nhỏ hơn                                      (quy ước của nhóm)
```
Vậy phần cứng cần: **12 phép nhân, cộng 4 tích với bias cho mỗi loài, và so sánh 3 số**.

### A4. Chuẩn hóa và "gộp chuẩn hóa" (folding)
Khi huấn luyện, mỗi đặc trưng được chuẩn hóa `z_i = (x_i - mu_i) / sigma_i`. Nếu FPGA phải làm phép trừ và phép chia này thì tốn mạch. Vì mô hình tuyến tính, có thể dồn phép chuẩn hóa vào hệ số trước (báo cáo, công thức 3.3):
```
w'_k,i = w_k,i / sigma_i          b'_k = b_k - sum_i( w_k,i * mu_i / sigma_i )
```
Khi đó `s_k = sum_i w'_k,i * x_i + b'_k` dùng thẳng số đo cm. Mạch của mình dùng hệ số **đã gộp** (file `rtl/generated/standard/*/coef_data.vh`), nên không có khối chuẩn hóa nào trên chip.

### A5. Độ chính xác hiện có
Với hệ số TẠM (từ gói tham khảo), mô hình số nguyên cho 27/30 đúng trên tập test và 142/150 trên toàn bộ, giống nhau ở 8, 12 và 16 bit (`results/model/standard/golden_summary.txt`). 3 mẫu test sai là giới hạn của mô hình tuyến tính, **không phải lỗi phần cứng**: mạch phải cho đúng nhãn mà mô hình cho, kể cả khi nhãn đó sai so với thực tế. Báo cáo, chương 4: "Exact RTL agreement with the fixed-point reference does not imply 100% flower-classification accuracy."

---

## Phần B. Số trong phần cứng

### B1. Số bù 2 (two's complement) (slide không dạy riêng, xem B7)
Một số có dấu N bit dùng bit cao nhất làm dấu. Với 4 bit: `0111` = 7, `0001` = 1, `1111` = -1, `1000` = -8. Phạm vi N bit: từ `-2^(N-1)` đến `2^(N-1)-1`. Đổi dấu: đảo bit rồi cộng 1.

**Mở rộng dấu** (sign extension): muốn đưa số 4 bit `1110` (-2) lên 8 bit mà vẫn là -2, phải chép bit dấu sang trái: `1111_1110`. Nếu thêm số 0 (`0000_1110`) thì thành +14, sai. Slide L3.34 dạy đúng việc này: `{8{offset[7]}, offset}`. Trong dự án: `adder_tree4.v` dòng `{{EXT_W{p0[PROD_W-1]}}, p0}`.

### B2. Số fixed-point Q4.12 (slide không dạy)
FPGA không có số thực. Ta dùng **số nguyên** và ngầm hiểu có một dấu phẩy cố định:
- Q4.12 = 16 bit có dấu, trong đó 4 bit phần nguyên (kể cả dấu) và 12 bit phần lẻ.
- Giá trị thực = số nguyên / 2^12 = số nguyên / 4096.
- Phạm vi: -8 đến 7,99976. Độ phân giải: 1/4096 ≈ 0,000244.

Ví dụ: 5,1 cm → 5,1 × 4096 = 20889,6 → làm tròn nửa lên → **20890** = `0x519A`. Đọc ngược: 20890/4096 = 5,10010 (sai số 0,0001).

Ba định dạng được thử (báo cáo, mục 3.2 "word-length exploration"):

| Định dạng | Tổng bit | Phần lẻ | Phạm vi | Độ phân giải | File hệ số |
|---|---|---|---|---|---|
| Q4.4 | 8 | 4 | -8 .. 7,9375 | 0,0625 | `rtl/generated/standard/q4_4/` |
| Q4.8 | 12 | 8 | -8 .. 7,996 | 0,0039 | `rtl/generated/standard/q4_8/` |
| Q4.12 | 16 | 12 | -8 .. 7,99976 | 0,00024 | `rtl/generated/standard/q4_12/` |

Lưu ý: số đo lớn nhất của Iris là 7,9 cm, nên Q4.x chỉ còn dư 0,1. Nếu hệ số chính thức của Vũ có trọng số lớn hơn 8 thì phải đổi định dạng (ghi trong `09_team_interface.md`).

### B3. Nhân hai số fixed-point
Q4.12 × Q4.12: nhân hai số nguyên 16 bit được số nguyên **32 bit**, và phần lẻ cộng lại: 12 + 12 = 24 bit lẻ, tức Q8.24. Không cần dịch hay làm tròn gì cả: giữ đủ 32 bit thì **không mất chính xác**.

Quy tắc độ rộng: tích của hai số N bit có dấu cần 2N bit. Trường hợp lớn nhất là (-2^(N-1)) × (-2^(N-1)) = 2^(2N-2), vẫn vừa 2N bit có dấu. Trong code: `mul_unit.v`, `output reg signed [2*DATA_W-1:0] p`.

### B4. Cộng 4 tích và bias (cây cộng: L4.18, module `addtree`)
Slide L4.18 có module `addtree` cộng 4 số 8 bit theo cây (`part1 = in1+in2`, `part2 = in3+in4`, rồi cộng hai phần), và mỗi tầng rộng thêm 1 bit ([8:0] rồi [9:0]). `adder_tree4` dùng đúng ý tưởng đó.
- Mỗi tích: 32 bit (Q8.24).
- Tổng 4 tích có thể lớn gấp 4 lần một tích, cần thêm 2 bit: 34 bit.
- Cộng bias cần thêm tối đa 1 bit: 35 bit.
- Dự án chọn `ACC_W = 2*DATA_W + 4 = 36` bit, dư 1 bit. `tb_adder_tree4` kiểm tra trường hợp xấu nhất (cả 4 tích đều cực đại, bias cực đại) vẫn không tràn.

**Bias phải cùng thang với tích**: tích ở Q8.24 nên bias cũng phải nhân 2^24. Ví dụ bias loài 0 là 1,0123, lưu thành 1,0123 × 2^24 = 16 984 109. Đó là lý do bias rộng 36 bit còn trọng số chỉ 16 bit.

### B5. So sánh không cần đổi thang
Ba điểm số đều ở cùng thang Q.24, nên so sánh trực tiếp ba số nguyên 36 bit là đủ. Không cần chia lại cho 2^24.

### B6. Ví dụ đầy đủ: mẫu Iris #0 = [5,1; 3,5; 1,4; 0,2] (setosa)

| | x0 | x1 | x2 | x3 |
|---|---|---|---|---|
| Q4.12 (thập phân) | 20890 | 14336 | 5734 | 819 |
| Q4.12 (hex) | 519A | 3800 | 1666 | 0333 |

| Loài | Trọng số (số nguyên) | Bias (×2^24) | 4 tích (Q8.24) | Điểm s_k | Giá trị thực |
|---|---|---|---|---|---|
| 0 | -1256, 3160, -1436, -3586 | 16 984 109 | -26 237 840; 45 301 760; -8 234 024; -2 936 934 | **24 877 071** | +1,483 |
| 1 | -513, -4058, 2084, -4283 | 45 712 095 | -10 716 570; -58 175 488; 11 949 656; -3 507 777 | -14 738 084 | -0,879 |
| 2 | -1039, -2458, 3506, 8583 | -72 662 024 | -21 704 710; -35 237 888; 20 103 404; 7 029 477 | -102 471 741 | -6,108 |

s0 lớn nhất, nên nhãn là 0 (setosa), đúng. Đây cũng là dòng đầu tiên của `tb/vectors/standard/vectors_q4_12.mem`:
`519a 3800 1666 0333 0017b980f fff1f1d5c ff9e467c3 0`. Điểm âm hiện ở dạng bù 2 36 bit, ví dụ `fff1f1d5c` = -14 738 084.

### B7. `signed` trong Verilog (slide chỉ nhắc qua ở L6.15)
- Khai báo `wire signed [15:0] a` thì Verilog hiểu a là số bù 2.
- **Quy tắc quan trọng nhất:** trong một biểu thức, chỉ cần **một** toán hạng là unsigned thì **cả biểu thức** tính như unsigned. Ví dụ nếu `b` unsigned thì `a * b` coi -1 là 65535. Đây đúng là lỗi cố ý `mul_unsigned_weight` trong `sim/run_mutation.py`: testbench bắt được 1506 lỗi.
- Một đoạn bit cắt ra (`x[7:0]`) và phép ghép `{...}` luôn là unsigned, kể cả khi x là signed.
- **Độ rộng theo ngữ cảnh:** Verilog mở rộng các toán hạng lên độ rộng của cả biểu thức (kể cả vế trái) **trước** khi tính. Hai bẫy đã gặp thật khi viết testbench:
  - truyền giá trị signed và unsigned vào cùng một task 128 bit: một bên được mở rộng dấu, bên kia được thêm 0, nên số âm báo sai lệch giả;
  - `~KEY[3:1]` truyền vào tham số 128 bit: KEY được mở rộng lên 128 bit **rồi mới đảo**, nên 125 bit cao thành 1.
  Cách tránh: lưu vào biến đúng độ rộng và đúng kiểu trước khi dùng.

---

## Phần C. Mạch số đồng bộ

### C1. Tổ hợp và tuần tự
- **Mạch tổ hợp:** đầu ra chỉ phụ thuộc đầu vào hiện tại (cộng, nhân, so sánh, mux). Trong Verilog: `assign` hoặc `always @(*)` với phép gán `=`.
- **Mạch tuần tự:** có nhớ, nhờ flip-flop (FF). Đầu ra đổi tại cạnh lên của clock. Trong Verilog: `always @(posedge clk ...)` với phép gán `<=`.

### C2. Clock và flip-flop
Board có dao động 50 MHz, tức một chu kỳ 20 ns. Mỗi cạnh lên, mọi FF chép giá trị ở đầu vào D sang đầu ra Q. Giữa hai cạnh, mạch tổ hợp có 20 ns để tính xong. Nếu không kịp thì mạch sai: đó là bài toán timing (C10).

### C3. Reset bất đồng bộ và enable (L4.12-16)
```verilog
always @(posedge clk or negedge rst_n) begin
    if (!rst_n)      p <= 0;        // reset: xảy ra ngay, không chờ clock
    else if (en)     p <= a * b;    // enable: chỉ nạp khi en = 1, không thì giữ giá trị
end
```
`rst_n` có chữ `_n` nghĩa là tích cực mức thấp (nhấn KEY[0] thì bằng 0). Enable giúp giữ nguyên thanh ghi khi không có mẫu, nhờ vậy bớt bit đổi trạng thái và bớt công suất động.

### C4. `=` và `<=` (L4.18-24)
- `<=` (non-blocking): mọi vế phải được đọc **trước**, rồi mới cập nhật cùng lúc. Dùng cho FF. Ví dụ `a <= b; b <= a;` đổi chỗ a và b, giống phần cứng thật.
- `=` (blocking): gán ngay, dòng sau thấy giá trị mới. Dùng cho mạch tổ hợp trong `always @(*)`.
- Quy tắc của dự án: tuần tự dùng `<=`, tổ hợp dùng `=`, không trộn lẫn.

### C5. Tránh latch (L4.32-37, L8.21)
Trong `always @(*)`, nếu có một nhánh không gán một biến thì biến đó phải "nhớ" giá trị cũ. Khi đó công cụ tạo ra **latch** (mạch nhớ không theo clock, thường là lỗi). Cách tránh mà dự án dùng ở mọi khối tổ hợp: **gán giá trị mặc định ở đầu khối**, rồi `case` có nhánh `default`. Ví dụ `controller.v`, `demo_rom.v`.

### C6. Máy trạng thái (FSM) (L5.14-21)
FSM gồm: thanh ghi trạng thái, logic tính trạng thái kế tiếp, và logic đầu ra. Quy tắc viết của slide L5.18, dự án tuân theo ở **cả 6 FSM** (`controller`, `uart_rx`, `uart_tx`, `frame_parser`, `resp_sender`, `infer_ctrl`):
1. Thanh ghi trạng thái nằm trong một `always` riêng, dùng `<=`.
2. Logic chuyển trạng thái và logic đầu ra nằm chung một `always @(*)`, dùng `=`.
3. Gán mặc định cho mọi đầu ra và cho `nxt_state` ở đầu khối.
4. `case` có `default` đưa về trạng thái giống sau reset.

**FSM điều khiển bộ đếm** (L5.19-21): trong UART, FSM không tự đếm. Nó phát lệnh (`clr_baud`, `shift`, ...) cho một bộ đếm nằm ở `always` riêng, và bộ đếm trả về tín hiệu `full_bit` để FSM quyết định. Cách chia này đúng như ví dụ "SM interacting with timer" trong slide.

Gói AI viết FSM gộp chung một `always` với thanh ghi dữ liệu, trái với L5.18. Đó là một lý do phải viết lại (`reference_review.md`).

### C7. Pipeline, latency, II (slide không dạy, cần tự giải thích)
- **Pipeline:** chia phép tính thành nhiều tầng, mỗi tầng kết thúc bằng một hàng FF. Mỗi tầng ngắn hơn, nên clock chạy được nhanh hơn, và nhiều mẫu nằm trong mạch cùng lúc ở các tầng khác nhau.
- **Latency:** số chu kỳ từ lúc mạch nhận mẫu đến lúc có kết quả. Parallel: 3 (nhân, cộng, argmax). Shared: 6.
- **II (initiation interval):** số chu kỳ tối thiểu giữa hai lần nhận mẫu. Parallel: 1. Shared: 3 (khi bật `OVERLAP`) hoặc 4.
- **Thông lượng** = f / II. Ở 50 MHz: parallel 50 triệu mẫu/s; shared 16,7 triệu mẫu/s (II 3) hoặc 12,5 triệu mẫu/s (II 4).
- **Cờ valid đi theo dữ liệu:** mỗi tầng có thêm 1 FF "valid" để biết dữ liệu ở tầng đó có thật hay không (`v1`, `v2` trong `iris_svm_parallel.v`).

### C8. Handshake valid/ready (slide không dạy)
Hai bên trao đổi dữ liệu:
- Bên gửi đặt dữ liệu lên dây và bật `valid_in = 1`.
- Bên nhận bật `ready_in = 1` khi rảnh.
- Mẫu được nhận **tại cạnh clock mà cả hai bằng 1**. Nếu `ready_in = 0`, bên gửi giữ nguyên dữ liệu và `valid_in` đến khi được nhận.
- Đầu ra: `valid_out = 1` trong đúng 1 chu kỳ, cùng lúc với `pred_class` và 3 điểm số của **cùng** mẫu đó.

Vì sao cần: core shared bận 3 chu kỳ cho mỗi mẫu, nên phải có cách báo "chưa nhận". Core parallel thì luôn sẵn sàng, nhưng dùng cùng giao diện để thay core cho nhau được (báo cáo, mục 3.6).

### C9. Metastability và mạch đồng bộ 2 FF (L2.5; mạch đồng bộ reset thì không có trong slide)
Slide L2.5 có đúng ví dụ này: tín hiệu `Sig` bất đồng bộ được "double flopped for meta-stability reasons", rồi qua thêm một FF thứ ba để bắt cạnh xuống (`start_bit = ~Sig_FF2 && Sig_FF3`, "start bit in protocol initiated by falling edge"). Dự án làm y như vậy: `sync_2ff` là 2 FF, còn `key_press` và `uart_rx` có thêm FF nhớ giá trị cũ để bắt cạnh xuống.

Công tắc, nút bấm, đường UART đổi giá trị vào lúc bất kỳ, không theo clock của FPGA. Nếu tín hiệu đổi đúng lúc cạnh clock, FF có thể rơi vào trạng thái lơ lửng (metastable) một lúc rồi mới về 0 hoặc 1. Cách xử lý chuẩn: cho tín hiệu qua **2 FF nối tiếp**. FF thứ nhất có thể lơ lửng, nhưng có trọn một chu kỳ (20 ns) để ổn định trước khi FF thứ hai lấy mẫu. Xác suất lỗi giảm xuống rất nhỏ. Trong dự án: `sync_2ff.v` dùng cho SW, KEY và UART_RXD.

**Đồng bộ reset** (`reset_sync.v`): reset được bật ngay khi nhấn (bất đồng bộ), nhưng **nhả ra theo cạnh clock**. Nếu mọi FF nhả reset vào một thời điểm ngẫu nhiên, một số FF thấy việc nhả trước cạnh clock, số khác thấy sau, và mạch khởi động lệch nhau.

### C10. Timing: setup, hold, slack, Fmax (L7.5-7, L7.17-22)
- **Setup:** dữ liệu phải ổn định trước cạnh clock một khoảng. Đường dài nhất (critical path) quyết định clock nhanh nhất.
- **Hold:** dữ liệu phải giữ thêm một chút sau cạnh clock.
- **Slack** = thời gian cho phép trừ thời gian thực tế. Slack ≥ 0 là đạt, âm là trượt.
- **Fmax:** tần số lớn nhất mà đường dài nhất vẫn đạt setup.
- `create_clock -period 20` báo công cụ rằng clock là 50 MHz (L7.5).
- `set_false_path`: báo công cụ **không cần** kiểm tra một đường. Dự án dùng cho các chân vào bất đồng bộ (đã có 2 FF bảo vệ) và các chân LED/HEX/UART TX (người nhìn hoặc PC lấy mẫu chậm). Xem chú thích trong `quartus/constraints/de2i150.sdc`. Slide dạy `set_input_delay`/`set_output_delay` (L7.6-7) cho giao tiếp đồng bộ; ở đây không có thiết bị ngoài nào chốt dữ liệu theo CLOCK_50, nên false path là mô tả đúng.

---

## Phần D. Ngoại vi trên board DE2i-150

### D1. UART 8N1 (L5.22-23)
Đường truyền nghỉ ở mức 1. Mỗi byte gồm: 1 **start bit** (0), 8 bit dữ liệu (bit thấp trước), 1 **stop bit** (1). "8N1" = 8 bit dữ liệu, không parity, 1 stop bit.

**Baud** = số bit mỗi giây. 115200 baud thì mỗi bit kéo dài 8,68 µs = 434 chu kỳ 50 MHz:
`CLKS_PER_BIT = 50 000 000 / 115 200 = 434,03`, làm tròn thành 434 (sai số 0,007 %). Cách tính giống ví dụ L5.22 (4 MHz / 57600 = 69).

Bộ thu lấy mẫu **ở giữa mỗi bit**: chờ nửa bit sau cạnh xuống của start bit, rồi cứ 434 chu kỳ lấy mẫu một lần. Nhờ vậy, nếu baud của PC lệch vài phần trăm thì điểm lấy mẫu vẫn nằm trong bit. `tb_uart_rx` thử lệch từ -3 % đến +3 %.

Bộ thu bắt đầu khi thấy **cạnh xuống** (1 chuyển sang 0), không phải khi thấy mức 0. Lý do: sau một lỗi khung hoặc khi rút cáp, đường truyền có thể nằm ở 0 lâu. Nếu bắt theo mức thì mạch sẽ "nhận" liên tục các byte rác. Testbench có ca "break" 30 bit để kiểm tra điều này.

### D2. RS-232 trên DE2i-150
Board dùng chip ZT3232 và đầu **DB9** (manual trang 45-46). Máy tính hiện nay không có cổng này, nên cần **cáp USB sang RS-232 (DB9)**. Chân FPGA: UART_RXD = PIN_B27, UART_TXD = PIN_H24, chuẩn 3,3 V.

### D3. LED 7 đoạn (L5.28-29)
Loại **anode chung**: một đoạn sáng khi chân của nó ở **mức 0** (manual trang 33). Thứ tự bit trên DE2i-150 (manual trang 34, Hình 3-11): HEX0[0] = đoạn a (trên cùng), [1] = b, [2] = c, [3] = d, [4] = e, [5] = f, [6] = g (giữa). Vì vậy mã trong code là `{g,f,e,d,c,b,a}`.

**Khác slide:** bảng ở L5.28 xếp `abc_defg`, tức a ở bit **cao** nhất, ngược với board. Nếu chép nguyên bảng slide thì số hiện sai. `tb_hex7seg` dựng mã mong đợi từ **tên đoạn** (ví dụ số 2 sáng các đoạn "abdeg") theo đúng nối dây của board, nên bắt được lỗi này (lỗi cố ý `hex_slide_bit_order`).

### D4. Nút bấm và công tắc
- KEY[3:0]: nhấn thì bằng 0, **đã có mạch Schmitt trigger chống dội** trên board (manual trang 30). Vì vậy dự án chỉ cần đồng bộ và bắt cạnh (`key_press.v`), không cần bộ chống dội. Gói AI có bộ chống dội 10 ms; trên board này là thừa.
- SW[17:0]: gạt lên bằng 1, **không chống dội** (manual trang 31). Dự án dùng SW như mức logic (chọn mẫu, chọn chế độ), chỉ đồng bộ 2 FF, không cần bắt cạnh.

---

## Phần E. Quy trình làm FPGA

### E1. Từ code đến board
1. **RTL** (Verilog) mô tả mạch.
2. **Mô phỏng** bằng ModelSim: testbench đưa tín hiệu vào và kiểm tra đầu ra. Chưa cần board.
3. **Analysis & Synthesis** (Quartus): biến code thành các phần tử logic (LE), FF, bộ nhân nhúng.
4. **Fitter:** đặt các phần tử lên vị trí cụ thể trên chip, nối dây, gán chân theo `.qsf`.
5. **Assembler:** tạo file `.sof`.
6. **Timing Analyzer:** kiểm tra mọi đường có đạt 50 MHz không (slack).
7. **Programmer:** nạp `.sof` qua cáp USB-Blaster (JTAG). `.sof` nằm trong RAM cấu hình, tắt nguồn là mất, nên không ghi vào flash của board mượn.

### E2. Testbench tự kiểm tra (L3.7-24, L6.11-21)
Testbench là module Verilog không có cổng, dùng để thử mạch. "Tự kiểm tra" nghĩa là testbench **tự so** đầu ra với giá trị đúng và in `PASS`/`FAIL` kèm số ca và số lỗi, không bắt người phải nhìn dạng sóng.
- **Mô hình tham chiếu:** chương trình tính kết quả đúng theo một cách **độc lập** với RTL. Ví dụ `tb_mul_unit` dùng phép nhân `integer`, `tb_hex7seg` dựng mã từ tên đoạn, còn `tb_iris_core` so với `model/standard/gen_data.py`.
- **Scoreboard:** hàng đợi lưu các mẫu đã được nhận. Mỗi lần `valid_out = 1` thì lấy mẫu đầu hàng ra so. Nhờ vậy kiểm tra được cả khi nhiều mẫu đang nằm trong pipeline.
- **Thử lỗi cố ý (mutation testing):** cố ý làm sai một dòng RTL, testbench phải báo FAIL. Nếu vẫn PASS thì testbench có lỗ hổng. Dự án làm việc này tự động cho 35 lỗi (`sim/run_mutation.py`).

### E3. Vì sao bản parallel không dùng bộ nhân nhúng nào
Trong bản parallel, mỗi bộ nhân nhân x với một **hằng số** (trọng số cố định của một loài). Nhân với hằng số có thể làm bằng dịch và cộng. Ví dụ x × 10 = (x << 3) + (x << 1). Quartus tự làm việc đó bằng LE, nên không cần bộ nhân nhúng. Bản shared thì mỗi bộ nhân nhận 3 trọng số khác nhau theo chu kỳ, không còn là hằng số, nên Quartus phải dùng bộ nhân thật. Chi tiết và số đo: `06_results.md`. Đây là điểm đáng nói với thầy, vì báo cáo mô tả là "12 bộ nhân so với 4 bộ nhân", trong khi thực tế tổng hợp cho kết quả khác.
