import {writeFileSync} from 'node:fs';

// 四组立体声总线依次承载鼓、乐器、混响发送及左右交替的延迟。
const rate=48000, len=24*rate, tau=2*Math.PI;
const {sin,cos,exp,sqrt,abs,max,min,tanh,pow}=Math;
const tracks=Array.from({length:8},()=>new Float64Array(len));
const hz=n=>440*2**((n-69)/12);
let seed=572857;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const noise=()=>random()*2-1;
const clamp=x=>min(1,max(0,x));
function play(start,seconds,volume,pan,wet,echo,voice,drums=false){
  const anchor=Math.round(start*rate),n=Math.round(seconds*rate),i=drums?0:2;
  for(let k=0;k<n;k++){
    const t=k/rate,u=k/n,j=anchor+k;
    const p=typeof pan==='number'?pan:pan(u);
    const v=volume*voice(t,u,k)*min(1,(n-k)/467);
    if(j<0||j>=len)continue;
    const a=v*sqrt(.5-.5*p),b=v*sqrt(.5+.5*p);
    tracks[i][j]+=a;tracks[i+1][j]+=b;
    tracks[4][j]+=wet*a;tracks[5][j]+=wet*b;
    tracks[6][j]+=echo*a;tracks[7][j]+=echo*b;
  }
}
// 皮鼓扫频和短促的槌头瞬态分开包络。
const hits=[];
function kick(at,v=1,base=49){
  hits.push([at,v]);
  play(at,.58,.737*v,0,.064,0,(t)=>{
    const ph=tau*(base*t+2.32*(1-exp(-t*40))+.41*(1-exp(-t*430)));
    const body=(sin(ph)+.24*sin(2*ph+.2)*exp(-t*24))*exp(-t*8.1);
    return tanh(body*1.89)*min(1,t*2400)+.26*noise()*exp(-t*395);
  },true);
}
function snare(at,v=1){
  let lp=0,lo=0;
  play(at,.32,.375*v,.068,.32,.043,t=>{
    const x=noise(); lp+=.45*(x-lp);lo+=.093*(lp-lo);
    let burst=0;
    for(const d of [0,.009,.019])if(t>d)burst+=exp(-(t-d)*144);
    const tone=sin(tau*(186*t+.99*(1-exp(-t*83))))*exp(-t*29);
    return .89*tone+(lp-lo)*(.73*burst+.98*exp(-t*17));
  },true);
}
function cymbal(at,v=.3,decay=.042,pan=.28){
  let a=0,b=0;
  play(at,decay*4,.235*v,pan,.092,0,t=>{
    let x=noise();a+=.64*(x-a);b+=.72*(a-b);
    return ((x-b)+.19*sin(45357*t+1.7*sin(23556*t)))*exp(-t/decay);
  },true);
}
function tap(at,v=1,p=0,n=82){
  const f=hz(n);
  play(at,.24,.199*v,p,.354,.14,t=>
    ((sin(tau*f*t)+.45*sin(tau*f*t*1.56)+.52*sin(tau*f*t*2.65))*exp(-t*65)+noise()*.95*exp(-t*196))*min(1,t*4200),true);
}
// 以短促擦弦、逐次衰减的泛音及指压滑音模仿拨弦。
function pluck(at,n,v,pan=0,bend=0,tail=1.6){
  const f=hz(n),offset=random()*.31;
  let tone=0,low=0;
  play(at,tail,.282*v,pan,.493,.28,t=>{
    const age=t*1.6/tail;
    const dl=max(t-.175,0),pitch=f*(t+.00017*(1-exp(-t*34))+bend*.058*(dl-(1-exp(-dl*17))/17));
    const a=tau*pitch+sin(t*31)*.096*clamp(t*3);
    let sum=0;
    for(let i=1;i<13;i++){
      sum+=sin(a*i*(1+.000071*i*i)+i*offset)*sin(i*1.03)/i*exp(-age*(2.9+i*1.36));
    }
    tone+=.61*(noise()-tone);low+=.16*(tone-low);
    return (sum*1.35+.58*(tone-low)*exp(-t*112))*min(1,t*950);
  });
}
function bell(at,n,v,p=0,tail=2.1){
  const f=hz(n);
  play(at,tail,.18*v,p,.61,.36,t=>{
    const x=tau*t*f,y=t/tail;
    return (sin(x+.73*sin(3.501*x)*exp(-t*41))+.52*sin(x*2.006)*exp(-11*y)+.24*sin(x*3.99)*exp(-17*y)+.19*sin(x*5.43)*exp(-25*y))*exp(-5*y)*min(1,t*710);
  });
}
function flute(at,n,duration,v,p,from=-2){
  let phase=0,low=0,band=0;
  play(at,duration,.175*v,p,.68,.21,(t,u)=>{
    const f=hz(n)*pow(2,(from*exp(-t*31)+.133*sin(31*t)*clamp(t*3.1)+.052*sin(7*t))/12);
    phase+=tau*f/rate;
    low+=(noise()-low)*.36;band+=(low-band)*.11;
    const breath=.8+.17*sin(t*16)+.07*cos(t*35);
    let air=(low-band)*(.18+.74*exp(-t*29));
    return (sin(phase+.21*sin(phase*2))*breath+.19*sin(phase*2)+air)*clamp(t*16)*clamp((1-u)*5.6);
  });
}
// 宽声场弦乐铺底，音色随起音变亮，随后缓慢沉下去。
function chord(at,notes,duration,vol,attack=.21){
  notes.forEach((n,i)=>{
    for(let k=-1;k<=1;k+=2){
      const f=hz(n)*(1+.00238*k),off=random()*6;
      play(at,duration,vol*.092,k*(.39+.13*(i%4)),.49,.067,(t,u)=>{
        const phase=t*tau*f+off+.16*sin((1.4+i*.63)*t+off);
        let v=0;
        for(let j=1;j<=9;j++)v+=sin(phase*j)*exp(-(.185+.17*cos(u*6.28))*j)/j;
        return v*clamp(t/attack)*clamp((1-u)*3.35);
      });
    }
  });
}
function bass(at,n,d,v=1,edge=1){
  let f=hz(n);
  play(at,d,.388*v,0,.044,0,(t,u)=>{
    const p=tau*f*(t+.00081*(1-exp(-t*98)));
    const mod=(.49+1.28*exp(-t*15))*edge;
    return tanh(1.6*sin(p)+.49*sin(2*p+.18)+.246*edge*sin(3*p+mod*sin(2*p))+.136*edge*sin(4*p+.24))*clamp(t*88)*clamp((1-u)*5.83);
  });
}
function boom(at,v){
  let b=0;
  play(at,2.37,.455*v,0,.26,0,t=>{
    b+=.037*(noise()-b);
    return (sin(tau*(32*t+3.03*(1-exp(-6*t))))+.41*sin(tau*69.3*t)+1.62*b)*exp(-3.3*t)*clamp(t*148);
  },true);
}
// 风声、扇面擦响和反向吸气声使用两级带通与移动声像。
function wind(at,d,v,pan,bright=1,rev=false){
  let a=0,b=0,theta=0;
  play(at,d,.201*v,pan,.35,.036,(t,u)=>{
    const e=rev?u**2.9:sin(pi*u)**2;
    const cf=min(.86,.014+bright*(.046+.43*e*e));
    a+=cf*(noise()-a);b+=cf*.28*(a-b);
    theta+=.004+.0048*bright+.027*(rev?u:1-u);
    return (1.58*(a-b)+.15*sin(theta+.74*sin(theta)))*e;
  });
}
const pi=Math.PI;

