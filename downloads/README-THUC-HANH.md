# Iris Lab — thực hành theo flow project

Bộ này là công cụ học bổ sung của website, không phải mã gốc của nhóm.
Nguồn gốc: https://github.com/haiphonguyen/iris_svm
Commit: e7f7f956ce1763e2ac330a307f2bbeee6f584cea

## 1. Chuẩn bị

Lấy repo vào một đường dẫn ngắn không dấu. Từ PowerShell:

```powershell
git clone https://github.com/haiphonguyen/iris_svm.git C:/iris_svm
cd C:/iris_svm
git checkout e7f7f956ce1763e2ac330a307f2bbeee6f584cea
python -m venv .venv
.venv/Scripts/python -m pip install numpy scikit-learn
```

Lượt kiểm tra của website dùng Python 3.12.10, numpy 2.5.5, scikit-learn 1.9.1.
Các phiên bản khác cần chạy bước đối chiếu hệ số, không mặc định sẽ giống.

Giải nén bộ thực hành vào C:/iris_lab_practice (không cần chép đè mã gốc).

## 2. Bản chuẩn: dữ liệu → huấn luyện → số nguyên

```powershell
C:/iris_svm/.venv/Scripts/python C:/iris_lab_practice/learn_project.py --repo C:/iris_svm data
C:/iris_svm/.venv/Scripts/python C:/iris_lab_practice/learn_project.py --repo C:/iris_svm train
C:/iris_svm/.venv/Scripts/python C:/iris_lab_practice/learn_project.py --repo C:/iris_svm fixed
```

Hoặc mở cửa sổ thao tác như trong video:

```powershell
C:/iris_svm/.venv/Scripts/python C:/iris_lab_practice/learn_project.py --repo C:/iris_svm gui
```

Kỳ vọng: train/test 120/30, tái tạo 45/45 hệ số lượng tử của 3 định dạng,
test 27/30, all 142/150. Tập all có cả train.
Đầu ra của công cụ học nằm tại C:/iris_svm/iris_lab_outputs/training.json.

## 3. Mô phỏng Verilog

Cần Questa/ModelSim và license sử dụng được. Thêm thư mục có vsim/vlog/vlib vào PATH.
Hoặc đặt SIM_BIN cho phiên PowerShell, theo đường dẫn thực tế máy bạn:

```powershell
$env:SIM_BIN = 'C:/altera_lite/25.1std/questa_fse/win64'
cd C:/iris_svm
python model/standard/gen_data.py
python sim/run_all.py core_parallel_q4_12
python sim/run_all.py core_shared_q4_12
```

Chạy từng test nối tiếp với license chỉ cho một phiên. Không chạy CLI khi còn GUI
Questa đang giữ license. NO_VERDICT cần đọc log, có thể là lỗi license/cấu hình.

Mở waveform từ gốc repo:

```powershell
vsim -do C:/iris_lab_practice/iris_lab_wave.do
```

Nếu có cửa sổ Source che Wave sau $finish, đóng cửa sổ Source phụ; không đóng toàn bộ
Questa. Macro dùng -onfinish stop và zoom 0–400 ns. Các score hiển thị số nguyên có dấu.

## 4. Quartus → board chuẩn

```powershell
cd C:/iris_svm
$env:QUARTUS_BIN = 'C:/altera_lite/25.1std/quartus/bin64'
python quartus/scripts/run_quartus.py iris_parallel --create-only
```

Đường dẫn QUARTUS_BIN là ví dụ, phải khớp cài đặt của bạn.
Mở build/quartus/iris_parallel/iris_parallel.qpf trong Quartus.
Chip: EP4CGX150DF31C7, top de2i150_top, clock 50 MHz.
Processing > Start Compilation. Kiểm tra report tài nguyên, timing và lỗi trước khi nạp.
Programmer: USB-Blaster, JTAG, đúng chip, đúng .sof, Program/Configure, Start.

Bảng chân hiện tại: quartus/constraints/de2i150_pins.csv. SW3 dùng C2, khác W15 trong
manual và một số archive cũ. Không dùng bảng chân DE2-115.
GPIO UART TTL 3.3 V: TX adapter → RX FPGA G16, RX adapter ← TX FPGA F17, chung GND.
DB9 RS-232 không nối trực tiếp với GPIO.

Chế độ:
- SW4=0, SW0=1: SW3:1 chọn ROM0…7, KEY1 chạy.
- SW4=1: SW5=0 150 mẫu, SW5=1 30 test; KEY1 chạy; SW3=1 đọc latency sau khi chạy.
- SW4=0, SW0=0: PC UART 115200 8N1, khung 10 byte Q4.12.
- KEY0: reset.

Kỳ vọng SVM chuẩn: P142 / P027, latency L-03 Parallel, L-06 Shared.
Đó là kỳ vọng từ nguồn, không tự coi là kết quả đo mới trên board của bạn.

## 5. Sau khi có baseline mới tối ưu

1. Giữ SVM, thử Q4.8/Q4.4; test đúng score/nhãn, kiểm tra bão hòa.
2. Tính hiệu điểm và giữ quy tắc hòa. Chứng minh độ rộng đủ.
3. Đọc nhánh optimized: thuật toán đã đổi sang LDA. x Q4.4, w Q6.2, bias ×64.
4. PC và parser cùng đổi sang khung 6 byte; sau đó mới quét baud.
5. So mỗi thay đổi cùng điều kiện, tách core-only với toàn board.

LDA optimized: 147/150 all, 30/30 test trong cách chia hiện tại; không phải tuyên bố
đúng mọi hoa. Phép đo link chính trong nguồn dùng optimized Parallel 1.5 Mbaud.
Optimized Shared latency 5 / II2 có bằng chứng mô phỏng và tổng hợp riêng.

## Giới hạn

Bo ảo trên web là mô hình JavaScript, không phải bộ mô phỏng RTL hay USB/JTAG.
Các số board và video nguồn lấy từ kết quả nhóm đã lưu; website không tạo một phép đo
board vật lý mới. Công suất Quartus là ước lượng. Video mới có phụ đề, không thuyết minh.

Đừng sửa hệ số hoặc log bằng tay để khớp kỳ vọng. Giữ lỗi, tìm nguyên nhân rồi chạy lại.
