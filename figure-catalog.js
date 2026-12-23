export const figureCatalog={
  "connections": {
    "id": "connections",
    "title": "Máy tính và board nối với nhau thế nào?",
    "read": "PC gửi dữ liệu qua UART. USB-Blaster/JTAG dùng để nạp cấu hình mạch, không phải đường gửi bốn số đo.",
    "src": "images/source/connections.png",
    "width": 1680,
    "height": 687,
    "sha256": "982a1957dad9e9f2a2815b80e05a3fb40d90f1ccd65f699182f9e6e0e98f7d1e",
    "references": [
      {
        "kind": "report",
        "location": "paragraph 496",
        "caption": "Figure 1. High-level system design",
        "figure": 1
      },
      {
        "kind": "slides",
        "location": "slide 5",
        "caption": "II. Standard Hardware Design | System Connections, 3 Operating Modes & UART Frames | 5 | •  PC UART:  | SW4=0, SW0=0 (10B/4B) | •  ROM Demo:  | SW4=0, SW0=1 (8 ROM) | •  BIST:  | SW4=1 (150 / 30 M9K) | Request Frame (10B, Q4.12) | 0xAA | Hdr | x0 .. x3 | 4 × 2 bytes | XOR | Chk | Response Frame (4B, Std & Opt) | 0x55 | Hdr | cls | 0/1/2 | lat | cyc | c⊕l | Chk | •  UART 8N1:  | 115.2k baud (434 clk/bit, ±3%) | •  Recovery:  | Bad XOR dropped · 20 ms timeout"
      }
    ]
  },
  "journey": {
    "id": "journey",
    "title": "Từ dữ liệu trên PC đến mạch chạy trên FPGA",
    "read": "Đọc hàng PC trước, rồi hàng FPGA. Các mũi tên xuất file hệ số không có nghĩa FPGA đang tự huấn luyện.",
    "src": "images/source/journey.png",
    "width": 2827,
    "height": 1342,
    "sha256": "26d4c90ad9cb1c881a6241b335983cd20f6e0c03ae5b987d2a2502058b39ca77",
    "references": [
      {
        "kind": "report",
        "location": "paragraph 500",
        "caption": "Figure 2. End-to-end off-chip to on-chip flow: from Iris dataset and Python quantization to DE2i-150 Verilog execution",
        "figure": 2
      },
      {
        "kind": "slides",
        "location": "slide 4",
        "caption": "I. Introduction & Platform | End-to-End System Flow: PC Python → DE2i-150 Verilog | 4"
      }
    ]
  },
  "top": {
    "id": "top",
    "title": "Các khối trong hệ thống hoàn chỉnh",
    "read": "Lần theo đường UART RX, frame_parser, infer_ctrl, SVM core rồi UART TX. ROM và BIST là hai nguồn dữ liệu khác cùng dùng core.",
    "src": "images/source/top.png",
    "width": 2887,
    "height": 1580,
    "sha256": "08338b455063608a4da84ddee38015e0610968c886a21976799395ca9140f3df",
    "references": [
      {
        "kind": "report",
        "location": "paragraph 691",
        "caption": "Figure 3. Top-level design",
        "figure": 3
      },
      {
        "kind": "slides",
        "location": "slide 6",
        "caption": "II. Standard Hardware Design | Top-Level Hardware Block Diagram (de2i150_top) | 6"
      }
    ]
  },
  "parallel": {
    "id": "parallel",
    "title": "Ba bảng điểm được tính cùng lúc",
    "read": "Mỗi class_score có bốn phép nhân và một cụm cộng. Ba điểm đi tới argmax3 để chọn một nhãn.",
    "src": "images/source/parallel.png",
    "width": 2887,
    "height": 1580,
    "sha256": "42e36ec224ae3b6ed6caba5aeb185ee883fd62174cbe20e2e7a335cdd14e3c91",
    "references": [
      {
        "kind": "report",
        "location": "paragraph 700",
        "caption": "Figure 4. Parallel core",
        "figure": 4
      },
      {
        "kind": "slides",
        "location": "slide 7",
        "caption": "II. Standard Hardware Design | Standard Parallel Core (iris_svm_parallel — L=3, II=1) | 7"
      }
    ]
  },
  "parallel-wave": {
    "id": "parallel-wave",
    "title": "Một mẫu đi qua ba nhịp xử lý",
    "read": "Nhìn cạnh nhận mẫu và valid_out. Ảnh là mô phỏng; độ rộng xung trong hình không phải thời gian phát video.",
    "src": "images/source/parallel-wave.png",
    "width": 1960,
    "height": 705,
    "sha256": "6eb0fd8e75445e53e7822488ae91026e9a54c3b4ea4f473da2a4d549379f7b18",
    "references": [
      {
        "kind": "report",
        "location": "paragraph 703",
        "caption": "Figure 5. Simulated waveform of the parallel core: back-to-back samples, latency 3 cycles",
        "figure": 5
      },
      {
        "kind": "slides",
        "location": "slide 11",
        "caption": "III. Verification | Simulation Waveforms & Verification Summary | 11 | Parallel Core: accept c0 → valid_out c3 (L=3, II=1) | Top-Level UART: 10B request → handshake → 4B reply | Suite | Cfg | Checks / Result | Standard | 32 | 190,953 PASS | Optimized | 6 | 136,381 PASS | All Tests | 38 | 327,334 (0 err) | Mutation | 43 | 43 / 43 caught | PC Co-Sim | 2 | 308 frm · 0 err"
      }
    ]
  },
  "shared": {
    "id": "shared",
    "title": "Dùng lại bốn bộ nhân qua nhiều lượt",
    "read": "Không đổi công thức, chỉ đổi lịch dùng phần cứng. Cần giữ kết quả giữa các lượt trước khi so ba điểm.",
    "src": "images/source/shared.png",
    "width": 2829,
    "height": 1550,
    "sha256": "9d4fcb06161963fdf2af0919c31d169f4546fc19db964e3a24a2f4fdecf843cd",
    "references": [
      {
        "kind": "report",
        "location": "paragraph 706",
        "caption": "Figure 6. Shared core: four multipliers reused for three classes",
        "figure": 6
      },
      {
        "kind": "slides",
        "location": "slide 8",
        "caption": "II. Standard Hardware Design | Standard Shared Core (iris_svm_shared — L=6, II=3) | 8 | OVERLAP = 1 (II = 3) | •  C0:  | Latch x0..3_r | •  C1–3:  | 4 DSPs run cls 0→2 | •  C3:  | Accept next sample | •  C3–4:  | Store s0_r, s1_r | •  C5–6:  | s2 direct → out | •  Rate:  | 16.7 M/s @ 50 MHz"
      }
    ]
  },
  "controllers": {
    "id": "controllers",
    "title": "Bản kế hoạch chờ, làm, rồi trả kết quả",
    "read": "Các vòng tròn là trạng thái, các mũi tên là điều kiện chuyển bước. Đây là điều khiển, không phải đường đi vật lý của bốn số đo.",
    "src": "images/source/controllers.png",
    "width": 1870,
    "height": 1297,
    "sha256": "cdb55325442aa0e2ec1b2343b1dcd28c1bc4897c482e04bb1c97a789ac77e7bf",
    "references": [
      {
        "kind": "report",
        "location": "paragraph 768",
        "caption": "Figure 8. State machines: (a) shared-core controller, (b) inference controller, (c) self-test controller, (d) UART receiver",
        "figure": 8
      },
      {
        "kind": "slides",
        "location": "slide 9",
        "caption": "II. Standard Hardware Design | System Control & Two-Process FSMs | State diagrams: (a) shared-core controller, (b) infer_ctrl, (c) bist_ctrl, (d) uart_rx — all using localparam states and defaults | 9"
      }
    ]
  },
  "dataset": {
    "id": "dataset",
    "title": "Nhìn các bông hoa thành những điểm dữ liệu",
    "read": "Mỗi điểm là một mẫu; hình chỉ có hai trục một lần. Bộ phân loại vẫn dùng đủ bốn số đo.",
    "src": "images/source/dataset.png",
    "width": 1876,
    "height": 788,
    "sha256": "70a293d0e94592ff7cac76737b4f3523990c04434eea4e1e0ae486fbad1f0285",
    "references": [
      {
        "kind": "report",
        "location": "paragraph 907",
        "caption": "Figure 9. Iris dataset in the sepal and petal planes, with the train/test split",
        "figure": 9
      }
    ]
  },
  "verification": {
    "id": "verification",
    "title": "Làm sao biết mạch tính đúng?",
    "read": "Cùng đầu vào được đưa cho mô hình tham chiếu và mạch mô phỏng. Bộ so sánh kiểm tra số nguyên, không chỉ nhìn nhãn hoa.",
    "src": "images/source/verification.png",
    "width": 1748,
    "height": 857,
    "sha256": "e194a83090b39d5553909569a83660b520eb7d7c4289632e3e6952ae8759432e",
    "references": [
      {
        "kind": "report",
        "location": "paragraph 1107",
        "caption": "Figure 11. Block diagram of the automated verification testbed",
        "figure": 11
      }
    ]
  },
  "testbench": {
    "id": "testbench",
    "title": "Nối người ra đề với mạch cần kiểm tra",
    "read": "Bên trái tạo tín hiệu, ở giữa là mạch cần kiểm tra, bên phải đối chiếu kết quả. Hai phần của hình kiểm tra core và cả top-level.",
    "src": "images/source/testbench.png",
    "width": 2857,
    "height": 1550,
    "sha256": "2735013a656baf0742ce9733bfe9524d2019ed2b1fe395f9f8258a433677b5d1",
    "references": [
      {
        "kind": "report",
        "location": "paragraph 1115",
        "caption": "Figure 12. Testbench-to-DUT wiring: (a) core testbench tb_iris_core with FIFO scoreboard, (b) top-level board testbench tb_de2i150_top",
        "figure": 12
      },
      {
        "kind": "slides",
        "location": "slide 10",
        "caption": "III. Verification | Testbench Architecture & DUT Connections | 10"
      }
    ]
  },
  "uart-wave": {
    "id": "uart-wave",
    "title": "Một yêu cầu đi vào, một câu trả lời đi ra",
    "read": "Tách ba đoạn: nhận khung, tính trong core, gửi trả. Cấu hình baud tăng tốc trong test mô phỏng không phải mặc định chạy board.",
    "src": "images/source/uart-wave.png",
    "width": 1960,
    "height": 649,
    "sha256": "0dd1e92ef4f159a8e41ea9328924beb62d1e72e7980a56a6189c403bcd159fe8",
    "references": [
      {
        "kind": "report",
        "location": "paragraph 1280",
        "caption": "Figure 13. Simulated PC-mode transaction: request frame, core handshake and 4-byte answer",
        "figure": 13
      },
      {
        "kind": "slides",
        "location": "slide 11",
        "caption": "III. Verification | Simulation Waveforms & Verification Summary | 11 | Parallel Core: accept c0 → valid_out c3 (L=3, II=1) | Top-Level UART: 10B request → handshake → 4B reply | Suite | Cfg | Checks / Result | Standard | 32 | 190,953 PASS | Optimized | 6 | 136,381 PASS | All Tests | 38 | 327,334 (0 err) | Mutation | 43 | 43 / 43 caught | PC Co-Sim | 2 | 308 frm · 0 err"
      }
    ]
  },
  "confusion": {
    "id": "confusion",
    "title": "Nhìn những mẫu được đoán đúng và nhầm",
    "read": "Ô trên đường chéo là đúng loài; ô ngoài đường chéo là nhầm. Hình dùng cả 150 mẫu, có lẫn mẫu huấn luyện.",
    "src": "images/source/confusion.png",
    "width": 1572,
    "height": 766,
    "sha256": "8acfe3305b36d1de542665ae3f0cdb2ac12e33c1f8db55332e76c52356f8426b",
    "references": [
      {
        "kind": "report",
        "location": "paragraph 1424",
        "caption": "Figure 15. Confusion matrices returned by the standard cores for all 150 samples",
        "figure": 15
      }
    ]
  },
  "precision": {
    "id": "precision",
    "title": "Ít bit hơn có giữ được kết quả không?",
    "read": "Đây là khảo sát trong báo cáo của nhóm, không phải phép đo mới của web. Nhánh LDA là đổi cách học, không chỉ là rút số bit của SVM.",
    "src": "images/source/precision.png",
    "width": 1989,
    "height": 1296,
    "sha256": "6cb9f7206786c2e6f0f009003f835062918ee6f7d300de4b2092ade4f0fc6c97",
    "references": [
      {
        "kind": "report",
        "location": "paragraph 1561",
        "caption": "Figure 20. Mean held-out accuracy versus word length",
        "figure": 20
      },
      {
        "kind": "slides",
        "location": "slide 14",
        "caption": "V. Hardware Optimization | Algorithm & 8-Bit Quantization Optimization | 14 | •  Same RTL Math:  | Still integer Σ w·x + b; only weights change. | •  LDA Weights:  | Joint 3-class fit lifts board accuracy 142 → 147/150. | •  8-Bit Q4.4 / Q6.2:  | Step 0.0625 cm (max 7.94 > 7.9 cm); zero rounding. | •  8-Bit Knee:  | Sharp drop below 8b (7b: 96.4%, 6b: 94.6%); cuts core LEs 69%."
      }
    ]
  },
  "difference": {
    "id": "difference",
    "title": "So hai hiệu thay vì giữ ba điểm",
    "read": "Hình thuộc nhánh tối ưu. Chỉ học sau bản SVM chuẩn; phải giữ quy tắc chọn lớp khi có điểm bằng nhau.",
    "src": "images/source/difference.png",
    "width": 2857,
    "height": 1491,
    "sha256": "55b961a9ac8ebdca140c4215e46047eeddf205c14194aad152f8a7d6cb6ca2b7",
    "references": [
      {
        "kind": "report",
        "location": "paragraph 1624",
        "caption": "Figure 21. Difference-based core of the optimized design",
        "figure": 21
      },
      {
        "kind": "slides",
        "location": "slide 15",
        "caption": "V. Hardware Optimization | Optimized Difference Core (iris_svm_diff — 8b×9b→17b) | 15 | Verified bit-exact on 200,775 vectors (34 ties)  •  Shared variant (iris_svm_diff_shared): 4 DSP mult, L=5, II=2, 716 LEs"
      }
    ]
  },
  "opt-shared": {
    "id": "opt-shared",
    "title": "Dùng chung phần cứng cho hai hiệu",
    "read": "Kết hợp đổi cách tính và chia lượt. Không gán lịch này cho Shared SVM chuẩn.",
    "src": "images/source/opt-shared.png",
    "width": 2827,
    "height": 1491,
    "sha256": "2c7e6294c64529ff514b34444fe5eaf328b3d7a4149306ae4b41bd0800dddc81",
    "references": [
      {
        "kind": "report",
        "location": "paragraph 1655",
        "caption": "Figure 22. Shared version of the optimized core: four multipliers reused for two differences",
        "figure": 22
      }
    ]
  },
  "link-speed": {
    "id": "link-speed",
    "title": "Đường truyền có thể là chỗ chậm nhất",
    "read": "Phân biệt đường giới hạn lý thuyết với điểm đo trong báo cáo. Số baud và độ dài khung phải đi cùng kết quả.",
    "src": "images/source/link-speed.png",
    "width": 1986,
    "height": 1265,
    "sha256": "4399e42fdedb43a957c3ac9d5e64d692edbac414302ad8bb49cf68b95c8e9b18",
    "references": [
      {
        "kind": "report",
        "location": "paragraph 1733",
        "caption": "Figure 23. Measured throughput versus baud rate",
        "figure": 23
      },
      {
        "kind": "slides",
        "location": "slide 16",
        "caption": "V. Hardware Optimization | Optimized UART Link: 6-Byte Frame & 1.5 Mbaud | 16 | Request Frame (6B, −40%) | 0xAA | Hdr | x0 .. x3 | 4 × 1 byte | XOR | Chk | •  10B → 6B:  | ×1.67 faster wire rate. | •  1.5 Mbaud:  | Wire 1.215 → 0.067 ms. | •  Sustained:  | 21,354 /s (×18.8) · 0 err. | •  RTT:  | 1.995 → 0.996 ms (USB)."
      }
    ]
  },
  "power": {
    "id": "power",
    "title": "Ước lượng công suất thay đổi theo giả định",
    "read": "Đường biểu diễn là ước lượng Quartus theo mức hoạt động giả định. Không gọi đây là công suất đo bằng thiết bị trên board.",
    "src": "images/source/power.png",
    "width": 1024,
    "height": 512,
    "sha256": "1253a55806fb06bfd5c003f11240128aa57216427e495bab57597d9ba2ecd095",
    "references": [
      {
        "kind": "report",
        "location": "paragraph 1787",
        "caption": "Figure 27. Dynamic power of the FPGA logic of the board designs versus the toggle-rate assumption (tool estimate)",
        "figure": 27
      }
    ]
  },
  "board-photo": {
    "id": "board-photo",
    "title": "Nhận diện chip, nút và cổng trên board thật",
    "read": "Ảnh có trong slide hiện tại. Phân biệt nút/công tắc điều khiển bài với các bộ phận không dùng trong project.",
    "src": "images/source/board-photo.png",
    "width": 1136,
    "height": 654,
    "sha256": "8c8b2a037dc52c1041e927764c8df25ee905587160a53a7cdcecd18c7b47f09c",
    "references": [
      {
        "kind": "slides",
        "location": "slide 3",
        "caption": "I. Introduction & Platform | Problem Statement, Objectives & Hardware Platform | 3 | •  Task:  | Classify 3 Iris species from 4 cm features on FPGA. | •  Hardware:  | Verilog-2001 @ 50 MHz; Parallel (L=3) vs. Shared (L=6). | •  Verification:  | Bit-exact golden scoreboards & mutation checks. | •  Optimization:  | Measure board bottlenecks → optimize width, algebra & UART. | •  Scope:  | One dataset, board & clock isolate RTL trade-offs cleanly. | Terasic DE2i-150 (Cyclone IV GX EP4CGX150DF31C7) "
      }
    ]
  }
};
export const figureSourceVersions={
  "report": {
    "sha256": "f67dc50599f0602d131df0f54fd75d6c0faf8c106351c121f0bc2d9675d97f51",
    "url": "https://husteduvn-my.sharepoint.com/:w:/g/personal/khang_pt233912_sis_hust_edu_vn/cQpIqePI6M_6R6Jt3qHiSiJbEgUD31gbMFI3yT8ImJhMqSxgsw"
  },
  "slides": {
    "sha256": "1777fe0436c8169116be87702305e45307e5fb5d1936296cd706cab3e94c7c28",
    "url": "https://husteduvn-my.sharepoint.com/:p:/g/personal/khang_pt233912_sis_hust_edu_vn/cQpe12agJJrnTZyVQ-7Cr7okEgUDGOzTYX-dwpJEFR8MU1cwxA",
    "slideCount": 22
  }
};
