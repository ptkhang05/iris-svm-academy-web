const rom=s=>s.mode==='rom',bist=s=>s.mode==='bist',pc=s=>s.mode==='pc';
const sw=(i,value,title,why,ready,observe=[])=>({title,why,action:`sw-${i}`,label:`SW${i} = ${value}`,target:`sw-${i}`,observe,test:s=>s.sw[i]===value&&ready(s),stateOnly:true});
const key=(title,why,ready,test,observe=[])=>({title,why,action:'key1',label:'Nhấn KEY1',target:'key1',observe,ready,test});
const quiz=(title,why,choices,correct,feedback,observe)=>({title,why,choices,correct,feedback,observe,target:null});
export const boardLessons={
 rom:{title:'1. Từ mẫu hoa đến kết quả',summary:'Chọn mẫu, chạy mạch và đọc đèn. Khoảng 5 phút.',steps:[
  sw(0,1,'Gạt SW0 lên 1 để dùng mẫu có sẵn','SW4=0 và SW0=1 chọn ROM: các số đo đã có trong mạch, chưa cần PC. LEDG5 báo chế độ độc lập; đèn này không báo đúng/sai.',s=>!s.sw[4],['ledg-5']),
  {title:'Nhấn KEY0 để bắt đầu từ trạng thái sạch',why:'Reset xóa kết quả và bộ đếm, nhưng giữ nguyên vị trí công tắc. Vì SW0 vẫn là 1, LEDG5 vẫn sáng; HEX trở về dấu gạch.',action:'key0',label:'Nhấn KEY0',target:'key0',observe:['hex','ledr','ledg-5'],ready:rom,test:s=>rom(s)&&s.pred===null&&s.counter===0},
  key('Nhấn KEY1 để phân loại mẫu ROM0','SW3:1 đang là 000, nên mạch dùng mẫu #38: [4.4, 3, 1.3, 0.2] cm. KEY1 mới yêu cầu tính; việc chọn chế độ chưa tự chạy SVM.',s=>rom(s)&&s.slot===0,s=>rom(s)&&s.resultSlot===0&&s.pred!==null,['hex','ledg-0','ledg-3','ledr']),
  sw(1,1,'Gạt SW1 lên 1: bắt đầu đổi địa chỉ mẫu','SW3:1 là ba bit chọn ROM. Đổi công tắc chỉ chọn dữ liệu cho lần chạy tiếp theo. HEX và đèn lớp vẫn giữ kết quả gần nhất; đó chưa phải kết quả của mẫu mới.',rom,['hex']),
  sw(2,1,'Gạt SW2 lên 1: chọn ROM3','SW3:1 = 011, tức 0×4 + 1×2 + 1 = 3. ROM3 chứa mẫu #57. Giữ SW3=0 và SW1=1; chưa nhấn KEY1 thì kết quả cũ vẫn được giữ.',s=>rom(s)&&!s.sw[3]&&!!s.sw[1],['hex']),
  key('Nhấn KEY1 để chạy mẫu vừa chọn','Lần này SVM nhận bốn số đo của mẫu #57. Đèn lớp và HEX chỉ đổi khi có kết quả mới; LEDR đếm thêm một lần phân loại.',s=>rom(s)&&s.slot===3,s=>rom(s)&&s.resultSlot===3&&s.pred!==null,['hex','ledg-1','ledg-3','ledr']),
  quiz('Đọc bộ đếm, đừng nhầm với nhãn hoa','Sau đúng hai lần chạy kể từ reset, LEDR biểu diễn số 2 dưới dạng nhị phân 00000010: chỉ LEDR1 sáng.', ['LEDR là số lần đã phân loại; HEX C-k mới cho biết lớp.','LEDR là số đo của bông hoa.','LEDR sáng bao nhiêu bóng thì đó là mã lớp.'],0,'Đúng. Giá trị bộ đếm bằng tổng 2^i của các LEDRi đang sáng, không phải số bóng sáng. Nếu bạn đã nhấn thêm KEY1, hãy đọc giá trị thực tế bên dưới.',['ledr','hex']),
  {title:'Nhấn KEY0 và quan sát điều được giữ lại',why:'Kết quả, LED lớp và bộ đếm bị xóa. SW0, SW1, SW2 vẫn ở vị trí bạn đã gạt, nên ROM3 vẫn được chọn và LEDG5 vẫn sáng.',action:'key0',label:'Nhấn KEY0',target:'key0',observe:['hex','ledr','ledg-5'],ready:rom,test:s=>rom(s)&&s.pred===null&&s.counter===0}
 ]},
 bist:{title:'2. Tự kiểm tra và đọc P / E / L',summary:'Chạy 30 mẫu test, đọc độ trễ và thử một lỗi có chủ ý. Khoảng 6 phút.',steps:[
  sw(4,1,'Gạt SW4 lên 1 để tự kiểm tra','BIST là chế độ mạch tự chạy một danh sách mẫu. LEDG0…3 đổi ý nghĩa: từ đèn lớp sang đạt / lệch / đang chạy / đã xong.',()=>true,['ledg-5']),
  sw(5,1,'Gạt SW5 lên 1 để chọn 30 mẫu test','LEDG6 sáng vì đang chọn tập 30 mẫu giữ riêng. Trong BIST, đèn này không còn biểu diễn hoạt động UART.',bist,['ledg-6']),
  key('Nhấn KEY1 và chờ lượt kiểm tra hoàn tất','Khi chạy, LEDG2 sáng và LEDR đếm số mẫu đã xử lý. Kết thúc, LEDG2 tắt; LEDG3 báo xong. Tốc độ minh họa đã kéo chậm, không phải tốc độ FPGA.',s=>bist(s)&&!!s.sw[5]&&!s.sw[3]&&!s.inject,s=>bist(s)&&!!s.sw[5]&&!s.sw[3]&&!s.inject&&s.finished&&!s.busy&&s.bistCount===30&&!s.mismatch,['hex','ledr','ledg-2','ledg-3','ledg-0']),
  quiz('P027 có nghĩa là gì?','P xác nhận mọi nhãn web trả về đều khớp bảng kết quả số nguyên đã khóa (golden). 027 là số mẫu đúng với nhãn hoa thật, trên 30 mẫu đã chạy.', ['Cả 30 mẫu đều được nhận đúng loài.','27/30 đúng loài, và không có kết quả nào lệch golden.','Mạch mất 27 chu kỳ cho mỗi mẫu.'],1,'Đúng. Khớp golden và đúng loài là hai phép so khác nhau. P027 không có nghĩa là độ chính xác 100%, cũng không thay cho kiểm chứng RTL độc lập.',['hex','ledg-0','ledr']),
  sw(3,1,'Gạt SW3 lên 1 để xem độ trễ core','Sau BIST, SW3 đổi nội dung HEX sang L-03 ở bản SVM Parallel. 3 chu kỳ × 20 ns = 60 ns ở clock 50 MHz. Giá trị này không gồm UART và không phải thời gian hoạt ảnh web.',s=>bist(s)&&s.finished&&!s.busy,['hex']),
  sw(3,0,'Gạt SW3 về 0 để xem lại số đúng','Bạn chỉ đổi trang hiển thị: dữ liệu và kết quả kiểm tra không bị tính lại. HEX trở lại P027 nếu lượt chạy vừa rồi không có sai khác golden.',s=>bist(s)&&s.finished&&!s.busy,['hex']),
  {title:'Bật lỗi minh họa để thử khả năng phát hiện lỗi',why:'Nút dưới đây cố ý đổi nhãn trả về của mẫu đầu, còn golden giữ nguyên. Đây là lỗi nhân tạo trong mô hình học tập; không phải lỗi được phát hiện trên FPGA của nhóm.',action:'inject-error',label:'Bật lỗi minh họa',target:null,observe:['hex','ledg-1'],stateOnly:true,test:s=>bist(s)&&s.inject},
  key('Nhấn KEY1 để chạy lại với lỗi đã chèn','Khi kết quả khác golden, ký tự đầu đổi thành E, LEDG1 báo lệch và LEDG0 tắt. Các chữ số vẫn đếm số mẫu đúng loài; E không phải mã của một loài hoa.',s=>bist(s)&&!!s.sw[5]&&!s.sw[3]&&s.inject,s=>bist(s)&&!!s.sw[5]&&!s.sw[3]&&s.inject&&s.finished&&!s.busy&&s.bistCount===30&&s.mismatch,['hex','ledg-1','ledg-3']),
  {title:'Tắt lỗi minh họa để trả lại bài thử bình thường',why:'Tắt tùy chọn không sửa kết quả E đã chốt. Bạn phải chạy lại KEY1 mới có lượt kiểm tra mới; đây cũng là lý do không suy ra kết quả từ riêng vị trí công tắc.',action:'inject-error',label:'Tắt lỗi minh họa',target:null,observe:['hex'],stateOnly:true,test:s=>!s.inject}
 ]},
 uart:{title:'3. Khung lỗi rồi phục hồi',summary:'Thử một khung PC sai checksum và gửi lại khung đúng. Khoảng 3 phút.',steps:[
  sw(0,0,'Gạt SW0 về 0 để nhận dữ liệu từ PC','Giữ SW4=0. Khi SW0=0, KEY1 không yêu cầu phân loại; khung dữ liệu từ PC mới kích hoạt tính toán. LEDG5 tắt để báo đã rời chế độ độc lập.',s=>!s.sw[4],['ledg-5']),
  {title:'Chuẩn bị một khung có checksum sai',why:'Checksum là phép kiểm tra xem các byte có bị thay đổi hay không. Trong bài này, mô hình cố ý làm sai byte kiểm tra để bạn thấy phản ứng của bộ nhận.',action:'board-bad-check',label:'Bật checksum sai',target:null,observe:['ledg-7'],stateOnly:true,test:s=>pc(s)&&s.bad},
  {title:'Gửi khung lỗi và quan sát LEDG7',why:'Khung sai bị bỏ: LEDG7 sáng, không có phản hồi phân loại. Nếu trước đó đã có kết quả, HEX giữ kết quả cũ; lần gửi lỗi này không làm tăng bộ đếm.',action:'board-send',label:'Gửi khung lỗi',target:null,observe:['ledg-7','hex','ledr'],ready:s=>pc(s)&&s.bad,test:s=>pc(s)&&s.checksum&&s.session===1},
  {title:'Tắt checksum sai trước khi gửi lại',why:'Đây mới là thay đổi khung sẽ gửi. LEDG7 vẫn sáng vì nó phản ánh khung cuối đã nhận, không phản ánh ô tùy chọn hiện tại.',action:'board-bad-check',label:'Tắt checksum sai',target:null,observe:['ledg-7'],stateOnly:true,test:s=>pc(s)&&!s.bad},
  {title:'Gửi khung đúng để phục hồi',why:'Khung hợp lệ xóa LEDG7, mạch trả nhãn và bật LEDG3. Với mẫu khởi đầu [4.4, 3, 1.3, 0.2], kết quả là C-0. LEDR tăng sau lần phân loại hợp lệ; không tăng vì khung lỗi trước đó.',action:'board-send',label:'Gửi khung đúng',target:null,observe:['hex','ledg-7','ledg-0','ledg-3','ledr'],ready:s=>pc(s)&&!s.bad,test:s=>pc(s)&&!s.checksum&&s.pred!==null&&s.session===2}
 ]}
};

