import * as T from './vendor/three.module.js';

// Normalized component placement follows Figures 1-1/1-2 of the supplied manual.
// Units, package heights, copper routes and the underside are illustrative, not CAD.
export const BOARD_W=18,BOARD_D=12;
const xy=(u,v)=>[(u-.5)*BOARD_W,(v-.5)*BOARD_D];
const glyphs={'0':'abcdef','1':'bc','2':'abdeg','3':'abcdg','4':'bcfg','5':'acdfg','6':'acdefg','7':'abc','8':'abcdefg','9':'abcdfg','C':'adef','E':'adefg','P':'abefg','L':'def','-':'g',' ':''};
const segments={a:[[.17,.07],[.83,.07],[.72,.15],[.28,.15]],b:[[.86,.1],[.86,.44],[.75,.39],[.75,.2]],c:[[.86,.55],[.86,.9],[.75,.8],[.75,.6]],d:[[.17,.93],[.83,.93],[.72,.85],[.28,.85]],e:[[.12,.55],[.23,.6],[.23,.8],[.12,.9]],f:[[.12,.1],[.23,.2],[.23,.39],[.12,.44]],g:[[.17,.5],[.28,.43],[.72,.43],[.83,.5],[.72,.57],[.28,.57]]};

function textureCanvas(width,height,paint){const c=document.createElement('canvas');c.width=width;c.height=height;paint(c.getContext('2d'),width,height);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;}
function labelTexture(lines,bg='#252c30',fg='#d6ddd8'){
 return textureCanvas(512,256,(c,w,h)=>{c.fillStyle=bg;c.fillRect(0,0,w,h);c.textAlign='center';c.textBaseline='middle';lines.forEach((s,i)=>{c.fillStyle=fg;c.font=`${i===0?'600 39':'26'}px "Segoe UI",sans-serif`;c.fillText(s,w/2,60+i*55);});});
}
function boardTexture(back=false){
 return textureCanvas(1800,1200,(c,w,h)=>{
  c.fillStyle=back?'#182e42':'#1a3554';c.fillRect(0,0,w,h);
  let seed=back?71:47;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  c.lineWidth=1;c.strokeStyle=back?'#28465b':'#2a4968';
  for(let i=0;i<430;i++){const x=40+rand()*(w-80),y=40+rand()*(h-80),dx=(rand()-.5)*210,dy=(rand()-.5)*130;c.beginPath();c.moveTo(x,y);c.lineTo(x+dx*.6,y);c.lineTo(x+dx,y+dy*.4);c.lineTo(x+dx,y+dy);c.stroke();}
  c.fillStyle='#68817d';for(let i=0;i<900;i++){const x=20+rand()*(w-40),y=20+rand()*(h-40);c.fillRect(x,y,2,2);}
  c.strokeStyle='#bfc9bd';c.lineWidth=2;c.strokeRect(22,22,w-44,h-44);
  c.textAlign='center';c.fillStyle='#d8ded0';c.font='600 36px "Segoe UI",sans-serif';c.fillText(back?'TERASIC  ·  DE2i-150':'DE2i-150',w*.51,h*.52);
  c.font='15px Consolas,monospace';c.fillText(back?'RECONSTRUCTION  /  UNDERSIDE':'FPGA SYSTEM  •  CYCLONE IV GX',w*.51,h*.545);
  if(!back){
   c.textAlign='center';c.font='14px Consolas,monospace';
   for(let i=0;i<18;i++){let u=.105+i*.0315;c.fillText('SW'+(17-i),u*w,.998*h-16);c.fillText('LEDR'+(17-i),u*w,.859*h);}
   for(let i=0;i<4;i++)c.fillText('KEY'+(3-i),(.68+i*.055)*w,.993*h-10);
   for(let i=0;i<8;i++)c.fillText('HEX'+(7-i),(.25+i*.048)*w,.844*h);
   for(let i=0;i<9;i++)c.fillText('G'+(8-i),(.682+i*.0235)*w,.86*h);
   c.textAlign='left';c.fillText('GPIO  /  JP3',w*.905,h*.64);c.fillText('HSMC',w*.827,h*.30);
   c.fillText('DDR3 SODIMM',w*.32,h*.70);c.fillText('LCD 16 × 2',w*.68,h*.60);
   const outlines=[[.3,.56,.28,.12],[.64,.615,.29,.17],[.065,.90,.61,.085],[.65,.9,.235,.085],[.63,.23,.20,.31]];
   c.strokeStyle='#bbbf91';outlines.forEach(([x,y,a,b])=>c.strokeRect(x*w,y*h,a*w,b*h));
  }
  // Cut out screw holes in the texture too, exposing the actual holes in the PCB.
  c.globalCompositeOperation='destination-out';for(const u of [.025,.975])for(const v of [.035,.965]){c.beginPath();c.ellipse(u*w,v*h,13.5,13.5,0,0,Math.PI*2);c.fill();}
 });
}

