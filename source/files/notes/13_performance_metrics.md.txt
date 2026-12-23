# Bộ metric đánh giá và tối ưu hiệu năng – 19/12/2026

Mục đích: đánh giá bộ phân loại SVM trên FPGA như một bộ tăng tốc phần cứng thực thụ, theo đủ các trục mà kỹ sư FPGA dùng để ra quyết định tối ưu. Tài liệu này **không** dựa trên bộ số đo cũ. Mọi số đều được thu lại từ công cụ hoặc đo mới, bằng script; không gõ tay.

- Số liệu: `results/perf_metrics/perf_metrics.json`
- Hình: `results/perf_metrics/figures/00…10_*.png`
- Chạy lại: mục 6

## 1. Khung metric

Hình `00_metric_taxonomy.png` vẽ 7 nhóm metric, mỗi metric ghi kèm công cụ đo ra nó.

| Nhóm | Metric | Định nghĩa / cách đo | Vì sao cần cho tối ưu |
|---|---|---|---|
| **Độ trễ & thông lượng** | Latency | số chu kỳ từ lúc core nhận mẫu đến lúc ra kết quả (mô phỏng, board) | thời gian phản hồi của một mẫu |
| | Initiation interval (II) | số chu kỳ tối thiểu giữa hai mẫu | quyết định thông lượng |
| | Thông lượng core | f / II (ở 50 MHz và ở Fmax) | trần tính toán |
| | Fmax | Timing Analyzer, góc Slow 85 °C | dư địa tăng clock |
| | RTT, thông lượng hệ thống | đo trên board qua UART | hiệu năng người dùng thật sự nhận được |
| **Đóng timing** | Setup / hold slack theo corner | 3 corner: Slow 85 °C, Slow 0 °C, Fast 0 °C | độ an toàn của timing |
| | Số mức logic, trễ cell và trễ dây | 30 đường xấu nhất, phân rã đường xấu nhất | biết chỗ nào cần pipeline |
| | MTBF mạch đồng bộ | `report_metastability` | độ tin cậy với ngõ vào bất đồng bộ |
| **Diện tích** | LE, thanh ghi, bộ nhân 9 bit, bit nhớ, chân | Fitter | chi phí tài nguyên |
| | Phân rã theo module | báo cáo phân cấp của Fitter | biết khối nào tốn nhất |
| **Công suất & năng lượng** | Công suất tĩnh / động / I/O | Power Analyzer (**ước lượng**) | ngân sách công suất |
| | Độ nhạy theo toggle rate | quét 6,25–50 % | độ tin cậy của ước lượng |
| | Năng lượng mỗi lần phân loại | công suất động của core / thông lượng | metric chuẩn của bộ tăng tốc |
| **Hiệu suất (dẫn xuất)** | Thông lượng / LE, / bộ nhân | | so sánh kiến trúc công bằng |
| | GOPS, GOPS/W | 24 phép toán mỗi lần phân loại (12 nhân + 12 cộng) | so với nền tảng khác |
| | Area × delay | LE × latency ở Fmax | đánh đổi diện tích – tốc độ |
| **Số học & độ chính xác** | Độ chính xác, P/R/F1 | mô hình bit-exact và board | chất lượng phân loại |
| | Nhãn đổi so với float, sai số điểm lớn nhất, biên quyết định nhỏ nhất | mô hình Python | chọn độ rộng bit |
| **Tính đúng & bền vững** | Khớp mô hình số nguyên, xử lý khung lỗi | board, mô phỏng | |
| | Số lần kiểm tra, mutation score | mô phỏng | chất lượng kiểm chứng |

## 2. Kết quả chính

### 2.1 Không gian thiết kế theo độ rộng bit

Hình `01_wordlength_design_space.png` và `02_pareto_area_throughput_energy.png`. Mỗi độ rộng có 2 kiến trúc, tổng 14 cấu hình, đều biên dịch bằng Quartus 20.1.1 với cùng cài đặt. Hệ số được sinh lại từ bộ hệ số thực và đã kiểm tra khớp từng bit với ba bộ đang dùng.