export function createGuideSession(id){
 const lesson=boardLessons[id];if(!lesson)throw new Error('Unknown board lesson');
 let index=0,armed=false,complete=false,answer=null,done=false;
 return {lesson,get index(){return index;},get step(){return lesson.steps[index];},get complete(){return complete;},get answer(){return answer;},get done(){return done;},
  observe(s,action){if(done)return;const step=this.step;if(step.choices)return;
   if(action==='key0'&&step.action!=='key0')armed=false;
   if(action===step.action&&(!step.ready||step.ready(s)))armed=true;
   if(step.ready&&!step.ready(s))armed=false;
   complete=(step.stateOnly||armed)&&step.test(s);
  },
  choose(n){if(!this.step.choices||done)return;answer=n;complete=n===this.step.correct;},
  next(){if(!complete||done)return false;if(index===lesson.steps.length-1){done=true;return true;}index++;armed=false;complete=false;answer=null;return true;},
  back(){if(!index||done)return;index--;armed=false;complete=false;answer=null;}
 };
}

export function explainBoard(s){
 const resultNames=['setosa','versicolor','virginica'];
 let hex=s.display.trim();
 let meaning=hex.startsWith('C-')?`C-${s.pred}: kết quả gần nhất là ${resultNames[s.pred]} (lớp ${s.pred}). Chọn mẫu khác chưa tự tính lại.`:hex.startsWith('L-')?`${hex}: độ trễ core ${s.lat} chu kỳ; ${s.lat*20} ns tại 50 MHz, chưa gồm UART.`:hex.startsWith('P')||hex.startsWith('E')?`${hex}: ${s.correct}/${s.bistCount} đúng loài; ${s.mismatch?'có ít nhất một nhãn lệch golden (E).':'mọi nhãn đều khớp golden (P).'}`:s.busy?'Dấu gạch: BIST chưa hoàn tất, chưa chốt số đúng.':'Dấu gạch: chưa có kết quả cho màn hình hiện tại.';
 const on=s.green.map((v,i)=>v?i:null).filter(i=>i!==null);
 const bits=Array.from({length:8},(_,i)=>7-i).filter(i=>s.counter&(1<<i));
 const roles=s.mode==='bist'?['khớp golden','lệch golden','đang chạy','đã chạy xong']:['lớp 0: setosa','lớp 1: versicolor','lớp 2: virginica','đã có kết quả'];
 roles.push('kiến trúc Shared','ROM hoặc BIST',s.mode==='bist'?'tập 30 mẫu test':'bit đảo trạng thái theo byte UART','khung PC cuối có checksum sai');
 return {hex:meaning,red:`LEDR7…0 = ${s.counter.toString(2).padStart(8,'0')} = ${s.counter}${bits.length>1?' = '+bits.map(i=>2**i).join(' + '):''}. Đếm ${s.mode==='bist'?'mẫu đã xử lý trong lượt BIST':'lần phân loại ROM/PC, quay về 0 sau 255'}; không phải mã lớp.`,green:`Đang sáng: ${on.length?on.map(i=>'LEDG'+i).join(', '):'không có LEDG nào'}.${s.mode==='pc'?' Ở bản chuẩn, một khung đủ 10 byte làm LEDG6 đảo 10 lần rồi về trạng thái cũ. Đèn không đổi sau khung không có nghĩa là không nhận dữ liệu.':''}`,roles:roles.map((role,i)=>`LEDG${i} ${s.green[i]?'sáng':'tắt'}: ${role}.`)};
}