export function buildBoard(){
 const group=new T.Group();group.name='Terasic DE2i-150';
 const controls=[],switches=[],keys=[],digits=[],red=[],green=[],parts=[];
 const materials={pcb:new T.MeshStandardMaterial({color:0x193a53,roughness:.65,metalness:.18}),black:new T.MeshStandardMaterial({color:0x202329,roughness:.8}),chip:new T.MeshStandardMaterial({color:0x24292c,roughness:.7}),metal:new T.MeshStandardMaterial({color:0xb3bcc3,metalness:.82,roughness:.3}),gold:new T.MeshStandardMaterial({color:0xb79b55,metalness:.75,roughness:.4}),solder:new T.MeshStandardMaterial({color:0xc6c8c4,metalness:.7,roughness:.45}),plastic:new T.MeshStandardMaterial({color:0x343c42,roughness:.75}),cream:new T.MeshStandardMaterial({color:0xbab9aa,roughness:.6}),white:new T.MeshStandardMaterial({color:0xcbd4cb,roughness:.7}),blue:new T.MeshStandardMaterial({color:0x235e91,roughness:.55}),green:new T.MeshStandardMaterial({color:0x205d43,roughness:.7}),bronze:new T.MeshStandardMaterial({color:0x92723b,metalness:.65,roughness:.48})};
 const batches=new Map();
 function batch(mat,x,y,z,w,h,d,rot=0){const list=batches.get(mat)||[];list.push({x,y,z,w,h,d,rot});batches.set(mat,list);}
 function box(mat,x,y,z,w,h,d,parent=group){const m=new T.Mesh(new T.BoxGeometry(w,h,d),materials[mat]||mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
 function cylinder(mat,x,y,z,r,h,segments=20,parent=group){const m=new T.Mesh(new T.CylinderGeometry(r,r,h,segments),materials[mat]||mat);m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m;}
 function topLabel(text,x,z,w,d,y=.27,bg='#252c30'){const tex=labelTexture(text,bg),mat=new T.MeshStandardMaterial({map:tex,roughness:.8}),m=new T.Mesh(new T.PlaneGeometry(w,d),mat);m.rotation.x=-Math.PI/2;m.position.set(x,y,z);group.add(m);return m;}
 function part(object,name,description,control){object.userData={name,description,control};parts.push(object);if(control)controls.push(object);return object;}
 const shape=new T.Shape(),r=.16;shape.moveTo(-9+r,-6);shape.lineTo(9-r,-6);shape.quadraticCurveTo(9,-6,9,-6+r);shape.lineTo(9,6-r);shape.quadraticCurveTo(9,6,9-r,6);shape.lineTo(-9+r,6);shape.quadraticCurveTo(-9,6,-9,6-r);shape.lineTo(-9,-6+r);shape.quadraticCurveTo(-9,-6,-9+r,-6);
 for(const u of [.025,.975])for(const v of [.035,.965]){const [x,z]=xy(u,v),hole=new T.Path();hole.absarc(x,z,.135,0,Math.PI*2,true);shape.holes.push(hole);}
 const pcb=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:.16,bevelEnabled:true,bevelThickness:.012,bevelSize:.012,bevelSegments:1,steps:1}),materials.pcb);pcb.rotation.x=Math.PI/2;pcb.position.y=.08;pcb.receiveShadow=true;pcb.castShadow=true;group.add(pcb);
 const topTex=boardTexture(),backTex=boardTexture(true);
 const top=new T.Mesh(new T.PlaneGeometry(18,12),new T.MeshStandardMaterial({map:topTex,roughness:.75,metalness:.1,transparent:true,alphaTest:.1}));top.rotation.x=-Math.PI/2;top.position.y=.094;group.add(top);
 const back=new T.Mesh(new T.PlaneGeometry(18,12),new T.MeshStandardMaterial({map:backTex,roughness:.8,transparent:true,alphaTest:.1}));back.rotation.x=Math.PI/2;back.position.y=-.095;group.add(back);
 for(const u of [.025,.975])for(const v of [.035,.965]){const [x,z]=xy(u,v);const ring=new T.Mesh(new T.RingGeometry(.14,.24,24),materials.gold);ring.rotation.x=-Math.PI/2;ring.position.set(x,.11,z);group.add(ring);const backRing=ring.clone();backRing.rotation.x=Math.PI/2;backRing.position.y=-.11;group.add(backRing);}

 function chip(u,v,w,d,lines,desc){const [x,z]=xy(u,v);batch('solder',x,.13,z,w+.12,.06,d+.12);const m=box('chip',x,.24,z,w,.22,d);topLabel(lines,x,z,w*.9,d*.85,.356);const pins=Math.ceil(w/.13);for(let i=0;i<pins;i++){const px=x-w/2+(i+.5)*w/pins;batch('solder',px,.16,z-d/2-.05,.06,.04,.16);batch('solder',px,.16,z+d/2+.05,.06,.04,.16);}part(m,lines.join(' '),desc);return m;}
 chip(.735,.385,2.8,2.7,['ALTERA','Cyclone IV GX','EP4CGX150'],'FPGA Cyclone IV GX: nơi mạch phân loại của project được nạp và chạy.');
 const [fx,fz]=xy(.735,.385);const printedRing=new T.Mesh(new T.RingGeometry(1.91,1.925,64),materials.white);printedRing.rotation.x=-Math.PI/2;printedRing.position.set(fx,.115,fz);group.add(printedRing);
 chip(.435,.365,1.95,1.95,['intel','ATOM N2600'],'CPU Intel Atom N2600. Project Iris dùng FPGA, chưa sử dụng CPU này.');
 chip(.245,.415,1.95,1.75,['intel','NM10'],'Chipset của hệ máy tính Atom, không tham gia tính SVM trong project.');
 chip(.93,.89,1.9,1.8,['FLASH','64 MB'],'Bộ nhớ Flash trên board. File .sof của bài thực hành được nạp qua JTAG.');
 for(const [u,v,w,d,t] of [[.68,.535,1.15,.5,'SDRAM'],[.79,.535,1.15,.5,'SDRAM'],[.67,.58,1.35,.45,'SRAM'],[.80,.58,1.35,.45,'SRAM'],[.39,.50,.7,.5,'BIOS']])chip(u,v,w,d,[t],'Bộ nhớ và linh kiện hỗ trợ của DE2i-150; hình học giản lược theo ảnh manual.');

 // Connector bodies are raised above the PCB, with dark cavities and metal shells.
 function port(u,w,d,name,kind='usb'){
  const [x,z]=xy(u,.015);const h=kind==='ethernet'?1.12:.65;
  box('black',x,.12+h/2,z,w,h,d);box('metal',x,.13+h/2,z,w+.07,h,d+.06);
  box('black',x,.12+h*.44,z-d/2-.04,w*.81,h*.67,.04);
  batch(kind==='vga'?'blue':'black',x,.14+h*.45,z-d/2-.07,w*.6,h*.4,.05);
  if(kind==='usb')for(let j=0;j<4;j++)batch('gold',x-w*.22+j*w*.145,.23,z-d/2-.1,.055,.055,.1);
  const handle=part(box('metal',x,.13+h,z,w,.025,d),name,`${name}: cổng có trên bo thật. Trong project, USB-Blaster dùng nạp mạch; dữ liệu PC đi qua adapter UART nối JP3.`);
  return handle;
 }
 port(.11,.9,1.15,'USB HOST 1/2');port(.18,.9,1.15,'USB HOST 3/4');port(.265,1.05,.85,'HDMI OUT','hdmi');port(.365,1.7,1.03,'VGA OUT (Atom)','vga');
 port(.55,1.08,1.25,'GIGABIT ETHERNET','ethernet');port(.66,1.95,1.0,'RS-232 / DB9','db9');port(.835,1.8,1.03,'VGA OUT (FPGA)','vga');port(.947,.67,.9,'USB-BLASTER / JTAG');
 for(let i=0;i<2;i++){const [x,z]=xy(.754+i*.039,.03);box('metal',x,.45,z,.5,.7,.8);cylinder('black',x,.82,z,.18,.025);}
 for(const [u,v,color] of [[.018,.16,0xe889b0],[.018,.215,0x86bdca],[.018,.27,0xa3caa1]]){const [x,z]=xy(u,v);const mat=new T.MeshStandardMaterial({color,roughness:.6});box(mat,x,.3,z,.7,.42,.48);}
 for(const v of [.49,.57,.65,.75]){const [x,z]=xy(.025,v);box('black',x,.32,z,.75,.5,.62);batch('metal',x-.39,.3,z,.04,.35,.5);}
 const [powerX,powerZ]=xy(.025,.865);box('black',powerX,.36,powerZ,.75,.55,.6);cylinder('metal',powerX,.65,powerZ,.13,.08);
 const [buzzerX,buzzerZ]=xy(.035,.035);cylinder('black',buzzerX,.42,buzzerZ,.32,.55);cylinder('plastic',buzzerX,.71,buzzerZ,.07,.02);

 // DDR3 SODIMM socket and a removable-looking module, as visible in the manual.
 const [mx,mz]=xy(.44,.63);box('black',mx,.24,mz,5.5,.22,1.14);box('green',mx,.4,mz,5.05,.15,.97);
 for(let i=0;i<6;i++)batch('chip',mx-2.0+i*.79,.53,mz,.63,.13,.65);
 for(let i=0;i<55;i++)batch('gold',mx-2.5+i*.091,.42,mz+.5,.035,.06,.17);
 for(const side of [-1,1])box('white',mx+side*2.77,.4,mz,.16,.38,1.3);
 topLabel(['DDR3','SODIMM'],mx,mz,1.2,.7,.61,'#245640');

 // Expansion headers, their sockets and individual gold contacts.
 for(const [u,v,w,d,name] of [[.855,.36,.56,4.4,'HSMC'],[.95,.39,.45,4.0,'JP3 / GPIO']]){
  const [x,z]=xy(u,v),m=box('black',x,.32,z,w,.44,d);part(m,name,name==='JP3 / GPIO'?'JP3: UART RX ở G16, TX ở F17, chung GND. Dùng UART TTL 3,3 V.':'Cổng mở rộng HSMC, chưa dùng trong project Iris.');
  for(let j=0;j<20;j++)for(const side of [-1,1])batch('gold',x+side*w*.22,.56,z-d*.45+j*d*.9/19,.055,.1,.055);
 }
 const [lx,lz]=xy(.766,.70);box('green',lx,.25,lz,5.9,.18,2.15);box('black',lx,.42,lz,5.35,.3,1.65);box('plastic',lx,.59,lz,4.7,.07,1.24);
 const lcd=box(new T.MeshStandardMaterial({color:0x173a31,roughness:.32,metalness:.1}),lx,.64,lz,4.45,.025,.98);part(lcd,'LCD 16 × 2','Màn hình LCD 16×2 có trên DE2i-150. Project này hiển thị kết quả trên HEX; chưa sử dụng LCD.');
 for(const side of [-1,1])for(const edge of [-1,1])cylinder('metal',lx+side*2.76,.37,lz+edge*.87,.09,.06,12);
 for(let i=0;i<16;i++)batch('gold',lx-2.6+i*.13,.45,lz-.97,.055,.3,.055);

 // Eight complete 3D seven-segment packages, including four unused displays.
 const redOff=new T.MeshStandardMaterial({color:0x48241e,roughness:.6});
 const redOn=new T.MeshStandardMaterial({color:0xff542c,emissive:0xff3519,emissiveIntensity:1.7,roughness:.4,toneMapped:false});
 for(let i=0;i<8;i++){
  const index=7-i,[x,z]=xy(.25+i*.048,.79);box('cream',x,.22,z,.74,.2,.97);box('plastic',x,.335,z,.65,.055,.88);
  const digit={index,segments:[]};for(const [name,pts] of Object.entries(segments)){
   const sh=new T.Shape();pts.forEach(([a,b],j)=>j?sh.lineTo((a-.5)*.61,(.5-b)*.84):sh.moveTo((a-.5)*.61,(.5-b)*.84));sh.closePath();
   const mesh=new T.Mesh(new T.ShapeGeometry(sh),redOff);mesh.rotation.x=-Math.PI/2;mesh.position.set(x,.368,z);group.add(mesh);digit.segments.push({name,mesh});
  }digits.push(digit);
 }
 function ledBank(count,start,step,v,color,arr){
  const on=new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:1.5,toneMapped:false,roughness:.3});const off=new T.MeshStandardMaterial({color:color===0xff381b?0x62352c:0x385b2e,roughness:.5});
  for(let i=0;i<count;i++){const [x,z]=xy(start+i*step,v);batch('solder',x,.15,z,.16,.04,.2);const mesh=box(off,x,.24,z,.11,.16,.19);arr.push({index:count-1-i,mesh,on,off});}
 }
 ledBank(18,.105,.0315,.875,0xff381b,red);ledBank(9,.682,.0235,.875,0x75f243,green);

 // All 18 switches are physical objects. Only SW0..5 feed the Iris design.
 for(let i=0;i<18;i++){
  const index=17-i,[x,z]=xy(.105+i*.0315,.944),id=`sw-${index}`;
  batch('solder',x,.14,z,.41,.06,.77);const base=box('black',x,.26,z,.37,.21,.7);
  box('metal',x-.19,.3,z,.035,.14,.76);box('metal',x+.19,.3,z,.035,.14,.76);
  const lever=box('cream',x,.42,z+.16,.25,.17,.27);
  const desc=index>5?'Công tắc có trên bo thật nhưng không nối vào logic Iris. Bạn vẫn có thể gạt để quan sát.':({0:'0: PC UART. 1: mẫu ROM độc lập, khi SW4=0.',1:'Bit thấp của chỉ số mẫu ROM SW3:1.',2:'Bit giữa của chỉ số mẫu ROM SW3:1.',3:'Bit cao chọn mẫu ROM; ở BIST bật lên để xem latency.',4:'0: PC/ROM. 1: tự kiểm tra BIST.',5:'Trong BIST: 0 chọn 150 mẫu, 1 chọn 30 mẫu test.'})[index];
  part(base,'SW'+index,desc,id);part(lever,'SW'+index,desc,id);switches.push({index,lever});
  for(const dz of [-.23,0,.23])batch('solder',x,-.15,z+dz,.085,.09,.08);
 }
 // Four keycaps (left-to-right KEY3, KEY2, KEY1, KEY0), with press travel.
 for(let i=0;i<4;i++){
  const index=3-i,[x,z]=xy(.68+i*.055,.944);box('metal',x,.21,z,.83,.15,.78);box('black',x,.32,z,.69,.1,.64);
  const cap=cylinder('plastic',x,.45,z,.255,.18,28);keys.push({index,cap,restY:.45});
  part(cap,'KEY'+index,index===0?'Reset mạch; giữ nguyên vị trí các công tắc.':index===1?'Chạy mẫu ROM hoặc bắt đầu BIST. Trong chế độ PC, dữ liệu đến từ UART.':'Nút có trên bo thật, chưa dùng trong logic Iris.',`key${index}`);
 }
 const [px,pz]=xy(.045,.944);cylinder('metal',px,.25,pz,.25,.18);cylinder('black',px,.4,pz,.17,.2);

 // Populate unoccupied PCB areas with small packages and solder pads, batched.
 let seed=150;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 const occupied=[[.16,.32,.42,.51],[.36,.27,.51,.45],[.64,.22,.83,.58],[.29,.55,.60,.70],[.60,.60,.94,.80],[.055,.76,.90,1],[.815,.14,.98,.61]];
 for(let i=0;i<420;i++){
  const u=.06+rand()*.87,v=.14+rand()*.72;if(occupied.some(([a,b,c,d])=>u>a&&u<c&&v>b&&v<d))continue;
  const [x,z]=xy(u,v),w=.08+rand()*.18,d=.055+rand()*.1;batch(i%4?'black':'cream',x,.14,z,w,.065,d);batch('solder',x-w*.65,.12,z,.06,.05,d*1.15);batch('solder',x+w*.65,.12,z,.06,.05,d*1.15);
 }
 for(const [u,v,w,d] of [[.16,.68,.7,.7],[.57,.26,.6,.6],[.27,.22,.7,.6],[.57,.50,.6,.6],[.09,.38,.45,.6]])chip(u,v,w,d,['IC'],'Linh kiện hỗ trợ được tái dựng theo bố trí tổng thể của manual.');

 // Simplified mSATA, Wi-Fi and coin-cell holder on the underside.
 for(const [u,v,w,d,name] of [[.57,.72,2.8,2.05,'mSATA'],[.77,.72,2.1,1.95,'Wi-Fi']]){
  const [x,z]=xy(u,v);box('green',x,-.26,z,w,.22,d);box('chip',x,-.43,z,w*.5,.13,d*.58);
  const t=labelTexture([name,'TERASIC'], '#d8dfd6','#313b38'),label=new T.Mesh(new T.PlaneGeometry(w*.7,d*.55),new T.MeshStandardMaterial({map:t}));label.rotation.x=Math.PI/2;label.position.set(x,-.51,z);group.add(label);
 }
 const [bx,bz]=xy(.91,.79);cylinder('bronze',bx,-.29,bz,.7,.32,32);cylinder('metal',bx,-.46,bz,.59,.04,32);
 for(let i=0;i<100;i++){const u=.07+rand()*.86,v=.12+rand()*.72,[x,z]=xy(u,v);batch('solder',x,-.12,z,.07,.03,.1);}
 // Material batches reduce draw calls while keeping pin/solder details in 3D.
 const unit=new T.BoxGeometry(1,1,1),matrix=new T.Matrix4(),q=new T.Quaternion();
 for(const [mat,items] of batches){const inst=new T.InstancedMesh(unit,materials[mat],items.length);items.forEach((p,i)=>{q.setFromAxisAngle(new T.Vector3(0,1,0),p.rot);matrix.compose(new T.Vector3(p.x,p.y,p.z),q,new T.Vector3(p.w,p.h,p.d));inst.setMatrixAt(i,matrix);});inst.castShadow=true;inst.receiveShadow=true;group.add(inst);}
 return {group,parts,controls,occluders:[pcb],switches,keys,digits,red,green,
  setState(state){
   switches.forEach(({index,lever})=>{lever.position.z=xy(.105+(17-index)*.0315,.944)[1]+(state.sw[index]?-.16:.16);});
   const display='    '+state.display;
   digits.forEach(d=>{const active=glyphs[display[7-d.index]]||'';d.segments.forEach(({name,mesh})=>mesh.material=active.includes(name)?redOn:redOff);});
   red.forEach(l=>l.mesh.material=(state.counter&(1<<l.index))&&l.index<8?l.on:l.off);
   green.forEach(l=>l.mesh.material=l.index<8&&state.green[l.index]?l.on:l.off);
  },
  press(id,down){const k=keys.find(k=>`key${k.index}`===id);if(k)k.cap.position.y=k.restY-(down ? .07 : 0);},
  dispose(){const geos=new Set(),mats=new Set(),tex=new Set();group.traverse(o=>{if(o.geometry)geos.add(o.geometry);if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>mats.add(m));});Object.values(materials).forEach(m=>mats.add(m));mats.add(redOn);mats.add(redOff);[...red,...green].forEach(l=>{mats.add(l.on);mats.add(l.off);});mats.forEach(m=>{if(m.map)tex.add(m.map);m.dispose();});geos.forEach(g=>g.dispose());tex.forEach(t=>t.dispose());}
 };
}