// 十二小节。主旋律围绕升 F 小调五声骨架展开，记谱统一使用音高编号。
const motif=[78,81,85,83,81,78,76,73];
kick(0,.73);boom(.004,.32);bell(.008,90,.696,.12);pluck(.016,54,.89,-.16);
wind(-.071,.789,1.06,u=>u-.48,.93);
tap(.456,.89,-.5);tap(.515,.62,.21,94);
pluck(.535,78,.95,-.32);pluck(.73,81,.71,.37);
bass(.93,30,.53,.69,.46);kick(1,.79);bell(1,85,.88,.32);
chord(0,[42,49,57,64,68],2.01,.68);
for(let i=0;i<7;i++)tap(1.5+i*.059,.19+.057*i,.62-.21*i,69+3*i);
wind(1.32,.683,1.47,u=>.7-1.28*u,1.15,true);
function groove(at,variant){
  for(const p of (variant?[0,.376,.751,1.124,1.5,1.873]:[0,.746,1,1.376])){
    kick(at+p,p===0?1:p>1.85?.48:.82);
  }
  snare(at+.5,.88);snare(at+1.5,.96);
  for(let k=0;k<16;k++){
    const pos=at+.125*k+(k%2?.01:0);
    let amp=k%4===2?.64:k%2?.226:.372;
    if(k%2===0||random()>.33)cymbal(pos,amp*(.88+.23*random()),k%8===2?.098:.024,.53*cos(k*4));
  }
  tap(at+.628,.53,.48,78);tap(at+1.25,.56,-.31,69);tap(at+1.75,.58,.36,81);
}
groove(2,0);
for(const [t,n,d] of [[2,30,.34],[2.38,42,.14],[2.75,33,.22],[3,28,.35],[3.375,25,.26]])bass(t,n,d);
for(const [t,n,v] of [[2,66,1],[2.25,78,.5],[2.5,64,.83],[2.75,76,.54],[3,61,1],[3.25,73,.63]])pluck(t,n,v,.27*cos(12*t));
wind(1.964,.316,.96,u=>u*1.4-.71,1.65);
wind(3.31,.69,1.67,u=>.56-u,1.03,true);
for(let k=0;k<9;k++)cymbal(3.445+k*.061,.26+k*.073,.019,k%2?.41:-.41);

