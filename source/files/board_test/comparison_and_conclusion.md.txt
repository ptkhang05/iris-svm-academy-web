# So sánh bản standard và bản optimized trên DE2i-150 (19/12/2026)

Board: Terasic DE2i-150 (EP4CGX150DF31C7). Build bằng Quartus Prime 20.1.1 Lite, nạp bằng Programmer 25.1std qua JTAG (chỉ `.sof`). Đường link PC: USB-UART CP2102 (COM8) cắm vào JP3. Cùng một board, một PC, một bảng chân (đã sửa `SW3` = `C2`) và một file `.sdc` cho mọi phép đo.

- `standard/`: code hiện tại (OvR LinearSVC, 16 bit, 12 phép nhân, khung 10 byte, 115200 baud).
- `optimized/`: bản tối ưu (LDA, 8 bit, dạng hiệu 8 phép nhân, khung 6 byte, 1,5 Mbaud).
- `comparison_figures/`: 8 hình; `comparison_data.json`: toàn bộ số liệu dùng trong file này.

## 1. Kết luận

| Nhóm | Chỉ số | Standard | Optimized | Thay đổi | Nguồn |
|---|---|---|---|---|---|
| **AI** | Độ chính xác trung bình, 200 lần chia 120/30, đúng độ rộng bit phần cứng | 93,73 % | **97,63 %** | **+3,9 điểm** (KTC 95 % +3,4…+4,4; hơn ở 137 lần chia, kém ở 6) | Python, mô hình số nguyên |
| AI | Tập test 30 mẫu của dự án (board) | 27/30 | **30/30** | +3 mẫu | Board |
| AI | 150 mẫu, 10 lượt (board) | 142/150 | **147/150** | +5 mẫu | Board |
| AI | BIST trên chip, xem trên HEX (150 / 30 mẫu) | `P142` / `P027` | `P147` / `P030` | | Board, Phong xác nhận (`P027` của standard chưa xem lại) |
| AI | Macro-F1 trên 150 mẫu | 0,947 | 0,980 | +0,033 | Board |
| Đúng đắn | Câu trả lời khớp mô hình số nguyên (T1 + T2 + 500 vector ngẫu nhiên) | 100 % | 100 % | = | Board |
| **Phần cứng** | LE toàn ảnh board | 2.193 | **891** | **−59 %** | Quartus |
| Phần cứng | Thanh ghi | 847 | 478 | −44 % | Quartus |
| Phần cứng | Bit bộ nhớ (ROM BIST) | 11.008 | 7.936 | −28 % | Quartus |
| Phần cứng | Fmax (Slow 85C), khoảng trên nhiều lần build | 73–86 MHz | **115–138 MHz** | khoảng +60 % | Quartus |
| Phần cứng | Core riêng: LE / Fmax | 1.739 / 88 MHz | 385 / 143 MHz | −78 % / +62 % | Quartus |
| Phần cứng | Công suất động lõi, vectorless (toggle 12,5 %) | 18,1 (30,7) mW | 7,9 (12,5) mW | khoảng −57 % | Ước lượng Quartus |
| Phần cứng | Tổng công suất, vectorless | 176,1 mW | 165,2 mW | −6 % (tĩnh 118,8 mW không đổi) | Ước lượng Quartus |
| Latency | Latency core | 3 chu kỳ = 60 ns | 3 chu kỳ = 60 ns | = | Board (chip tự đo) |
| **Hệ thống** | RTT một yêu cầu, trung vị / p99 / max | 1,995 / 3,01 / 4,03 ms | **0,996 / 1,22 / 2,27 ms** | **−50 %** | Board |
| Hệ thống | Thông lượng, từng yêu cầu một | 493 mẫu/s | 999 mẫu/s | ×2,0 | Board |
| Hệ thống | **Thông lượng duy trì** (300 lượt × 150 khung) | 1.136 mẫu/s | **21.354 mẫu/s** | **×18,8** | Board |
| Hệ thống | Tỉ lệ lỗi khung (45.000 khung) | 0 (< 6,7×10⁻⁵, 95 %), cả parallel và shared | 0 (< 6,7×10⁻⁵, 95 %) | = | Board |
| Hệ thống | Năng lượng mỗi lần phân loại ở thông lượng duy trì (tổng công suất / thông lượng) | 155 µJ | 7,7 µJ | ÷20 | Ước lượng + board |