| DATA_W | Đúng / 150 | Nhãn đổi | LE parallel | LE shared | Bộ nhân shared | Fmax par / sh (MHz) | Năng lượng par / sh (nJ, ước lượng) |
|---|---|---|---|---|---|---|---|
| 4 | 82 | 70 | 146 | 185 | 0 | 178 / 138 | 0,055 / 0,197 |
| 6 | 117 | 31 | 298 | 300 | 1 | 118 / 108 | 0,086 / 0,242 |
| **8** | **142** | **0** | **532** | **384** | 3 | 94 / 136 | 0,123 / 0,274 |
| 10 | 142 | 0 | 812 | 435 | 8 | 105 / 126 | 0,082 / 0,288 |
| 12 | 142 | 0 | 1037 | 501 | 8 | 108 / 105 | 0,176 / 0,317 |
| 14 | 142 | 0 | 1457 | 580 | 8 | 97 / 90 | 0,155 / 0,397 |
| 16 (đang dùng) | 142 | 0 | 1739 | 670 | 8 | 88 / 101 | 0,178 / 0,404 |

- **8 bit là độ rộng nhỏ nhất giữ nguyên mọi nhãn.** So với 16 bit, core parallel giảm 69 % LE (1739 → 532) và core shared giảm 43 % LE (670 → 384), độ chính xác không đổi.
- Biên quyết định nhỏ nhất ở 8 bit là 0,090, trong khi sai số điểm lớn nhất là 0,307. Như vậy 8 bit vẫn đúng trên 150 mẫu, nhưng dư địa cho dữ liệu mới **mỏng hơn** so với 12–16 bit.
- **Core parallel dùng 0 bộ nhân nhúng.** Vì hệ số là hằng số, Quartus tạo bộ nhân hằng bằng logic. Core shared phải chọn hệ số qua bộ dồn kênh nên dùng bộ nhân 9 bit; ở 8 bit chỉ cần 3 bộ.

### 2.2 Diện tích

Hình `03_area_breakdown.png`.
- Ảnh parallel: 2196 LE (1,47 % thiết bị); ảnh shared: 1073 LE (0,72 %).
- Ở ảnh shared, **khối UART (323 LE) gần bằng cả core SVM (379 LE)**.
- Bên trong core parallel: cây cộng 365 LE, bộ nhân hằng 262 LE, argmax 145 LE.

### 2.3 Đóng timing

Hình `04_timing_closure.png`.
- Setup slack ở 50 MHz đều dương ở cả 3 corner: nhỏ nhất **6,31 ns** (parallel, Slow 85 °C). Hold slack nhỏ nhất **0,17 ns** (Fast 0 °C).
- **Đường tới hạn của cả hai core là từ thanh ghi tổng của cây cộng đến bộ so sánh 36 bit của argmax**: 17–18 mức logic, trễ dữ liệu 13,0–13,6 ns. Trong đó **trễ dây 7,5 ns lớn hơn trễ logic 5,3–5,9 ns**. Bộ nhân không nằm trên đường tới hạn.
- 9 chuỗi đồng bộ 2 FF (KEY, SW, UART_RXD). Thời gian ổn định khả dụng xấu nhất 34,0 ns. MTBF điển hình của từng chuỗi và của cả thiết kế **trên 1 tỉ năm**. Số này tính trên một bản sao có bật nhận diện mạch đồng bộ; ảnh `.sof` dùng trên board không đổi.

### 2.4 Công suất và năng lượng (ước lượng của công cụ)

Hình `05_power_energy.png`.
- **Công suất tĩnh 118,8 mW chiếm 66–70 % tổng công suất** của ảnh board. Công suất động của core chỉ 11,7 mW (shared) đến 19,6 mW (parallel).
- **Ước lượng rất nhạy với giả định hoạt động chuyển mạch:**
  - core parallel 16 bit: 8,9 mW (vectorless), 12,8 mW (toggle 6,25 %), 34,1 mW (toggle 50 %);
  - Quartus tự đánh giá độ tin cậy là "Low".
- Năng lượng mỗi lần phân loại ở 16 bit, 50 MHz: **parallel 0,18 nJ, shared 0,40 nJ**. Core shared tốn năng lượng hơn vì phải dồn kênh và mỗi mẫu chạy 3 chu kỳ.
- Năng lượng của core parallel không đơn điệu theo độ rộng (ví dụ 10 bit thấp hơn 8 bit). Đây là nhiễu của ước lượng vectorless, không nên đọc như xu hướng thật.

### 2.5 Hiệu suất, core 16 bit

Hình `06_efficiency.png`.

| | parallel | shared II 3 | shared II 4 |
|---|---|---|---|
| Thông lượng ở 50 MHz | 50 M/s | 16,7 M/s | 12,5 M/s |
| GOPS ở 50 MHz | 1,20 | 0,40 | 0,30 |
| Thông lượng / LE | **28,8 k/s** | 24,9 k/s | 18,7 k/s |
| GOPS/W (ước lượng) | **135** | 59 | 44 |
| Area × delay (LE·ns) | 59 176 | **39 845** | 42 099 |