// 莲花的开放由缓慢的弦乐与拨弦接住。
kick(4,.81);kick(4.751,.47);kick(5,.751);kick(6,.69);kick(6.75,.49);
for(let j=0;j<8;j++){
  cymbal(4.25+.5*j,.31,.079,.47*cos(13.*j));
  tap(4.375+.5*j,.29,.25*sin(j),j%2?73:78);
}
boom(4,.45);
flute(4.23,69,.776,.61,-.195,-2);flute(4.972,73,.97,.55,.15,-1);
flute(6.076,71,.808,.65,-.18,-2);flute(6.841,68,.659,.57,.22,3);
chord(3.965,[38,45,54,57,61],2.24,1.07,.053);
chord(5.994,[40,47,54,56,61],2.11,1.05,.063);
for(const [t,n,d] of [[4,38,.33],[4.39,37,.19],[4.75,33,.35],[5.13,30,.47],[5.75,33,.21],[6,28,.627],[6.75,40,.224],[7,37,.35],[7.376,32,.19]])bass(t,n,d,.86);
for(let k=0;k<8;k++){
  const t=4+k*.5;
  bell(t+.119,motif[k],.82,.5*sin(t*3),1.61);
  pluck(t,motif[k]-12,.84,.32*cos(3*t),k===3?-2:0);
  if(k%2===0)bell(t+.31,motif[k]+12,.32,.59*sin(t),.74);
}
wind(3.93,.615,1.2,u=>u-.4,.58);
wind(5.51,.95,1.14,u=>.55-u,.81);
for(let k=0;k<8;k++)tap(7.54+k*.055,.38+.042*k,-.47+.139*k,66+5*k);
wind(7.007,1.59,1.29,u=>1.1*u-.5,.56);

// 山水留白，声部也从完整鼓组收束为独奏。
boom(8,.58);kick(8,.392,46);cymbal(8,.56,.49,-.42);
chord(7.95,[35,42,49,54,57,61],3.94,1.13,.53);
chord(11.13,[38,45,52,57,61,66],2.91,1.01,.58);
for(const [t,n,v,p,b=0] of [[8,47,1,-.27],[8.028,54,.83,.19],[8.067,61,.9,-.1],[8.109,69,.87,.33],[8.74,73,.87,-.38],[9.5,78,.533,.21],[10.125,69,.85,-.19],[10.26,71,.78,.18,2],[11,61,.93,-.34],[11.26,66,.59,.33],[11.5,69,.86,-.16],[12,73,.944,.29,-2],[12.75,69,.73,-.32],[13,66,.73,.15]])pluck(t,n,v,p,b,2.07);
for(const [t,n,d,v,b] of [[8.98,78,.7,.83,-3],[9.612,81,.35,.87,-1],[9.918,83,.84,.88,-2],[10.753,81,.32,.718,2],[11.053,78,1.164,.89,2],[12.36,73,.91,.85,1],[13.22,76,.55,.65,-2]])flute(t,n,d,v,.091,b);
for(let k=0;k<5;k++){
  wind(8.43+k*1.208,.69,.22+k*.12,u=>-.54+.174*k+u*.3,.195);
}
wind(8.012,5.41,.32,.33,.14);wind(8.313,5.414,.25,-.51,.24);
for(let k=0;k<11;k++){
  const t=13.36+.06*k;
  pluck(t,[54,57,61,64,66,69,71,73,76,78,81][k],.51+.016*k,.7-k*.138,0,.928);
}
wind(13.34,.658,1.63,u=>1.45*u-.66,1.17,true);
for(let i=0;i<13;i++)tap(13.74+.036*i,.22+.027*i,.45*sin(i*2),73+i*.52);