Tóm lại:
- **Phần AI** mang lại cải thiện lớn nhất về độ chính xác. Đổi cách huấn luyện từ OvR LinearSVC sang LDA, mà không đổi kiểu phần cứng, tăng độ chính xác khoảng 4 điểm. Kết quả này chạm trần của bộ dữ liệu.
- **Phần cứng** (8 bit + dạng hiệu) cắt 59 % LE và khoảng 57 % công suất động, đồng thời tăng Fmax thêm khoảng 60 %. Đổi lại, độ chính xác giảm 0,5 điểm so với LDA 16 bit.
- **Cấu hình link** (khung 6 byte + 1,5 Mbaud) mang lại cải thiện lớn nhất về hệ thống: thông lượng tăng 18,8 lần, RTT giảm một nửa.
- Ở mọi cấu hình, **giới hạn hệ thống là đường link USB-UART, không phải logic FPGA**. Core xử lý được 50 triệu mẫu/s, đường yêu cầu trên chip 6,3 triệu mẫu/s, còn link chỉ khoảng 21 nghìn mẫu/s (hình f08).

## 2. Bộ metric đánh giá

| Nhóm | Metric | Cách đo |
|---|---|---|
| Đúng đắn | Câu trả lời khớp mô hình số nguyên (bit-exact) | Board: T1, T2, T3 (`board_measure.py`); mô phỏng: testbench |
| Độ chính xác | Test 30, toàn bộ 150, ma trận nhầm lẫn, macro-F1 | Board |
| Độ chính xác (thống kê) | Trung bình 200 lần chia ngẫu nhiên, KTC ghép cặp, trần (RBF SVM, QDA, kNN), LOO | Python (`opt_ai_select.py`) |
| Latency | Chu kỳ core (chip tự đo), RTT (min, p50, p95, p99, max) | Board |
| Thông lượng | Core (II), đường yêu cầu trên chip (chu kỳ/mẫu), link: từng yêu cầu, cửa sổ chồng 1–64, gửi dồn, duy trì | Thiết kế + mô phỏng `tb_bist_cycles` + board |
| Độ bền | Khung sai checksum / thiếu byte / byte rác; tỉ lệ lỗi khung trên 45.000 khung | Board (T4, `board_stress.py`) |
| Tài nguyên | LE, thanh ghi, bộ nhân 9 bit, bit bộ nhớ, chân | Quartus Fitter |
| Timing | Fmax, setup/hold slack | Quartus Timing Analyzer |
| Công suất | Tĩnh, động, I/O; quét toggle rate 6,25–50 % | Quartus Power Analyzer (ước lượng) |
| Hiệu quả | Năng lượng mỗi lần phân loại (core và toàn hệ thống) | Suy ra |

## 3. Các điểm tối ưu đã xác định

| # | Điểm | Thuộc | Phát hiện | Đã làm? |
|---|---|---|---|---|
| 1 | Cách huấn luyện mô hình | AI | OvR LinearSVC C=1 kém LDA (cũng tuyến tính) khoảng 4 điểm | Có: LDA |
| 2 | Độ rộng bit 16 → 8 | Phần cứng + AI | Với LDA, 8 bit chỉ mất 0,5 điểm; dưới 8 bit giảm nhanh (7 bit: 96,4 %, 6 bit: 94,6 %) | Có |
| 3 | 12 → 8 phép nhân (dạng hiệu s0−s2, s1−s2) | Phần cứng | Argmax chỉ phụ thuộc hiệu điểm số; bộ so sánh 36 bit → 17 bit (đường tới hạn cũ) | Có |
| 4 | Khung PC 10 → 6 byte | Giao thức | Thông lượng tỉ lệ nghịch với số byte mỗi khung | Có |
| 5 | Baud 115200 → 1,5 M | Cấu hình | Link là nút thắt; module CP2102 nhận tối đa 1,5 M | Có |
| 6 | Lỗi chân `SW3` (manual ghi sai) | Sửa lỗi | `W15` → `C2`; áp dụng cho cả hai bản, không tính là tối ưu | Có (cả hai bản) |
| 7 | Chỉ dùng 2 đặc trưng cánh hoa | AI | 4 phép nhân, nhưng kém LDA 4 đặc trưng khoảng 1,9–2,5 điểm | Không (đánh đổi xấu) |
| 8 | Core shared, II 6 → 3 | Phần cứng | Không đổi gì ở mức hệ thống vì link chậm hơn 5 bậc | Không |
| 9 | Thêm tầng pipeline để tăng Fmax | Phần cứng | Fmax đã gấp 2,3 lần clock 50 MHz; latency 60 ns không đáng kể so với RTT 1 ms | Không |
| 10 | Clock gating / giảm công suất tĩnh | Phần cứng | Công suất tĩnh 118,8 mW là của chip, chiếm 72 % và không đổi theo thiết kế | Không |
| 11 | Cách đọc cổng trên PC | Phần mềm PC | `flush()` và đổi timeout làm RTT tăng; script đã sửa từ trước | Có (từ trước) |

