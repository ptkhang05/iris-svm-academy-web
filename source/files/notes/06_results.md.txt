# Kết quả đo: tài nguyên, timing, so sánh, cải tiến

> **Cập nhật 2026-12-16.** Top đã đổi sang giao diện của bản chạy board (`12_board_run_and_refactor.md`). Số liệu mục 1 và 1.1 dưới đây là của **top cũ** (SW17, 108 chân), giữ lại để đối chiếu. Số mới của các file nạp: `12_board_run_and_refactor.md` mục 4 và `results/fpga/standard/results_summary.md`. Số đo mức core (mục 2 trở đi) không đổi vì RTL của core không đổi (đã biên dịch lại, cùng kết quả).

Mọi con số dưới đây lấy từ báo cáo Quartus vừa biên dịch (tạo bằng `python quartus/scripts/run_quartus.py`), bảng tổng hợp ở `results/fpga/standard/results_summary.md`. Báo cáo gốc của từng project:
- `quartus/<project>/output_files/<project>.fit.summary`: tài nguyên;
- `<project>.sta.rpt` và `.sta.summary`: Fmax, slack;
- `<project>.pow.summary`: công suất.

Điều kiện chung: Quartus Prime 20.1.1 Build 720 Lite Edition, chip EP4CGX150DF31C7, ràng buộc clock 20 ns (50 MHz), cùng hệ số TẠM, cùng cài đặt mặc định. **Công suất là ước lượng của Power Analyzer** (không có file hoạt động, dùng tỉ lệ đảo bit mặc định), không phải đo thật. Kết quả trên board: **CHỜ BOARD**.

## 1. Ba file nạp cho board

| Project | LE | Thanh ghi | Phần tử nhân 9 bit | Chân | Fmax (Slow 1200mV 85C) | Setup slack xấu nhất | Hold slack xấu nhất | Công suất tổng (ước lượng) |
|---|---|---|---|---|---|---|---|---|
| iris_parallel | 2 130 | 801 | 0 | 108 | 107,47 MHz | +10,695 ns | +0,174 ns | 196,43 mW |
| iris_shared | 995 | 573 | 8 | 108 | 98,06 MHz | +9,802 ns | +0,175 ns | 205,62 mW |
| board_io_test | 261 | 159 | 0 | 108 | 162,58 MHz | +13,849 ns | +0,176 ns | 169,68 mW |

- **Timing đạt ở 50 MHz** cho cả ba (NFR-04): slack setup và hold đều dương ở mọi corner của Timing Analyzer.
- **108 chân đều gán từ manual** (NFR-09). Không còn cảnh báo 169085 (chân chưa gán).
- **0 critical warning** ở cả ba project.
- **0 latch:** báo cáo Analysis & Synthesis không có mục latch nào.
- File nạp: `build/quartus/sof/iris_parallel.sof`, `iris_shared.sof`, `board_io_test.sof`.
- Phần lớn công suất là công suất tĩnh của chip lớn (khoảng 130 mW kể cả khi gần như trống). Phần động của core rất nhỏ (mục 3).

### 1.1 Ký duyệt timing (timing sign-off, phần trước đây của Khang)

Slack xấu nhất theo từng corner, đọc từ `quartus/<project>/output_files/<project>.sta.summary` (đơn vị ns, ràng buộc 20 ns):

| Kiểm tra | iris_parallel: Slow 85°C / Slow 0°C / Fast 0°C | iris_shared: Slow 85°C / Slow 0°C / Fast 0°C |
|---|---|---|
| Setup | 10,695 / 11,512 / 15,218 | 9,802 / 10,578 / 14,902 |
| Hold | 0,392 / 0,343 / 0,174 | 0,393 / 0,345 / 0,175 |
| Recovery (nhả reset) | 12,506 / 13,130 / 15,842 | 13,406 / 13,971 / 16,452 |
| Removal | 6,609 / 5,930 / 3,466 | 5,365 / 4,804 / 2,819 |
| Minimum pulse width | 9,772 / 9,768 / 9,313 | 9,509 / 9,521 / 9,287 |