// 蝶翼两次开合后，低音与鼓同步进入最后的高潮。
kick(14,.94);snare(14.5,.72);kick(14.75,.61);kick(15,.9);
chord(13.975,[40,47,56,59,66],2.22,1.01,.22);
bass(14,28,.68,.86,.64);bass(14.75,40,.21,.75);bass(15,32,.47,.86);
bell(14,85,.92,.21);bell(14.49,90,.76,-.38);bell(15,93,.72,.29);
for(let k=0;k<16;k++){
  const t=14+.125*k;
  cymbal(t,.25+.18*(k%2),.044,.26*cos(k));
  if(k>7)tap(t,.239+.02*(k-8),.32*cos(k),64+2*k);
}
wind(14.19,.64,.96,u=>u-.71,.42);
wind(15.14,.857,1.89,u=>.6-1.18*u,1.5,true);
groove(16,1);groove(18,0);boom(16,.79);cymbal(16,.81,.36,-.32);
chord(15.92,[42,49,57,61,68],2.224,1.53,.115);
chord(17.927,[38,45,54,57,64],1.35,1.51,.11);
chord(18.975,[40,47,56,59,66],1.183,1.34,.092);
for(const [t,n,d] of [[16,30,.34],[16.375,30,.28],[16.75,42,.275],[17.125,33,.33],[17.5,37,.35],[17.875,42,.12],[18,38,.59],[18.75,33,.21],[19,28,.34],[19.375,32,.25]])bass(t,n,d,.93,1.21);
for(let k=0;k<16;k++){
  const n=[78,81,85,88,90,85,81,78,81,85,88,85,83,80,76,73][k];
  pluck(16+.25*k,n-12,.93,.38*sin(k*2.1));
  bell(16+.25*k,n,k%2?.45:.674,.45*cos(k*2.1),.81);
}
wind(16,1.09,.83,u=>u-.57,.875);
wind(17.39,1.46,.88,u=>.53-u,.69);
wind(19.142,.81,1.44,u=>u-.52,1.92,true);
for(let k=0;k<3;k++){
  const at=20+.5*k;
  kick(at,.634-k*.14,48);bass(at,[30,33,37][k],.376,.58,.473);
  pluck(at+.018,[66,69,73][k],.87,.32*cos(5*k),0,2.1);
  bell(at+.125,[78,81,85][k],.437,.39*sin(k),1.92);
  tap(at,.94,k%2?.35:-.35,[78,81,85][k]);
  wind(at-.096,.48,.556,u=>.43-u,.44);
}
chord(19.867,[42,49,54,57,64],2.379,.903,.097);
tap(21.481,.343,-.22,75);tap(21.542,.217,.36,87);
wind(21.65,.324,.66,.17,.33,true);
chord(21.97,[42,49,54,57,64],1.96,.96,.197);
kick(22,.64);boom(22,.48);
for(let i=0;i<4;i++)pluck(21.855+i*.077,[54,61,69,78][i],.94,-.32+i*.213,0,1.91);
bell(22.433,90,.95,.093,1.83);

