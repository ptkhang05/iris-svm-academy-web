import {boardLessons,createGuideSession,explainBoard} from './board-lessons.js?v=roadmap-v7-final';
import {escape} from './model.js?v=roadmap-v7-final';

export function mountBoardTutor(root,hooks){
 let session=null,latest=null,bodyKey='',disposed=false;
 root.className='board-tutor';root.setAttribute('aria-label','Thực hành có hướng dẫn trên board');
 root.innerHTML=`<div class="tutor-head"><strong>Làm cùng board</strong><button id="tutor-stop" hidden>Thoát bài</button></div><div id="tutor-intro"><p>Mỗi bước chỉ rõ chỗ cần chạm và giải thích đèn vừa thay đổi.</p><label for="tutor-lesson">Chọn bài thực hành</label><select id="tutor-lesson">${Object.entries(boardLessons).map(([id,l])=>`<option value="${id}">${escape(l.title)}</option>`).join('')}</select><p id="tutor-summary"></p><p class="tutor-setup">Bắt đầu sẽ đưa bo ảo về SVM chuẩn Parallel, xóa kết quả cũ và chuẩn bị đầu vào cho bài. Bạn sẽ tự gạt SW và nhấn KEY.</p><button id="tutor-start" class="btn primary">Bắt đầu thực hành</button></div><div id="tutor-body"></div><div id="tutor-signals" hidden><h3>Đọc trạng thái hiện tại</h3><p id="tutor-hex"></p><p id="tutor-green"></p><p id="tutor-red"></p><details><summary>Ý nghĩa từng LEDG</summary><ul id="tutor-led-roles"></ul><p>LEDG8, LEDR17…8 và HEX7…4 có trên mô hình nhưng project này không điều khiển.</p></details><p class="tutor-model-note">Đèn đổi theo logic JavaScript cùng hệ số project. Chạy BIST được kéo chậm để quan sát; đây không phải phép đo FPGA thật.</p></div>`;
 const $=s=>root.querySelector(s),intro=$('#tutor-intro'),body=$('#tutor-body');
 function summary(){$('#tutor-summary').textContent=boardLessons[$('#tutor-lesson').value].summary;}
 function hint(focus=false){const step=session&&!session.done?session.step:null;hooks.onHint?.(step?{target:step.target,observe:step.observe||[],label:step.label||'Quan sát đèn và trả lời'}:null);if(focus&&step)hooks.onFocus?.();}
 function render(){
  if(disposed)return;intro.hidden=!!session;$('#tutor-stop').hidden=!session;$('#tutor-signals').hidden=!session;
  root.closest('.board-viewer')?.classList.toggle('has-tutor',!!session);
  if(!session){body.replaceChildren();bodyKey='';return;}
  if(latest){const e=explainBoard(latest);$('#tutor-hex').textContent=e.hex;$('#tutor-green').textContent=e.green;$('#tutor-red').textContent=e.red;$('#tutor-led-roles').innerHTML=e.roles.map(t=>`<li>${escape(t)}</li>`).join('');}
  if(session.done){body.innerHTML=`<div class="tutor-finished" role="status"><h3>Đã hoàn thành bài thực hành</h3><p>${escape(session.lesson.title)}</p><p>Bạn đã thao tác và đọc kết quả từ trạng thái board. Hãy thoát bài để tự thử lại, hoặc bắt đầu một bài khác.</p><button id="tutor-again" class="btn">Làm lại bài này</button></div>`;hint();return;}
  const step=session.step,key=session.lesson.title+session.index;
  if(key!==bodyKey){bodyKey=key;body.innerHTML=`<div class="tutor-progress">Bước ${session.index+1} / ${session.lesson.steps.length}</div><h3 id="tutor-step-title" tabindex="-1">${escape(step.title)}</h3><p class="tutor-why">${escape(step.why)}</p>${step.choices?`<fieldset class="tutor-quiz"><legend>Chọn cách giải thích</legend>${step.choices.map((c,i)=>`<button data-answer="${i}" aria-pressed="false">${escape(c)}</button>`).join('')}</fieldset>`:`${step.target?'<p class="tutor-target-note">Viền vàng là chỗ cần chạm. Viền xanh là đèn cần quan sát.</p><button id="tutor-focus">Đưa vùng cần chạm vào giữa</button>':''}<button id="tutor-action" class="tutor-action">${escape(step.label)}${step.target?' · nút thay thế':''}</button>`}<p id="tutor-feedback" class="tutor-feedback" role="status"></p><div class="tutor-navigation"><button id="tutor-back" ${session.index?'':'disabled'}>Bước trước</button><button id="tutor-next" class="btn primary" disabled>${session.index===session.lesson.steps.length-1?'Hoàn thành bài':'Bước tiếp'}</button></div>`;}
  const status=$('#tutor-feedback');
  if(step.choices){status.textContent=session.answer===null?'Hãy giải thích điều vừa quan sát.':session.complete?step.feedback:'Chưa đúng. Đọc phần giải thích và trạng thái đèn bên dưới, rồi chọn lại.';body.querySelectorAll('[data-answer]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.answer===session.answer));}
  else status.textContent=session.complete?'Đã đúng thao tác và trạng thái. Đọc giải thích, rồi chọn Bước tiếp.':latest?.busy?'Board đang chạy. Hãy chờ kết thúc; KEY0 có thể hủy lượt chạy.':'Chưa đủ điều kiện. Làm theo bước này và giữ các công tắc đã thiết lập ở bước trước.';
  status.classList.toggle('is-complete',session.complete);$('#tutor-next').disabled=!session.complete;
  const action=$('#tutor-action');if(action)action.textContent=session.complete?'Đã đạt trạng thái · chọn Bước tiếp':step.label+(step.target?' · nút thay thế':'');
 }
 function start(){session=createGuideSession($('#tutor-lesson').value);bodyKey='';hooks.onStart($('#tutor-lesson').value);if(latest)session.observe(latest,null);render();hint(true);}
 function click(e){const b=e.target.closest('button');if(!b||!root.contains(b))return;
  if(b.id==='tutor-start'||b.id==='tutor-again'){start();return;}
  if(b.id==='tutor-stop'){session=null;render();hint();hooks.onStop?.();return;}
  if(!session)return;
  if(b.id==='tutor-focus'){hooks.onFocus?.();return;}
  if(b.id==='tutor-action'){if(session.complete){$('#tutor-next').focus({preventScroll:true});return;}hooks.onAction(session.step.action);return;}
  if(b.dataset.answer!==undefined){session.choose(+b.dataset.answer);render();return;}
  if(b.id==='tutor-next'){if(latest)session.observe(latest,null);if(!session.next())return;if(latest&&!session.done)session.observe(latest,null);render();hint(true);$('#tutor-step-title')?.focus({preventScroll:true});}
  if(b.id==='tutor-back'){session.back();if(latest)session.observe(latest,null);render();hint(true);$('#tutor-step-title')?.focus({preventScroll:true});}
 }
 root.addEventListener('click',click);$('#tutor-lesson').onchange=summary;summary();render();
 return {get active(){return !!session;},update(state,action){latest=state;if(session){session.observe(state,action);render();}},dispose(){disposed=true;root.removeEventListener('click',click);hooks.onHint?.(null);}};
}