## 4. Kịch bản và kết quả đo, mỗi bước đổi một yếu tố

### 4.1 Phía AI (hình f01, f02)

Mọi mô hình đều đánh giá ở **đúng độ rộng bit** sẽ chạy trên phần cứng, trên 200 lần chia ngẫu nhiên 120/30, cùng các lần chia cho mọi ứng viên (so sánh ghép cặp).

| Mô hình | 16 bit | 8 bit | Ghi chú |
|---|---|---|---|
| OvR LinearSVC, 4 đặc trưng, C=1 (**standard**) | 93,73 % | 93,80 % | |
| OvR LinearSVC, C=10 | 95,47 % | 95,43 % | Tăng C giúp khoảng 1,7 điểm |
| OvR LinearSVC, 2 đặc trưng cánh hoa, C=10 | 95,65 % | 95,17 % | 4–6 phép nhân |
| LDA, 2 đặc trưng cánh hoa | 95,97 % | 95,72 % | |
| LDA, 3 đặc trưng | 97,07 % | 96,75 % | |
| Softmax logistic regression, C=100 | 97,28 % | 97,15 % | |
| **LDA, 4 đặc trưng (optimized)** | **98,12 %** | **97,63 %** | Tốt nhất trong mọi mô hình đã thử |
| Trần tham khảo, phi tuyến: RBF SVM / QDA / kNN | 95,8 / 97,6 / 95,1 % | – | Không cần phần cứng phức tạp hơn |

Trên cách chia của dự án: standard sai 8 mẫu [56, 70, 77, 83, 85, 119, 133, 134]; optimized sai 3 mẫu [70, 83, 133]. Hai mẫu 70 và 83 bị RBF SVM, LDA và kNN cùng phân loại sai ở phép thử leave-one-out, nên đó là giới hạn của dữ liệu.

### 4.2 Phía phần cứng, core riêng (hình f03)

Core có thanh ghi ở mọi cổng vào/ra, các cổng đều là virtual pin. Mỗi bước đổi đúng một yếu tố:

| Bước | LE | Thanh ghi | Fmax | Công suất động (vectorless) |
|---|---|---|---|---|
| C0 standard: OvR, 16 bit, 3 điểm số | 1.739 | 700 | 88,2 MHz | 8,92 mW |
| C1 + 8 bit | 532 (−69 %) | 326 | 94,4 MHz | 6,14 mW |
| C2 + hệ số LDA | 629 (+18 %) | 356 | 99,9 MHz | 4,37 mW |
| C3 + dạng hiệu (8 phép nhân, so sánh 17 bit) | **385 (−39 %)** | **249** | **142,6 MHz** | **3,49 mW** |

- Hệ số LDA lớn hơn và có nhiều bit 1 hơn, nên phép nhân hằng tốn thêm bộ cộng (+97 LE). Đây là cái giá của bước AI, và bước dạng hiệu bù lại.
- Cả bốn bước đều dùng **0 bộ nhân nhúng**: Quartus thay phép nhân với hằng số bằng mạch cộng.
- Năng lượng mỗi lần suy luận của core ở II = 1, 50 MHz: 0,178 nJ (C0), giảm còn 0,070 nJ (C3).

