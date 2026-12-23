# Bản standard – đo trên board ngày 19/12/2026

Thiết kế: OvR LinearSVC (C=1), 4 đặc trưng, Q4.12 16 bit, 3 điểm số (12 phép nhân), khung PC 10 byte, 115200 baud. Hai kiến trúc: parallel (latency 3 chu kỳ) và shared (latency 6 chu kỳ). Code: `rtl/common/`, `rtl/standard/`.

Ảnh đã nạp (`bitstreams/`) được build lại sau khi sửa chân `SW3` = `PIN_C2` (manual ghi sai `W15`, xem `../setup_20261219/`); RTL không đổi. Checksum Quartus: `iris_parallel` `0x00878D64`, `iris_shared` `0x007D6CCE`.

| Chỉ số | Parallel | Shared | File |
|---|---|---|---|
| 30 mẫu test / 150 mẫu × 10 lượt | 27/30, 142/150 | 27/30, 142/150 | `measurements/<arch>/results.json` |
| Khớp mô hình số nguyên (T1 + T2 + 500 vector ngẫu nhiên) | 100 % | 100 % | `results.json` |
| Latency do chip đo | 3 chu kỳ = 60 ns | 6 chu kỳ = 120 ns | `samples.csv` |
| RTT trung vị / p99 | 1,995 / 3,01 ms | 1,994 / 2,70 ms | `link.json` |
| Thông lượng duy trì, 45.000 khung | 1.136 mẫu/s, 0 lỗi | 1.136 mẫu/s, 0 lỗi | `stress.json` |
| BIST trên HEX, `L-03`, mẫu 4 độc lập | `P142`, `L-03`, ` C-1` (Phong xác nhận) | – | `manual_board_check.md` |

`measurements/shared/stress_run1_failed_switches.json` là lần thử bị hỏng do công tắc chưa về chế độ PC (giải thích trong `stress_note.md`), không phải lỗi thiết kế.

`measurements/baud_sweep/std_par_b*`: cùng RTL parallel, chỉ đổi `BAUD` (921600 chạy; 1M và 2M không trả lời; 3M bị driver từ chối).

Hồi quy mô phỏng của bản này: `results/verification/results.txt`. Số liệu Quartus: `results/fpga/standard/`.
