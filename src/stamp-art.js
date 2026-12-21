// Original line stamps used on the live map, in the passport and on its
// local souvenir. Paths are in a 24 × 24 coordinate system.
export const stamps={
  cycle:'M2 15a4 4 0 1 0 8 0 4 4 0 0 0-8 0M14 15a4 4 0 1 0 8 0 4 4 0 0 0-8 0M6 15l4-8h6l2 8M8 5h4M9 8l3 7 4-8-1-3h3',
  books:'M3 6q5-3 9 0 4-3 9 0v14q-5-3-9 0-4-3-9 0zM12 6v14M6 10l3 .5M15 10l3-.5',
  maple:'M12 22v-5l-7 1 1-2-5-5 3-1V7l5 3-1-6 2 1 2-4 2 4 2-1-1 6 5-3v3l3 1-5 5 1 2-7-1',
  orbit:'M5 12a7 7 0 1 1 14 0 7 7 0 1 1-14 0M4 13c-7 8 3 6 10 2s12-10 4-8M4 5v-3M2.5 3.5h3',
};
export const stampIcon=s=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+stamps[s.id]+'"/></svg>';

export function souvenir(visitor,sites,lang) {
  const cn=lang==='zh', c=document.createElement('canvas');
  c.width=1680;c.height=1040;
  const ctx=c.getContext('2d');
  const navy='#102943',ink='#173753',aqua='#95eece',paper='#fff7e5';
  const text=(str,x,y,size,weight=650,fill=ink,maxWidth=1350)=>{
    ctx.font=weight+' '+size+'px "Segoe UI","Microsoft YaHei",sans-serif';
    ctx.fillStyle=fill;ctx.fillText(str,x,y,maxWidth);
  };
  const ring=(x,y,r,stroke,w,fill)=>{
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
    if(fill) {ctx.fillStyle=fill;ctx.fill();}
    ctx.lineWidth=w;ctx.strokeStyle=stroke;ctx.stroke();
  };
  ctx.fillStyle=navy;ctx.fillRect(0,0,c.width,c.height);
  ctx.save();ctx.beginPath();ctx.rect(0,0,c.width,290);ctx.clip();
  ctx.translate(1290,260);
  for(let i=0;i<26;i++) {
    ctx.rotate(-.054);
    ctx.beginPath();ctx.ellipse(26*i,0,128+13*i,58+14*i,.19,0,Math.PI*2);
    ctx.strokeStyle='#397080';ctx.lineWidth=2;ctx.stroke();
  }
  ctx.restore();
  text('UTSC    /    SCARBOROUGH',104,99,32,730,aqua);
  text(cn?'校园四站集章游':'Four corners stamp walk',100,218,76,750,paper,1140);
  ctx.textAlign='right';
  const date=new Date().toLocaleDateString('en-CA',{timeZone:'America/Toronto',year:'numeric',month:'short',day:'numeric'});
  text(date,1575,105,31,600,paper);
  text('04   /   04',1575,212,64,760,aqua);
  ctx.fillStyle=paper;ctx.fillRect(0,290,1680,750);
  ctx.textAlign='left';text(visitor.name,98,420,57,760,ink,970);
  ctx.textAlign='right';text(cn?'和朋友们走过的路':'A walk to remember',1575,416,34,560,'#477077',410);
  ctx.lineCap='round';ctx.lineJoin='round';ctx.textAlign='center';
  const colors=['#aa5818','#00776a','#bd423c','#624896'];
  ctx.beginPath();ctx.moveTo(220,649);ctx.lineTo(1460,649);
  ctx.setLineDash([4,15]);ctx.lineWidth=4;ctx.strokeStyle='#b8aba1';ctx.stroke();ctx.setLineDash([]);
  sites.forEach((s,i)=>{
    const x=251+i*392.67, y=648, color=colors[i];
    ctx.save();ctx.translate(x,y);ctx.rotate([-.122,.11,-.08,.185][i]);
    ring(0,0,130,color,5,paper);
    ring(0,0,118,color,2);
    ctx.setLineDash([2,10]);ring(0,0,102,color,4);ctx.setLineDash([]);
    ctx.save();ctx.scale(6.6,6.6);ctx.translate(-12,-12);
    ctx.strokeStyle=color;ctx.lineWidth=1.26;ctx.stroke(new Path2D(stamps[s.id]));ctx.restore();
    ring(0,-112,27,color,2,paper);text('0'+(i+1),0,-103,24,780,color);
    ctx.restore();text(s[lang],x,849,33,740,color,334);
  });
  ctx.textAlign='left';text(cn?'UTSC 数字校园   /   虚拟游园纪念':'UTSC DIGITAL TWIN    /    VIRTUAL CAMPUS SOUVENIR',98,979,24,700,'#596777');
  ctx.textAlign='right';text('felixjiashengfu.github.io/utsc-digital-twin',1575,979,24,520,'#596777');
  const a=document.createElement('a');a.download='UTSC-Four-Corners.png';
  a.href=c.toDataURL('image/png');a.click();
}