### 4.3 Toàn ảnh board (hình f04, f07)

| | Standard parallel | Standard shared | Optimized 1,5 M |
|---|---|---|---|
| LE | 2.193 | 1.070 | 891 |
| Thanh ghi | 847 | 619 | 478 |
| Bộ nhân 9 bit | 0 | 8 | 0 |
| Bit bộ nhớ | 11.008 | 11.008 | 7.936 |
| Fmax (bản build này) | 81,2 MHz | 74,7 MHz | 114,9 MHz |
| Fmax trên các bản build khác chỉ đổi baud | 73,0–85,5 MHz (5 bản) | – | 114,9–138,3 MHz (8 bản) |
| Công suất động, vectorless / toggle 12,5 % | 18,1 / 30,7 mW | 11,7 / 18,7 mW | 7,9 / 12,5 mW |
| Tổng công suất, vectorless | 176,1 mW | 170,4 mW | 165,2 mW |

Fmax dao động tới khoảng 20 MHz giữa các bản build cùng RTL, chỉ do Fitter đặt mạch khác nhau. Vì vậy chỉ nên so sánh **khoảng** Fmax, không so một con số.

### 4.4 Phía hệ thống, đo trên board (hình f05, f06, f08)

Tách riêng từng yếu tố:

| Cấu hình | Thay đổi so với hàng trên | Gửi dồn 150 khung | Giới hạn lý thuyết | RTT trung vị |
|---|---|---|---|---|
| Standard, 115200 | – | 1.133 mẫu/s | 1.152 | 1,995 ms |
| Optimized, 115200 | khung 10 → 6 byte (+ mô hình, 8 bit) | 1.895 mẫu/s (×1,67) | 1.920 | 1,993 ms |
| Standard, 921600 | chỉ đổi baud (so với hàng 1) | 8.748 mẫu/s | 9.216 | 0,979 ms |
| Optimized, 921600 | | 13.816 mẫu/s | 15.360 | 0,997 ms |
| **Optimized, 1,5 M** | | **19.753** (duy trì 21.354) mẫu/s | 25.000 | 0,996 ms |

Tất cả các cấu hình trên đều PASS toàn bộ phép đo (T1–T5): 0 câu trả lời sai, 0 mất, 0 sai latency.

Dò baud trên board:
- 115200, 230400, 460800, 921600 và 1,5M đều chạy tốt.
- 1M và 2M: board không trả lời.
- 3M: Windows từ chối mở cổng ("The parameter is incorrect").

Nhiều khả năng module CP2102 chỉ hỗ trợ một bảng baud cố định và tự đổi 1M, 2M sang mức khác. Mình **chưa xác minh** được nguyên nhân chính xác.

## 5. Đánh đổi

| Đánh đổi | Mức độ |
|---|---|
| 8 bit thay vì 16 bit | −0,49 điểm độ chính xác trung bình (98,12 → 97,63 %); trên cách chia dự án không đổi (147/150) |
| Đầu vào Q4.4 | Độ phân giải 0,0625 cm, tối đa 7,94 cm. Iris lớn nhất 7,9 cm, nên còn rất ít dư; dữ liệu đo khác (lớn hơn 7,94 cm) sẽ bị bão hòa |
| Dạng hiệu | Core không còn xuất 3 điểm số riêng, chỉ xuất d0, d1 và nhãn; scoreboard phải so d0, d1 |
| Đổi mô hình sang LDA | Thay hệ số của Vũ; cần nhóm thống nhất. LDA không có siêu tham số C |
| Khung 6 byte, 1,5 Mbaud | Chương trình PC cũ không dùng được; cần adapter chạy được 1,5 M. 921600 là mức an toàn hơn, chuẩn và phổ biến: 13.816 mẫu/s, 0 lỗi trên 45.000 khung |
| Latency | Không đổi: 3 chu kỳ |

## 6. Còn tối ưu thêm được không, giới hạn ở đâu