- **Đường chưa ràng buộc: 0.** Mục "Unconstrained Paths Summary" của `.sta.rpt` cho cả 3 project: 0 clock chưa ràng buộc, 0 cổng vào/ra chưa ràng buộc. Báo cáo dự án yêu cầu "resolve unconstrained paths" (mốc tuần 6), nay đã đạt.
- **Đường tới hạn** (trích bằng `quartus/scripts/timing_paths.tcl`, kết quả ở `output_files/critical_paths.txt`):
  - parallel: từ thanh ghi tích (`mul_unit`) qua cây cộng 36 bit tới `adder_tree4.sum`, data path 9,211 ns;
  - shared: từ `adder_tree4.sum` qua 2 bộ so sánh 36 bit tới `argmax3.pred_class`, data path 10,083 ns.
  Cả hai khớp với phân tích tầng pipeline trong `03_architecture.md`: mỗi tầng chỉ có một khối số học lớn.
- **Gộp thanh ghi (register merging):** đường xấu nhất của parallel đi từ thanh ghi tích của **lớp 1** sang cây cộng của **lớp 2**. Báo cáo Analysis & Synthesis giải thích lý do: `class_score:u_class2|mul_unit:u_mul1|p[2]` được ghi "Merged with ... u_class1|mul_unit:u_mul1|p[2]". Các tích x1·w của nhiều lớp có bit thấp giống nhau nên Quartus chỉ giữ một thanh ghi; tổng cộng **92 thanh ghi** bị gộp. Đây là tối ưu hợp lệ, kết quả mô phỏng không đổi.
- **Reset:** recovery và removal đều dương, tức `rst_n` sau `reset_sync` nhả kịp trong một chu kỳ ở mọi corner.

### 1.2 Hình dùng cho báo cáo

Tạo bằng `python analysis/make_figures.py` từ chính các lần mô phỏng (VCD trong `results/verification/wave/`) và từ `results/fpga/standard/results_summary.md`. Mỗi hình có SVG (vector) và PNG (chèn vào Word):

| File (`notes/figures/`) | Nội dung |
|---|---|
| `wave_parallel_pipeline` | core parallel: handshake ở c0, v1, v2, valid_out ở c3; score0 của mẫu 0 = 24 877 071 (khớp ví dụ tính tay ở `01_foundations.md` B6) |
| `wave_shared_overlap` | core shared: trạng thái IDLE/MUL0/MUL1/MUL2, ready_in lên ở c0, c3, c6 (II 3), valid_out ở c6 (latency 6) |
| `wave_uart_rx_byte` | uart_rx ở 115200 baud: start, 8 lần lấy mẫu ở giữa bit, valid ở giữa stop bit |
| `wave_top_pc_frame` | de2i150_top ở chế độ PC: 10 byte vào, frame_valid, handshake với core, send_resp, 4 byte ra |
| `chart_le_vs_word_length` | LE của hai core ở 8, 12, 16 bit (số liệu như bảng mục 4) |

## 2. So sánh hai kiến trúc ở mức core

Để so sánh công bằng, mỗi core được bọc bằng `quartus/wrappers/core_synth_wrap.v`: thêm một hàng thanh ghi ở đầu vào và đầu ra, mọi cổng dữ liệu là virtual pin. Nhờ vậy số đo chỉ phản ánh core, mọi đường đều là từ thanh ghi đến thanh ghi, và mỗi lần chỉ đổi **một** yếu tố (`ARCH`, `OVERLAP` hoặc `DATA_W`).

| Core | Định dạng | LE | Thanh ghi | Phần tử nhân 9 bit | Fmax | Latency / II | Thông lượng ở 50 MHz | Công suất động core (ước lượng) |
|---|---|---|---|---|---|---|---|---|
| parallel | Q4.12 | 1 739 | 700 | **0** | 88,16 MHz | 3 / 1 | 50,0 triệu mẫu/s | 8,92 mW |
| shared, OVERLAP=1 | Q4.12 | 670 | 465 | **8** | 100,89 MHz | 6 / 3 | 16,7 triệu mẫu/s | 6,73 mW |
| shared, OVERLAP=0 | Q4.12 | 670 | 465 | 8 | 95,49 MHz | 6 / 4 | 12,5 triệu mẫu/s | 6,79 mW |

