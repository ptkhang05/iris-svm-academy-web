# Bản optimized – đo trên board ngày 19/12/2026 (biến thể thử nghiệm)

Thiết kế: LDA 4 đặc trưng, Q4.4 8 bit, dạng hiệu d0 = s0−s2, d1 = s1−s2 (8 phép nhân, so sánh 17 bit), khung PC 6 byte `AA x0 x1 x2 x3 XOR` (int8). Giao diện board, chế độ, LED, HEX giống standard; BIST hiện `P147` (150 mẫu) / `P030` (30 mẫu). Code: `rtl/common/`, `rtl/optimized/`; mô hình: `model/optimized/`.

Ảnh chính: `opt_b1500000` (1,5 Mbaud), checksum Quartus `0x007B2CEE`.

| Chỉ số | Kết quả | File |
|---|---|---|
| 30 mẫu test / 150 mẫu × 10 lượt | 30/30, 147/150 | `measurements/opt_b1500000/results.json` |
| Khớp mô hình số nguyên | 100 % | `results.json` |
| Latency do chip đo | 3 chu kỳ = 60 ns | `samples.csv` |
| RTT trung vị / p99 | 0,996 / 1,22 ms | `link.json` |
| Thông lượng duy trì, 45.000 khung | 21.354 mẫu/s, 0 lỗi | `stress.json` |
| BIST, `L-03`, `P030`, chế độ độc lập | đúng cả (Phong xác nhận) | `manual_board_check.md` |

Quét baud (`measurements/opt_b*`): 115200, 230400, 460800, 921600, 1,5M chạy, 0 lỗi; 1M và 2M không trả lời; 3M bị driver từ chối. `opt_b921600` cũng có `stress.json` (13.634 mẫu/s, 0 lỗi).

`fpga_reports/`: báo cáo Quartus của các ảnh 115200 / 921600 / 1,5M. Tổng hợp mọi build (gồm phân tích core C0–C3): `results/fpga/optimized/`. Kết quả chọn mô hình: `results/model/optimized/`.

Bản này đổi mô hình, khung UART và tốc độ link, nên cần nhóm (Vũ, Khang) thống nhất trước khi thay bản standard.