// 随画面运动的拟音独立于主旋律，保持全曲鼓点位置不变。
function gliss(at,f0,f1,d,v,pan,texture){
  let phase=0;
  play(at,d,v,pan,.56,.128,(t,u)=>{
    phase+=tau*f0*pow(f1/f0,u)/rate;
    const partial=sin(phase*2.03+.34*sin(phase*3.19));
    return (sin(phase+partial*texture*(1-u))+.32*partial)*pow(sin(pi*u),1.46);
  });
}
gliss(.295,142,474,.226,.107,u=>.64*u-.47,.57);
gliss(1.52,64,277,.472,.138,u=>.51-u,.29);
gliss(3.731,391,73,.45,.044,u=>u-.43,.56);
gliss(4.129,276,923,.266,.079,.57,1.13);
gliss(4.37,390,723,.15,.061,-.42,1.4);
gliss(5.62,98,349,.537,.034,u=>u-.44,.32);
for(let j=0;j<20;j++){
  const t=5.962+j*.082;
  bell(t,[78,81,85,88,90][j%5],.098,.55*cos(.79*j),.68);
}
gliss(7.352,77,588,.647,.036,u=>.6-u,.35);
gliss(8.01,176,46.25,1.16,.104,-.19,.27);
for(let t of [10.40,11.61,12.82,13.98]){
  wind(t-.21,.402,.6+(t-10)*.18,u=>.41*u-.11,.253);
  wind(t-.067,.24,.41,u=>.35-u,.89);
}
gliss(13.726,109,712,.428,.098,u=>u-.56,.85);
gliss(15.62,128,1053,.374,.102,u=>.59-u,1.47);
gliss(16,692,52.4,.61,.044,u=>u-.32,.77);
for(let side of [-1,1]){
  let a=0,b=0,phase=0;
  play(16.04,3.944,.065,u=>side*.64*cos(u*4.8),.28,.025,(t,u)=>{
    const speed=sin(u*6.28+side)*.5+.5;
    const f=hz(u<.496?42:u<.747?38:40);
    phase+=tau*f/rate*(1+side*.002);
    const x=tanh(3*sin(phase+1.23*speed*sin(phase*3.003))+.65*sin(4*phase))+.13*noise();
    a+=(x-a)*(.048+.211*speed);b+=(a-b)*.037;
    return (a-b)*sin(pi*u)*(1+.22*cos(t*8*pi));
  });
}
// 每次烟花绽开都伴随一声轻柔的钟音和向两侧散开的沙响。
for(const [i,at] of [16.03,16.46,17.35,17.86,18.15,18.64,19.11].entries()){
  const pan=[.47,-.41,-.1,.61,-.65,.31,-.27][i];
  bell(at+.068,[85,90,81,85,90,85,83][i],.36,pan,1.5);
  wind(at-.078,.683,.495,pan,.54);
  for(let j=0;j<15;j++)cymbal(at+.164+random()*.57,.071,.031,pan+noise()*.211);
}
wind(19.86,1.34,1.047,u=>u-.5,.53);
// 反馈混响以八路正交散射延长尾音，并用底鼓侧链为节拍留出空间。
const line=[1429,1601,1777,1931,2203,2383,2539,2789].map(l=>new Float64Array(l));
const filters=new Float64Array(8),duck=new Float64Array(len);
for(let [t,v] of hits)for(let k=0;k<.36*rate;k++){
  let i=Math.round(t*rate)+k;
  duck[i]=max(duck[i],v*.46*exp(-k/rate*11.7));
}
let leftDC=0,rightDC=0;
for(let j=0;j<len;j++){
  let dl=0,dr=0;
  if(j>=18000){
    dl=tracks[7][j-18000]*.62;dr=tracks[6][j-18000]*.62;
    tracks[6][j]+=.58*dl;tracks[7][j]+=.58*dr;
  }
  let sum=0,l=0,r=0;
  for(let k=0;k<8;k++){
    const tap=line[k],v=tap[j%tap.length];
    filters[k]+=.489*(v-filters[k]);sum+=filters[k];
    l+=v*(k%2?1:-1);r+=v*(k%4<2?1:-1);
  }
  for(let k=0;k<8;k++){
    const tap=line[k],sgn=k<4?1:-1;
    tap[j%tap.length]=(sum*.25-filters[k])*.824+sgn*.41*(tracks[4+(k%2)][j]+(k%2?dr:dl)*.21);
  }
  const blend=(1-duck[j]),fade=clamp((len-j)/22200);
  const a=tracks[0][j]+blend*(tracks[2][j]+dl+l*.243);
  const b=tracks[1][j]+blend*(tracks[3][j]+dr+r*.243);
  leftDC+=.00193*(a-leftDC);rightDC+=.00193*(b-rightDC);
  tracks[0][j]=.824*tanh((a-leftDC)*1.103)*fade;
  tracks[1][j]=.824*tanh((b-rightDC)*1.103)*fade;
}
// 保存独立的二十四位立体声原始混音，交由母带流程做最后响度检查。
const buf=Buffer.alloc(44+len*6);
buf.write('RIFF',0);buf.writeUInt32LE(36+len*6,4);buf.write('WAVEfmt ',8);
buf.writeUInt32LE(16,16);buf.writeUInt16LE(1,20);buf.writeUInt16LE(2,22);
buf.writeUInt32LE(rate,24);buf.writeUInt32LE(rate*6,28);buf.writeUInt16LE(6,32);buf.writeUInt16LE(24,34);
buf.write('data',36);buf.writeUInt32LE(len*6,40);
for(let i=0;i<len;i++)for(let k=0;k<2;k++)buf.writeIntLE(Math.round(8388607*tracks[k][i]),44+6*i+k*3,3);
writeFileSync(process.argv[2],buf,{flag:'wx'});