| Hướng | Giới hạn hiện tại | Còn tối ưu được? |
|---|---|---|
| Độ chính xác | LDA 98,1 % ≈ trần của mọi mô hình đã thử, kể cả phi tuyến; 2 mẫu không tách được bằng 4 đặc trưng này | Gần như không. Muốn hơn phải có thêm đặc trưng hoặc dữ liệu, không phải phần cứng |
| Độ rộng bit | 8 bit là điểm gãy; 7 bit −1,2 điểm, 6 bit −3,0 điểm | Không có lợi: ở 8 bit core đã chỉ còn 385 LE |
| Diện tích | Ảnh board 891 LE = 0,6 % chip; phần lớn là UART, ROM, hiển thị | Chỉ có ý nghĩa nếu chuyển sang chip nhỏ hơn |
| Fmax / latency logic | 115–138 MHz so với clock 50 MHz; core 60 ns | Không cần: chậm hơn RTT tới 16.000 lần |
| RTT | Sàn khoảng 1 ms = một frame USB full-speed của CP2102; dây truyền ở 1,5 M chỉ mất 0,067 ms | Chỉ hạ được nếu đổi link: USB high-speed (FT232H, microframe 125 µs) hoặc PCIe |
| Thông lượng | Link: 25.000 mẫu/s ở 1,5 M; đo được 21.354 | (a) Khung gộp nhiều mẫu, 4 byte/mẫu: khoảng +50 %; (b) adapter 3 Mbaud: ×2; (c) **PCIe x1 tới CPU Atom trên chính board DE2i-150**: tới hàng chục triệu mẫu/s. Khi đó đường yêu cầu trên chip (8 chu kỳ/mẫu, 6,3 M/s) thành nút thắt, cần phát mẫu liên tục để dùng hết II = 1 của core (50 M/s) |
| Phần mềm PC | Gửi/nhận từng khung bằng Python chỉ đạt 5.000–7.400 mẫu/s; gửi theo khối đạt 21.354 | Gửi theo khối (đã dùng trong phép đo duy trì) |
| Công suất | Tĩnh 118,8 mW = 72 % tổng, cố định theo chip; động còn 7,9 mW | Không đáng kể; số liệu là ước lượng, board không có điểm đo dòng lõi |

## 7. Lưu ý về độ tin cậy

- LDA được chọn sau khi so trên cùng 200 lần chia, nên có thể thiên lệch nhẹ do chọn mô hình. Tuy vậy chênh lệch lớn (+3,9 điểm, hơn ở 137/200 lần chia), và tập test cố định 30/30 cũng khớp.
- Tập test 30 mẫu quá nhỏ để kết luận: 1 mẫu đã bằng 3,3 điểm. Số trung bình trên 200 lần chia mới là căn cứ chính.
- Công suất là **ước lượng** của Quartus Power Analyzer, không phải số đo.
- BIST và chế độ độc lập đã được Phong xác nhận bằng mắt trên board cho **cả hai bản**: standard `P142`, `L-03`, mẫu 4 ra ` C-1`; optimized `P147`, `L-03`, `P030`, ` C-0`/` C-1`/` C-2` (`standard/manual_board_check.md`, `optimized/manual_board_check.md`).
- Bản optimized đổi mô hình (của Vũ), khung UART và tốc độ link (chương trình PC). Bản này là **biến thể thử nghiệm**. Bản standard vẫn là bản chính thức cho đến khi nhóm thống nhất.

## 8. Chạy lại

```sh
# AI (môi trường week2 có scikit-learn)
reference/week2/.venv/Scripts/python.exe -I model/optimized/opt_ai_select.py
python model/optimized/gen_opt_data.py
# mô phỏng (ModelSim, từ thư mục gốc dự án)
vsim -c -do "do sim/do/optimized/run_opt.do; quit -f"
# Quartus
python quartus/scripts/run_quartus_opt.py            # 16 project
python quartus/scripts/power_opt_compare.py opt_b1500000
# board (SW4 = 0, SW0 = 0)
sh board/board_run_opt.sh opt_b1500000 opt opt 1500000
python board/board_stress.py --port COM8 --proto opt --baud 1500000 --bursts 300 --out <file>
# hình và số liệu so sánh
python analysis/opt_compare.py
```