Không có kiến trúc nào tốt hơn ở mọi trục. Core parallel hơn về thông lượng, thông lượng/LE và năng lượng. Core shared hơn về tổng LE và area × delay. Chế độ chồng lấn (OVERLAP = 1, II 3) tăng thông lượng 33 % so với không chồng lấn (OVERLAP = 0, II 4) mà không tốn thêm LE hay bộ nhân.

### 2.6 Số học và độ chính xác

Hình `11_accuracy.png` (độ chính xác) và `07_numerics_accuracy.png` (biên quyết định, P/R/F1, chọn C).

| Mức | Test (30) | Huấn luyện (120) | Toàn bộ (150) |
|---|---|---|---|
| Mô hình float | 27/30 = 90,0 % | 115/120 = 95,8 % | 142/150 = 94,67 % |
| Mô hình số nguyên Q4.12 | 27/30 | 115/120 | 142/150 |
| Board, core parallel | 27/30 | 115/120 | 142/150, cả 10 lần chạy |
| Board, core shared | 27/30 | 115/120 | 142/150, cả 10 lần chạy |
| Kiểm định chéo 5-fold (C = 1) | | 94,2 % ± 2,0 % | |

- **Phần cứng không làm mất độ chính xác nào.** 8 mẫu sai trên board **trùng hoàn toàn** với 8 mẫu sai của mô hình float, ở cả hai core: 56, 77, 134 (thuộc tập test) và 70, 83, 85, 119, 133 (thuộc tập huấn luyện). Tất cả đều là nhầm giữa versicolor và virginica.
- **Con số đáng tin để báo cáo là độ chính xác trên tập test: 90,0 %.** Con số 94,67 % có lẫn dữ liệu huấn luyện. Vì tập test chỉ có 30 mẫu, khoảng tin cậy 95 % (Wilson) của 90 % rất rộng: **74,4 % – 96,5 %**. Kiểm định chéo 5-fold (94,2 % ± 2,0 %) là ước lượng ổn định hơn cho mô hình.
- Trên board, 150 mẫu: precision / recall / F1 của versicolor là 0,94 / 0,90 / 0,92; virginica 0,90 / 0,94 / 0,92; setosa 1 / 1 / 1. Macro-F1 = 0,947.
- Cả 8 mẫu sai đều có biên quyết định âm ngay trên **mô hình float**. Đây là giới hạn của mô hình tuyến tính, không phải lỗi phần cứng.

### 2.7 Hệ thống trên board

Hình `08_system_link.png` và `09_bottleneck.png`. Đo trên **cả hai core**, 0 câu trả lời sai (mỗi core 10 500 câu trả lời).

- **RTT (đo đúng cách)** trên 1500 yêu cầu: parallel min 1,60 / trung vị **1,995** / p99 2,28 / max 3,00 ms; shared 1,64 / **1,996** / 2,90 / 3,80 ms. Truyền 14 byte trên dây mất 1,215 ms, phần còn lại khoảng 0,8 ms là của module USB-UART và hệ điều hành.
- **Phương pháp đo ảnh hưởng mạnh đến kết quả:** `flush()` gây ra các lần chậm khoảng 51–57 ms; gán lại `timeout` mỗi lần cộng thêm khoảng 1,5 ms. Lần đo trước đó trong cùng ngày (`board/board_measure.py`, trung vị 3,8 ms) mắc đúng hai lỗi này.
- **Gửi chồng yêu cầu:**
  - 1 yêu cầu một lúc: 499 mẫu/s;
  - 2 yêu cầu: 999 mẫu/s;
  - từ 3 trở lên: **1148 mẫu/s = 99,6 % giới hạn đường UART** (1152 mẫu/s). Độ trễ tăng tuyến tính theo số yêu cầu chồng (định luật Little).
- **Nút cổ chai là UART:** core parallel chạy 50–88 triệu mẫu/s, gấp khoảng **43 000–77 000 lần** hệ thống.

### 2.8 Chất lượng kiểm chứng

Hình `10_verification_quality.png`: 35/35 testbench PASS, 197 119 lần kiểm tra, 46/46 lỗi cố ý bị bắt.

## 3. Hướng tối ưu, xếp theo tác động (dựa trên số đo)