### Đọc kết quả
1. **Parallel không dùng bộ nhân nhúng nào.** Mỗi phép nhân trong bản parallel có một thừa số là **hằng số**, nên Quartus làm phép nhân bằng dịch và cộng trong LE. Bản shared nhân với trọng số đổi theo từng chu kỳ, nên dùng 4 bộ nhân 18×18 (8 phần tử 9 bit). Kết luận cần ghi vào báo cáo: phép so sánh thật là "12 phép nhân hằng làm bằng LE, II 1" với "4 bộ nhân nhúng, II 3", **không phải** "12 bộ nhân với 4 bộ nhân". Báo cáo mục 3.2 đã cảnh báo trước điều này ("multiplication counts describe the algorithmic architecture, not the number of physical DSP blocks"), và giờ có số đo xác nhận.
2. **Diện tích và tốc độ** (L7.3, L8.27-31): shared dùng ít hơn 2,6 lần LE (670 so với 1 739) và ít hơn 1,5 lần thanh ghi, đổi lại thông lượng chỉ bằng 1/3.
3. **Fmax:** cả hai dư nhiều so với 50 MHz. Fmax của parallel thấp hơn vì phép nhân hằng làm bằng LE tạo chuỗi cộng dài hơn một bộ nhân nhúng. Fmax không ảnh hưởng thông lượng thực vì board chạy cố định 50 MHz.
4. **Công suất động** (ước lượng): parallel 8,92 mW, shared 6,73 mW. Con số chỉ tham khảo, vì dùng tỉ lệ đảo bit mặc định, không theo dữ liệu thật.

## 3. Cải tiến có số đo trước và sau: chồng lấn mẫu ở core shared

| | Trước (OVERLAP=0) | Sau (OVERLAP=1) | Thay đổi |
|---|---|---|---|
| II | 4 chu kỳ | 3 chu kỳ | -25 % |
| Thông lượng ở 50 MHz | 12,5 triệu mẫu/s | 16,7 triệu mẫu/s | **+33 %** |
| Latency | 6 | 6 | không đổi |
| LE | 670 | 670 | không đổi |
| Thanh ghi | 465 | 465 | không đổi |
| Phần tử nhân 9 bit | 8 | 8 | không đổi |
| Fmax | 95,49 MHz | 100,89 MHz | chênh lệch do vị trí đặt mạch, cả hai dư xa 50 MHz |

- **Chỉ đổi một yếu tố:** tham số `OVERLAP`, tức một dòng logic `ready` ở trạng thái MUL2 (`rtl/standard/controller.v`). Mọi thứ khác giữ nguyên: device, công cụ, hệ số, vector, ràng buộc.
- **Kiểm chứng đúng:** cả hai bản khớp 100 % với mô hình trên 250 vector (`core_shared_q4_12`, `core_shared_overlap0_q4_12` trong `results/verification/results.txt`).
- **Vì sao không tốn thêm logic:** bộ nhân vốn rảnh trong chu kỳ IDLE. Chồng lấn chỉ cho phép nạp mẫu mới ở chu kỳ cuối của mẫu cũ. Thanh ghi điểm không bị ghi đè sớm (bảng thời gian trong `03_architecture.md`).
- **So với gói tham khảo** (shared4, II 6): đo thăm dò trong `reference_review.md` cho 489 LE, 8 phần tử nhân, 97,5 MHz. Điều kiện đo khác (không có wrapper, không có virtual pin), nên **không** dùng để so sánh chính thức. Về chu kỳ thì chắc chắn: II 6 xuống 3, tức thông lượng gấp đôi.

## 4. Độ rộng bit (word-length exploration, báo cáo mục 3.2)

| Định dạng | Core | LE | Thanh ghi | Phần tử nhân 9 bit | Fmax | Độ chính xác (mô hình số nguyên) |
|---|---|---|---|---|---|---|
| Q4.4 (8 bit) | parallel | 532 | 326 | 0 | 94,37 MHz | test 27/30, toàn bộ 142/150 |
| Q4.8 (12 bit) | parallel | 1 037 | 512 | 0 | 107,78 MHz | 27/30, 142/150 |
| Q4.12 (16 bit) | parallel | 1 739 | 700 | 0 | 88,16 MHz | 27/30, 142/150 |
| Q4.4 (8 bit) | shared | 384 | 267 | 3 | 136,22 MHz | 27/30, 142/150 |
| Q4.8 (12 bit) | shared | 501 | 360 | 8 | 104,65 MHz | 27/30, 142/150 |
| Q4.12 (16 bit) | shared | 670 | 465 | 8 | 100,89 MHz | 27/30, 142/150 |

