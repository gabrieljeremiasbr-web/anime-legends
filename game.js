(() => {
  "use strict";
  const canvas = document.getElementById("battlefield");
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;
  const $ = (id) => document.getElementById(id);

  const HEROES = {
    naruto: {name:"Naruto",cost:150,damage:18,range:132,rate:.74,color:"#f07832",hair:"#f3b338",rarity:"RARO",special:"Rasengan",type:"burst"},
    goku: {name:"Goku",cost:230,damage:34,range:145,rate:1.15,color:"#df7628",hair:"#17151b",rarity:"ÉPICO",special:"Kamehameha",type:"beam"},
    gojo: {name:"Gojo",cost:270,damage:24,range:205,rate:1.05,color:"#263c68",hair:"#e9f2fb",rarity:"LENDÁRIO",special:"Azul Ilimitado",type:"slow"},
    luffy: {name:"Luffy",cost:180,damage:23,range:125,rate:.7,color:"#bf4149",hair:"#191a20",rarity:"RARO",special:"Gomu Gomu",type:"burst"},
    tanjiro: {name:"Tanjiro",cost:190,damage:27,range:150,rate:.9,color:"#28624e",hair:"#1e202a",rarity:"ÉPICO",special:"Respiração da Água",type:"slash"},
    ichigo: {name:"Ichigo",cost:320,damage:43,range:165,rate:1.25,color:"#292d39",hair:"#df793f",rarity:"LENDÁRIO",special:"Getsuga Tensho",type:"beam"}
  };

  const PATH = [[-25,128],[170,128],[170,325],[390,325],[390,150],[620,150],[620,400],[985,400]];
  const PADS = [{x:75,y:238},{x:275,y:65},{x:292,y:425},{x:485,y:250},{x:735,y:68},{x:750,y:475}];
  const state = {
    money:500,gems:0,lives:20,wave:0,kills:0,selectedType:"naruto",selectedTower:null,
    towers:[],enemies:[],projectiles:[],particles:[],spawning:0,spawnTimer:0,
    running:false,paused:false,gameOver:false,mode:"story",lastTime:0,elapsed:0,
    pads:PADS.map((p,i)=>({...p,id:i,tower:null}))
  };
  const pathSegments = [];
  let pathLength = 0;
  for(let i=0;i<PATH.length-1;i++){
    const a=PATH[i],b=PATH[i+1],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    pathSegments.push({a,b,len,start:pathLength}); pathLength+=len;
  }
  function pointOnPath(distance){
    const d=Math.max(0,Math.min(pathLength,distance));
    const seg=pathSegments.find(s=>d<=s.start+s.len)||pathSegments[pathSegments.length-1];
    const t=Math.max(0,Math.min(1,(d-seg.start)/seg.len));
    return {x:seg.a[0]+(seg.b[0]-seg.a[0])*t,y:seg.a[1]+(seg.b[1]-seg.a[1])*t};
  }
  function showAlert(text){const el=$("wave-alert");el.textContent=text;el.classList.remove("show");void el.offsetWidth;el.classList.add("show");}
  function setMessage(text){$("battle-message").textContent=text;}
  function updateUI(){
    $("money").textContent=state.money.toLocaleString("en-US");
    $("gems").textContent=state.gems;
    $("wave").textContent=String(state.wave).padStart(2,"0");
    $("lives").innerHTML=state.lives+' <em>♥</em>';
    $("kills").textContent=state.kills;
    $("unit-count").textContent=state.towers.length+"/6";
    $("next-wave").textContent=String(state.wave+1).padStart(2,"0");
    $("mission-progress").style.width=Math.min(100,state.wave*10)+"%";
    const threat=$("wave-threat"),n=state.wave+1;
    threat.textContent=n<4?"AMEAÇA BAIXA":n<8?"AMEAÇA MÉDIA":"AMEAÇA ALTA";
    threat.className="wave-threat"+(n>=8?" high":n>=4?" medium":"");
    $("start-wave").disabled=state.running||state.gameOver;
    $("pause-button").disabled=!state.running||state.gameOver;
    $("pause-button").textContent=state.paused?"▶ CONTINUAR":"Ⅱ PAUSAR";
    document.querySelectorAll(".hero-card").forEach(card=>{
      const id=card.dataset.unit,hero=HEROES[id];
      card.classList.toggle("selected",state.selectedType===id&&!state.selectedTower);
      card.disabled=state.money<hero.cost||state.towers.length>=6||state.running&&false;
    });
    updateTowerPanel();
  }
  function updateTowerPanel(){
    const t=state.selectedTower;
    $("empty-selection").classList.toggle("hidden",!!t);
    $("tower-details").classList.toggle("hidden",!t);
    if(!t)return;
    const h=HEROES[t.type],upgradeCost=100+t.level*85;
    $("detail-avatar").className="detail-avatar "+t.type;
    $("detail-name").textContent=h.name.toUpperCase();
    $("detail-level").textContent="NÍVEL "+t.level+" · "+h.rarity;
    $("detail-damage").textContent=Math.round(t.damage);
    $("detail-range").textContent=Math.round(t.range);
    $("detail-speed").textContent=t.rate.toFixed(2)+"s";
    $("detail-xp").textContent=t.xp+" / "+t.level*100+" XP";
    $("detail-xp-bar").style.width=Math.min(100,t.xp/(t.level*100)*100)+"%";
    $("upgrade-button").innerHTML="↑ EVOLUIR <small>¥ "+upgradeCost+"</small>";
    $("upgrade-button").disabled=state.money<upgradeCost||t.level>=5;
    $("upgrade-button").title=t.level>=5?"Nível máximo atingido":"Melhora dano, alcance e velocidade";
  }
  function addTower(type,pad){
    const h=HEROES[type];
    if(!h||state.towers.length>=6||state.money<h.cost||pad.tower!==null)return;
    state.money-=h.cost;
    const tower={id:Date.now()+Math.random(),type,pad:pad.id,x:pad.x,y:pad.y,damage:h.damage,range:h.range,rate:h.rate,cooldown:.2,specialTimer:5,level:1,xp:0};
    state.towers.push(tower);pad.tower=tower;state.selectedTower=tower;state.selectedType=type;
    $("canvas-hint").classList.add("hidden");
    setMessage(h.name+" entrou na batalha. Herói posicionado!");
    updateUI();
    spawnParticles(pad.x,pad.y,h.color,18);
  }
  function selectTower(t){
    state.selectedTower=t;state.selectedType=t.type;updateUI();
    setMessage(HEROES[t.type].name+" selecionado. Alcance exibido no campo.");
  }
  function upgradeTower(){
    const t=state.selectedTower;if(!t||t.level>=5)return;
    const cost=100+t.level*85;if(state.money<cost)return;
    state.money-=cost;t.level++;t.damage=Math.round(t.damage*1.34);t.range+=12;t.rate=Math.max(.35,t.rate*.92);
    t.xp=0;spawnParticles(t.x,t.y,"#ffd477",22);showAlert(HEROES[t.type].name.toUpperCase()+" EVOLUIU!");
    updateUI();
  }
  function sellTower(){
    const t=state.selectedTower;if(!t)return;
    const pad=state.pads[t.pad];if(pad)pad.tower=null;
    state.money+=Math.round(HEROES[t.type].cost*.65+(t.level-1)*45);
    state.towers=state.towers.filter(x=>x!==t);state.selectedTower=null;
    updateUI();setMessage("Herói devolvido. Parte do investimento foi recuperada.");
  }
  function startWave(){
    if(state.running||state.gameOver)return;
    state.wave++;state.running=true;state.paused=false;
    state.spawning=7+state.wave*2+(state.wave%5===0?1:0);state.spawnTimer=.1;
    showAlert(state.wave%5===0?"ONDA "+state.wave+" · CHEFE DETECTADO":"ONDA "+state.wave);
    setMessage(state.wave%5===0?"Um chefe dimensional está chegando!":"Inimigos detectados. Defenda o núcleo!");
    updateUI();
  }
  function spawnEnemy(){
    const boss=state.wave%5===0&&state.spawning===1;
    const hp=(24+state.wave*11)*(boss?7:1);
    state.enemies.push({x:PATH[0][0],y:PATH[0][1],distance:0,hp,maxHp:hp,speed:(boss?32:48+Math.min(28,state.wave*2)),boss,dead:false,slow:0,hit:0});
    state.spawning--;
  }
  function damageEnemy(enemy,amount,tower){
    if(enemy.dead)return;
    enemy.hp-=amount;enemy.hit=.13;
    if(enemy.hp<=0){
      enemy.dead=true;state.kills++;
      state.money+=enemy.boss?160:25+Math.floor(state.wave*1.5);
      state.gems+=enemy.boss?3:0;
      if(tower){tower.xp+=enemy.boss?75:25;if(tower.xp>=tower.level*100&&tower.level<5){tower.xp-=tower.level*100;tower.level++;tower.damage=Math.round(tower.damage*1.16);tower.range+=4;}}
      spawnParticles(enemy.x,enemy.y,enemy.boss?"#ffbd63":"#d45a73",enemy.boss?30:12);
      updateUI();
    }
  }
  function spawnParticles(x,y,color,count){
    for(let i=0;i<count;i++){const a=Math.random()*Math.PI*2,s=35+Math.random()*150;state.particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.35+Math.random()*.55,max:.9,color,size:2+Math.random()*4});}
  }
  function fire(t,e){
    const h=HEROES[t.type];
    state.projectiles.push({x:t.x,y:t.y-17,tx:e.x,ty:e.y,enemy:e,damage:t.damage,life:.22,color:h.color,type:t.type,tower:t});
    t.cooldown=t.rate;
    t.specialTimer-=t.rate;
    if(t.specialTimer<=0){
      t.specialTimer=7.5;
      for(const target of state.enemies){if(!target.dead&&Math.hypot(target.x-t.x,target.y-t.y)<t.range*.82){damageEnemy(target,t.damage*1.6,t);if(h.type==="slow")target.slow=1.6;}}
      spawnParticles(t.x,t.y,h.color,16);
    }
  }
  function update(dt){
    if(state.paused||state.gameOver)return;
    state.elapsed+=dt;
    if(state.running){
      state.spawnTimer-=dt;
      if(state.spawning>0&&state.spawnTimer<=0){spawnEnemy();state.spawnTimer=Math.max(.45,.95-state.wave*.025);}
      for(const e of state.enemies){
        if(e.dead)continue;
        e.slow=Math.max(0,e.slow-dt);e.hit=Math.max(0,e.hit-dt);
        e.distance+=(e.speed*(e.slow>0?.48:1))*dt;
        const p=pointOnPath(e.distance);e.x=p.x;e.y=p.y;
        if(e.distance>=pathLength){
          e.dead=true;state.lives-=e.boss?5:1;spawnParticles(e.x,e.y,"#ed5866",17);
          if(state.lives<=0){state.lives=0;endGame(false);}
          updateUI();
        }
      }
      for(const t of state.towers){
        t.cooldown-=dt;
        if(t.cooldown<=0){
          const target=state.enemies.filter(e=>!e.dead&&Math.hypot(e.x-t.x,e.y-t.y)<t.range).sort((a,b)=>b.distance-a.distance)[0];
          if(target)fire(t,target);
        }
      }
      state.projectiles.forEach(p=>{
        p.life-=dt;
        if(!p.enemy.dead){p.tx=p.enemy.x;p.ty=p.enemy.y;}else p.life=0;
        if(p.life<=0&&!p.enemy.dead)damageEnemy(p.enemy,p.damage,p.tower);
      });
      state.projectiles=state.projectiles.filter(p=>p.life>0);
      if(state.spawning===0&&!state.enemies.some(e=>!e.dead)){
        state.running=false;
        if(state.mode==="story"&&state.wave>=10){endGame(true);}
        else{const reward=80+state.wave*15;state.money+=reward;state.gems+=state.wave%5===0?2:0;showAlert("ONDA CONCLUÍDA!");setMessage("Área protegida. Bônus de ¥ "+reward+" recebido.");updateUI();}
      }
    }
    state.enemies=state.enemies.filter(e=>!e.dead);
    state.particles.forEach(p=>{p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=.96;p.vy*=.96;});
    state.particles=state.particles.filter(p=>p.life>0);
  }
  function endGame(win){
    state.gameOver=true;state.running=false;
    $("game-overlay").classList.remove("hidden");
    $("overlay-eyebrow").textContent=win?"MISSÃO CONCLUÍDA":"NÚCLEO DESTRUÍDO";
    $("overlay-title").textContent=win?"VITÓRIA!":"FIM DE JOGO";
    $("overlay-message").textContent=win?"Você sobreviveu às 10 ondas da primeira missão. O multiverso agradece!":"Os inimigos alcançaram o núcleo dimensional. Reúna sua equipe e tente novamente.";
    updateUI();
  }
  function restart(){
    state.money=500;state.gems=0;state.lives=20;state.wave=0;state.kills=0;state.towers=[];state.enemies=[];state.projectiles=[];state.particles=[];state.spawning=0;state.running=false;state.paused=false;state.gameOver=false;state.selectedTower=null;state.selectedType="naruto";state.pads.forEach(p=>p.tower=null);
    $("game-overlay").classList.add("hidden");$("canvas-hint").classList.remove("hidden");updateUI();setMessage("Posicione seus heróis antes de iniciar a missão.");
  }
  function roundedRect(x,y,w,h,r,fill,stroke){
    ctx.beginPath();ctx.roundRect(x,y,w,h,r);if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}
  }
  function drawBackground(){
    ctx.fillStyle="#111a25";ctx.fillRect(0,0,W,H);
    for(let x=0;x<W;x+=32)for(let y=0;y<H;y+=32){ctx.fillStyle=((x+y)/32)%2?"#172331":"#15212d";ctx.fillRect(x,y,30,30);}
    ctx.strokeStyle="#ffffff08";ctx.lineWidth=1;for(let x=0;x<W;x+=32){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();}for(let y=0;y<H;y+=32){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
    // Ruínas e marcas de cenário
    ctx.fillStyle="#273443";for(const [x,y,w,h] of [[35,32,58,27],[215,185,34,48],[440,34,76,24],[830,220,54,42],[54,450,76,26],[852,45,61,32]]){ctx.fillRect(x,y,w,h);ctx.fillStyle="#364454";ctx.fillRect(x+5,y+5,w-12,4);ctx.fillStyle="#273443";}
    // Rota de inimigos
    ctx.lineCap="round";ctx.lineJoin="round";ctx.beginPath();ctx.moveTo(...PATH[0]);for(let i=1;i<PATH.length;i++)ctx.lineTo(...PATH[i]);ctx.strokeStyle="#09111a";ctx.lineWidth=52;ctx.stroke();ctx.strokeStyle="#7e796b";ctx.lineWidth=43;ctx.stroke();ctx.strokeStyle="#a79b83";ctx.lineWidth=37;ctx.stroke();
    ctx.setLineDash([13,15]);ctx.strokeStyle="#ddd1b0";ctx.globalAlpha=.22;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(...PATH[0]);for(let i=1;i<PATH.length;i++)ctx.lineTo(...PATH[i]);ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1;
    // Portão e núcleo
    ctx.save();ctx.translate(25,128);ctx.fillStyle="#412f3d";ctx.fillRect(-3,-31,35,62);ctx.strokeStyle="#e17b6a";ctx.lineWidth=3;ctx.strokeRect(-3,-31,35,62);ctx.fillStyle="#f17c6c";ctx.beginPath();ctx.arc(14,0,8,0,Math.PI*2);ctx.fill();ctx.restore();
    ctx.save();ctx.translate(918,400);ctx.shadowBlur=20;ctx.shadowColor="#66d9e8";ctx.fillStyle="#4ab6c7";ctx.beginPath();ctx.arc(0,0,22,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.strokeStyle="#c1f8ff";ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,30,0,Math.PI*2);ctx.stroke();ctx.fillStyle="#e0ffff";ctx.beginPath();ctx.arc(0,0,7,0,Math.PI*2);ctx.fill();ctx.restore();
    ctx.fillStyle="#d6a1a1";ctx.font="700 11px Rajdhani";ctx.fillText("PORTAL",8,83);ctx.fillStyle="#a9eaf0";ctx.fillText("NÚCLEO",890,355);
  }
  function drawPads(){
    state.pads.forEach(p=>{
      const occupied=!!p.tower,selected=occupied&&state.selectedTower===p.tower;
      ctx.save();ctx.translate(p.x,p.y);
      ctx.fillStyle="#071018";ctx.beginPath();ctx.ellipse(0,9,31,14,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=occupied?"#2c3a4d":"#1c3140";ctx.strokeStyle=selected?"#7de9f2":occupied?"#7a9db1":"#5bb9c766";ctx.lineWidth=selected?3:2;
      ctx.beginPath();ctx.arc(0,0,25,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.strokeStyle="#ffffff22";ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,0,19,0,Math.PI*2);ctx.stroke();
      if(!occupied){ctx.strokeStyle="#8deaf0";ctx.globalAlpha=.7;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-6,0);ctx.lineTo(6,0);ctx.moveTo(0,-6);ctx.lineTo(0,6);ctx.stroke();}
      if(selected){ctx.strokeStyle="#8eeaf4";ctx.globalAlpha=.55;ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,31,0,Math.PI*2);ctx.stroke();}
      ctx.restore();
    });
  }
  function drawHero(x,y,type,scale=1,level=1){
    const h=HEROES[type];ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
    ctx.fillStyle="#050b12a8";ctx.beginPath();ctx.ellipse(0,17,20,7,0,0,Math.PI*2);ctx.fill();
    // capa / uniforme
    ctx.fillStyle=h.color;ctx.beginPath();ctx.moveTo(-15,-4);ctx.lineTo(-19,14);ctx.lineTo(18,14);ctx.lineTo(14,-4);ctx.quadraticCurveTo(0,-13,-15,-4);ctx.fill();
    ctx.fillStyle="#f4d8c0";ctx.fillRect(-4,-10,8,8);
    // braços
    ctx.strokeStyle="#efbd99";ctx.lineWidth=6;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(-12,-5);ctx.lineTo(-19,5);ctx.moveTo(12,-5);ctx.lineTo(18,4);ctx.stroke();
    // rosto
    ctx.fillStyle="#f0c19e";ctx.beginPath();ctx.ellipse(0,-17,12,14,0,0,Math.PI*2);ctx.fill();
    // cabelo estilizado
    ctx.fillStyle=h.hair;ctx.beginPath();
    if(type==="gojo"){ctx.moveTo(-13,-20);ctx.lineTo(-15,-35);ctx.lineTo(-7,-29);ctx.lineTo(-3,-39);ctx.lineTo(3,-29);ctx.lineTo(11,-36);ctx.lineTo(14,-18);ctx.closePath();}
    else if(type==="luffy"){ctx.arc(0,-24,14,Math.PI,Math.PI*2);ctx.lineTo(12,-19);ctx.lineTo(-12,-19);ctx.closePath();}
    else if(type==="goku"||type==="ichigo"){ctx.moveTo(-13,-19);ctx.lineTo(-17,-35);ctx.lineTo(-9,-30);ctx.lineTo(-7,-44);ctx.lineTo(0,-32);ctx.lineTo(7,-43);ctx.lineTo(9,-29);ctx.lineTo(17,-35);ctx.lineTo(13,-17);ctx.closePath();}
    else{ctx.moveTo(-13,-20);ctx.lineTo(-17,-31);ctx.lineTo(-7,-28);ctx.lineTo(-3,-39);ctx.lineTo(4,-29);ctx.lineTo(12,-35);ctx.lineTo(14,-18);ctx.closePath();}
    ctx.fill();
    // bandana / chapéu / venda
    if(type==="naruto"||type==="tanjiro"){ctx.fillStyle=type==="naruto"?"#9aa4ad":"#842f35";ctx.fillRect(-12,-24,24,5);ctx.fillStyle="#c5d0d7";ctx.fillRect(-3,-23,6,3);}
    if(type==="gojo"){ctx.fillStyle="#101827";ctx.fillRect(-12,-20,24,7);}
    if(type==="luffy"){ctx.fillStyle="#d2a548";ctx.beginPath();ctx.ellipse(0,-29,21,5,0,0,Math.PI*2);ctx.fill();ctx.fillRect(-10,-38,20,10);}
    // olhos
    if(type!=="gojo"){ctx.fillStyle="#22212a";ctx.fillRect(-7,-17,3,2);ctx.fillRect(4,-17,3,2);}
    // acessório/espada
    if(type==="tanjiro"||type==="ichigo"){ctx.save();ctx.rotate(-.55);ctx.fillStyle="#d5dbe3";ctx.fillRect(17,-12,3,31);ctx.fillStyle="#795a42";ctx.fillRect(15,7,7,4);ctx.restore();}
    // gola / detalhe
    ctx.fillStyle="#f4e9dc";ctx.beginPath();ctx.moveTo(-5,-5);ctx.lineTo(0,2);ctx.lineTo(5,-5);ctx.lineTo(2,-7);ctx.lineTo(0,-3);ctx.lineTo(-2,-7);ctx.fill();
    if(level>1){ctx.strokeStyle="#f7ce72";ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(0,-2,24+(level-1)*2,0,Math.PI*2);ctx.stroke();}
    ctx.restore();
  }
  function drawEnemies(){
    for(const e of state.enemies){
      ctx.save();ctx.translate(e.x,e.y);
      const r=e.boss?19:11;
      ctx.fillStyle="#080b13";ctx.beginPath();ctx.ellipse(0,7,r+3,6,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=e.boss?"#682d48":"#493244";ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#a34d67";ctx.beginPath();ctx.moveTo(-r*.6,-r*.6);ctx.lineTo(-r*.8,-r*1.5);ctx.lineTo(-r*.1,-r*.8);ctx.moveTo(r*.6,-r*.6);ctx.lineTo(r*.8,-r*1.5);ctx.lineTo(r*.1,-r*.8);ctx.fill();
      ctx.fillStyle="#ff6573";ctx.fillRect(-r*.58,-2,4,3);ctx.fillRect(r*.25,-2,4,3);
      if(e.boss){ctx.strokeStyle="#ffc36d";ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,r+5,0,Math.PI*2);ctx.stroke();}
      // barra de vida
      ctx.fillStyle="#10151d";ctx.fillRect(-r-4,-r-12,(r+4)*2,4);
      ctx.fillStyle=e.boss?"#f5aa58":"#ef6274";ctx.fillRect(-r-4,-r-12,(r+4)*2*Math.max(0,e.hp/e.maxHp),4);
      ctx.restore();
    }
  }
  function drawEffects(){
    for(const p of state.projectiles){
      const progress=1-p.life/.22,x=p.x+(p.tx-p.x)*progress,y=p.y+(p.ty-p.y)*progress;
      ctx.save();ctx.shadowBlur=14;ctx.shadowColor=p.color;ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(x,y,p.type==="beam"?5:4,0,Math.PI*2);ctx.fill();ctx.restore();
      if(p.type==="slash"){ctx.strokeStyle="#c3fff2";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x-7,y+5);ctx.lineTo(x+8,y-6);ctx.stroke();}
    }
    for(const p of state.particles){ctx.globalAlpha=Math.max(0,p.life/p.max);ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,p.size,p.size);ctx.globalAlpha=1;}
  }
  function render(){
    drawBackground();
    if(state.selectedTower){ctx.save();ctx.globalAlpha=.12;ctx.fillStyle="#70dce9";ctx.beginPath();ctx.arc(state.selectedTower.x,state.selectedTower.y,state.selectedTower.range,0,Math.PI*2);ctx.fill();ctx.globalAlpha=.6;ctx.strokeStyle="#70dce9";ctx.setLineDash([7,7]);ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(state.selectedTower.x,state.selectedTower.y,state.selectedTower.range,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);ctx.restore();}
    drawPads();
    state.towers.forEach(t=>{drawHero(t.x,t.y,t.type,.88,t.level);if(t===state.selectedTower){ctx.fillStyle="#fff";ctx.font="700 10px Rajdhani";ctx.textAlign="center";ctx.fillText("NÍV. "+t.level,t.x,t.y+34);}});
    drawEnemies();drawEffects();
    if(!state.running&&!state.gameOver){ctx.fillStyle="#d7e0eb";ctx.font="700 11px Rajdhani";ctx.textAlign="center";ctx.fillText("AGUARDANDO A PRÓXIMA ONDA",480,492);}
  }
  function frame(now){
    const dt=Math.min(.04,(now-state.lastTime)/1000||0);state.lastTime=now;
    update(dt);render();requestAnimationFrame(frame);
  }
  function canvasPoint(event){
    const rect=canvas.getBoundingClientRect();
    return {x:(event.clientX-rect.left)*W/rect.width,y:(event.clientY-rect.top)*H/rect.height};
  }
  canvas.addEventListener("click",event=>{
    if(state.gameOver)return;
    const p=canvasPoint(event);
    const tower=state.towers.find(t=>Math.hypot(t.x-p.x,t.y-p.y)<27);
    if(tower){selectTower(tower);return;}
    const pad=state.pads.find(pad=>Math.hypot(pad.x-p.x,pad.y-p.y)<29);
    if(pad){
      if(pad.tower){selectTower(pad.tower);return;}
      if(state.towers.length>=6){setMessage("Limite de 6 heróis atingido.");return;}
      addTower(state.selectedType,pad);return;
    }
    state.selectedTower=null;updateUI();
  });
  document.querySelectorAll(".hero-card").forEach(card=>{
    card.addEventListener("click",()=>{
      const type=card.dataset.unit;if(state.money<HEROES[type].cost){setMessage("Ienes insuficientes para recrutar "+HEROES[type].name+".");return;}
      if(state.towers.length>=6){setMessage("Sua equipe já está completa. Limite de 6 heróis.");return;}
      state.selectedType=type;state.selectedTower=null;updateUI();
      $("canvas-hint").classList.remove("hidden");
      setMessage(HEROES[type].name+" escolhido. Agora clique em uma plataforma vazia.");
    });
  });
  $("start-wave").addEventListener("click",startWave);
  $("pause-button").addEventListener("click",()=>{if(!state.running)return;state.paused=!state.paused;$("pause-button").textContent=state.paused?"▶ CONTINUAR":"Ⅱ PAUSAR";setMessage(state.paused?"Batalha pausada.":"Batalha retomada.");});
  $("upgrade-button").addEventListener("click",upgradeTower);
  $("sell-button").addEventListener("click",sellTower);
  $("restart-button").addEventListener("click",restart);
  updateUI();requestAnimationFrame(frame);
})();