1. **Muốn tăng thông lượng hệ thống thì phải mở rộng đường truyền; tối ưu core vô ích.** Hệ thống đang chạy ở 99,6 % giới hạn UART. Các hướng có thể:
   - tăng baud (921 600 baud cho khoảng 9 200 mẫu/s, cần thử module CP2102);
   - rút gọn khung (đặc trưng 8 bit thì khung 6 byte thay vì 10);
   - dùng PCIe nối với CPU Atom có sẵn trên DE2i-150.

   Đổi khung UART ảnh hưởng tới Vũ và Khang, nên phải thống nhất trước.
2. **Giảm độ rộng xuống 8 bit (Q4.4):** −69 % LE (parallel), −43 % LE và 3 thay vì 8 bộ nhân (shared), không đổi nhãn. Cái giá là biên quyết định mỏng hơn. Có thể giữ khung 16 bit và chỉ cắt bit bên trong core.
3. **Nếu cần clock cao hơn 50 MHz:** thêm một tầng pipeline ở argmax (so s0 với s1 trước, so với s2 ở chu kỳ sau), hoặc thu hẹp độ rộng điểm trước khi so sánh. Đường tới hạn hiện nằm ở đây và chủ yếu là trễ dây. Ở 50 MHz thì không cần, vì setup slack còn 6,3 ns.
4. **Công suất:** công suất tĩnh chiếm ưu thế và cố định theo chip, nên tối ưu core chỉ chạm tới 7–20 mW động. Muốn có số tin cậy cần mô phỏng gate-level kèm file VCD hoặc đo dòng thật; chưa làm.
5. **Chọn kiến trúc:** muốn ít LE nhất thì chọn shared (II 3); muốn thông lượng/LE và năng lượng/mẫu tốt nhất thì chọn parallel. Ở 8 bit, area × delay của hai kiến trúc gần bằng nhau (16 912 và 16 914).

## 4. Chưa đo / giới hạn

- Metric hệ thống trên board đã đo cho cả hai core. Kết quả gần như trùng nhau (trung vị RTT chênh 0,001 ms; cả hai bão hòa ở 1148 mẫu/s), đúng như dự đoán khi UART là nút cổ chai.
- Công suất là **ước lượng** (độ tin cậy "Low"), chưa có VCD gate-level, chưa đo bằng thiết bị.
- Số của core lấy từ project "core only" (thanh ghi ở mọi cổng, chân ảo), đúng cách so sánh công bằng giữa các biến thể. Số của ảnh board ở mục 2.2–2.4 là thiết kế đầy đủ.

## 5. File

| File | Nội dung |
|---|---|
| `quartus/scripts/dse_wordlength.py` | Quét độ rộng bit: mô hình và 14 lần biên dịch (`build/quartus/dse_wl/`) → `results/fpga/standard/dse_wordlength.json` |
| `quartus/scripts/timing_detail.tcl` | Corner, 30 đường xấu nhất, phân rã đường xấu nhất, MTBF → `results/fpga/standard/timing/*.txt` |
| `quartus/scripts/power_mtbf_analysis.py` | Quét toggle rate trên bản sao (`build/quartus/pw_*`, `build/quartus/pw/`) và project MTBF (`quartus/mtbf_parallel/`) → `results/fpga/standard/power_mtbf.json` |
| `board/board_link_metrics.py` | RTT, so sánh cách đọc cổng, thông lượng theo số yêu cầu chồng → `analysis/link_<arch>.json` |
| `analysis/perf_metrics.py` | Gom toàn bộ metric → `results/perf_metrics/perf_metrics.json` và 12 hình trong `results/perf_metrics/figures/` |

## 6. Chạy lại

```powershell
python quartus\scripts\dse_wordlength.py                 # khoảng 15 phút (14 lần biên dịch)
cd quartus\iris_parallel; quartus_sta -t ..\..\quartus\scripts\timing_detail.tcl iris_parallel ..\..\analysis\timing\iris_parallel.txt; cd ..\..
cd quartus\iris_shared;   quartus_sta -t ..\..\quartus\scripts\timing_detail.tcl iris_shared   ..\..\analysis\timing\iris_shared.txt;   cd ..\..
python quartus\scripts\power_mtbf_analysis.py            # khoảng 10 phút
python board\board_link_metrics.py --port COM8 --arch shared --out analysis\link_shared.json       # board chạy core shared
python board\board_link_metrics.py --port COM8 --arch parallel --out analysis\link_parallel.json   # board chạy core parallel
python analysis\perf_metrics.py
```