- **Với hệ số TẠM, cả 3 độ rộng cho cùng độ chính xác.** Q4.4 giảm LE của parallel 3,3 lần so với Q4.12 (532 so với 1 739). LE của parallel tăng xấp xỉ theo bình phương độ rộng, đúng với bộ nhân làm bằng logic.
- **Bản shared 8 bit chỉ dùng 3 phần tử nhân 9 bit cho 4 phép nhân 8×8:** Quartus suy ra đủ 4 khối `lpm_mult` (Analysis & Synthesis report) nhưng làm một khối bằng logic. Mình chưa xác minh khối nào.
- **Rủi ro của Q4.4:** phạm vi chỉ đến 7,9375, độ phân giải 0,0625. Với hệ số chính thức của Vũ phải kiểm tra lại cả độ chính xác lẫn nguy cơ tràn (`09_team_interface.md`, V1).
- Board hiện dùng Q4.12 vì khung UART 16 bit. Nếu nhóm chọn Q4.8 cho board, cần thêm bước đổi Q4.12 sang Q4.8 (dịch phải 4 bit, có làm tròn) ở `frame_parser` hoặc đổi khung truyền.

## 5. Các cảnh báo còn lại của Quartus (đều có lý do)

| Mã | Nội dung | Vì sao chấp nhận |
|---|---|---|
| 21074 / 15610 | 14 chân vào không dùng: KEY[3:2], SW[16:5] | Cố ý: cổng top khai báo đủ để file chân thống nhất và dễ dùng thêm công tắc sau này |
| 13024 / 13410 | Chân ra cố định 0/1: LEDR[16:8], HEX1, HEX4 | Cố ý để tắt |
| 15714 | Thiếu khai báo cường độ dòng ra và tốc độ sườn (slew rate) | Quartus dùng giá trị mặc định; đủ cho LED, HEX và UART 115200 |
| 169177 | 3 chân 3,3 V và 2,5 V phải theo AN 447 | Thông báo chung về giới hạn điện áp vào của Cyclone IV; mức điện áp do thiết kế board của Terasic quyết định |
| 292013 | LogicLock cần license đầy đủ | Bản Lite; dự án không dùng LogicLock |
| 222013, 215044 | Power Analyzer: không có mô hình nhiệt board, không tính được tỉ lệ đảo bit cho vài node | Chỉ ảnh hưởng ước lượng công suất (đã ghi là ước lượng) |

Cảnh báo cắt bit 10230 ở `class_score.v` đã được sửa (tham số `CLASS` khai báo 2 bit), không còn trong lần biên dịch này.

## 6. Ứng viên cải tiến tiếp theo (để Phong chọn)

| Hướng | Công sức | Lợi ích dự kiến | Ghi chú |
|---|---|---|---|
| Đã làm: shared II 4 → 3 | nhỏ | +33 % thông lượng, 0 LE | có số đo ở mục 3 |
| Giảm 12 phép nhân xuống 8 (chỉ tính s0-s2 và s1-s2) | vừa | parallel bớt khoảng 1/3 phép nhân hằng; shared bớt 1 trong 3 lượt (II có thể còn 2) | Core không xuất được 3 điểm riêng nữa, phải thống nhất với Khang về scoreboard |
| Chọn Q4.8 cho board | vừa | parallel giảm khoảng 40 % LE | Cần đổi khung UART hoặc thêm bước làm tròn; chờ hệ số của Vũ |
| Nhân hằng bằng CSD viết tay | vừa | Thực tế Quartus **đã** tự làm phép nhân hằng bằng logic (mục 2). Lợi ích còn lại cần đo, có thể rất nhỏ | Nên đo bản Quartus tự làm trước khi viết tay |
| Thêm pipeline để tăng Fmax | nhỏ | Không cần ở 50 MHz | Chỉ có ý nghĩa nếu tăng clock bằng PLL |
| Đo công suất có dữ liệu thật (xuất VCD từ mô phỏng làm activity file) | vừa | Số công suất đáng tin hơn so với vectorless | Phần mở rộng, ngoài slide |
