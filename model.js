export const species=['setosa','versicolor','virginica'];
export const featureNames=['Dài đài hoa','Rộng đài hoa','Dài cánh hoa','Rộng cánh hoa'];
export const colors=['#32745b','#bf6a37','#627b9d'];
export const roundHalfUp=v=>Math.floor(v+0.5);
export function quantize(x,frac,width){const raw=roundHalfUp(x*2**frac);const q=Math.max(-(2**(width-1)),Math.min(2**(width-1)-1,raw));return {q,raw,decoded:q/2**frac,error:q/2**frac-x,clipped:q!==raw};}
export function argmax(s){let k=0;for(let i=1;i<s.length;i++)if(s[i]>s[k])k=i;return k;}
export function predict(data,x,mode='q4_12'){
 const opt=mode==='optimized', m=opt?data.optimized:data.models[mode];
 const frac=opt?4:m.FRAC_W,width=opt?8:m.DATA_W;
 const q=x.map(v=>quantize(v,frac,width));const w=opt?m.Wq:m.W,b=opt?m.Bq:m.B;
 const scores=w.map((row,k)=>row.reduce((s,v,i)=>s+v*q[i].q,b[k]));
 return {q,scores,pred:argmax(scores),scale:opt?64:2**(2*frac),d:[scores[0]-scores[2],scores[1]-scores[2]],clipped:q.some(a=>a.clipped)};
}
export function differenceClass(d0,d1){return d0>=d1&&d0>=0?0:d1>=0?1:2;}
export function requestFrame(q,opt=false){const payload=q.flatMap(v=>opt?[v&255]:[(v>>8)&255,v&255]);return [170,...payload,payload.reduce((a,b)=>a^b,0)];}
export function responseFrame(pred,lat){return [85,pred,lat,pred^lat];}
export const hex=(v,n=2)=>((v%(2**(n*4))+2**(n*4))%(2**(n*4))).toString(16).toUpperCase().padStart(n,'0');
export const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const fmt=(n,d=3)=>Number(n).toLocaleString('vi-VN',{maximumFractionDigits:d});
