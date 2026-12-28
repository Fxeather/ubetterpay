const fontReady=Promise.all([400,500].map(async weight=>{
 const face=new FontFace('InvoiceBDO','url(data:font/ttf;base64,'+invoiceFonts[weight]+')',{weight:String(weight)});
 document.fonts.add(face);await face.load()
}));
  let current, ready=false; let items = [{desc:"",qty:1,rate:""}];
  const $ = id => document.getElementById(id);
  /* currency: code -> [label, locale for number formatting] */
  const CURRENCIES = [
    ["USD","USD $","en-US"],
    ["EUR","EUR €","de-DE"],
    ["GBP","GBP £","en-GB"],
    ["CAD","CAD $","en-CA"],
    ["AUD","AUD $","en-AU"],
    ["SGD","SGD $","en-SG"],
    ["IDR","IDR Rp","id-ID"],
    ["PHP","PHP ₱","en-PH"],
    ["THB","THB ฿","th-TH"],
    ["MYR","MYR RM","ms-MY"],
    ["VND","VND ₫","vi-VN"],
    ["JPY","JPY ¥","ja-JP"],
    ["KRW","KRW ₩","ko-KR"],
    ["CNY","CNY ¥","zh-CN"],
    ["HKD","HKD $","zh-HK"],
    ["INR","INR ₹","en-IN"],
    ["AED","AED د.إ","en-AE"],
    ["BRL","BRL R$","pt-BR"],
    ["MXN","MXN $","es-MX"]
  ];

  /* region -> currency, for first-visit auto-detect */
  const REGION_CCY = {
    US:"USD",SG:"SGD",ID:"IDR",PH:"PHP",TH:"THB",MY:"MYR",VN:"VND",JP:"JPY",
    KR:"KRW",CN:"CNY",HK:"HKD",TW:"USD",IN:"INR",AE:"AED",QA:"AED",SA:"AED",
    BR:"BRL",MX:"MXN",GB:"GBP",CA:"CAD",AU:"AUD",NZ:"AUD",
    DE:"EUR",FR:"EUR",NL:"EUR",ES:"EUR",IT:"EUR",BE:"EUR",PT:"EUR",IE:"EUR",
    AT:"EUR",FI:"EUR",GR:"EUR",HR:"EUR",SK:"EUR",SI:"EUR",LT:"EUR",LV:"EUR",
    EE:"EUR",LU:"EUR",CY:"EUR",MT:"EUR"
  };
  function detectCurrency(){
    try{
      const loc = (navigator.language||"en-US");
      const region = (loc.split("-")[1]||"").toUpperCase();
      if(region && REGION_CCY[region]) return REGION_CCY[region];
    }catch(e){}
    return "USD";
  }
  let ccy = "USD";
  let fmt = new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"});
  function setCurrency(code){
    const row = CURRENCIES.find(c=>c[0]===code) || CURRENCIES[0];
    ccy = row[0];
    /* locale carries the right separators, symbol position, and decimal count */
    /* the PDF fonts have no ₱ ฿ د.إ, so these print their code: PHP 895.00 */
    fmt = new Intl.NumberFormat(row[2],{style:"currency",currency:row[0],
      currencyDisplay:["PHP","THB","AED"].includes(row[0])?"code":"symbol"});
    try{
      const sym = fmt.formatToParts(0).find(p=>p.type==="currency");
      const d = document.getElementById("discount");
      if(d && sym) d.placeholder = "Discount " + sym.value;
    }catch(e){}
  }
  const esc = s => String(s).replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;");

  /* ---------- expand / collapse ---------- */
  function syncSections(){
    for(const g of document.querySelectorAll('.group')){
      const open=g.classList.contains('open'),ed=g.querySelector('.ed'),button=g.querySelector('.rowhead');
      ed.inert=!open;ed.id=g.id+'-fields';
      button.setAttribute('aria-expanded',String(open));
      button.setAttribute('aria-controls',ed.id)
    }
  }
  function toggle(id){
    const g = $(id);
    const wasOpen = g.classList.contains("open");
    document.querySelectorAll(".group.open").forEach(x=>x.classList.remove("open"));
    if(!wasOpen) g.classList.add("open");syncSections();
    markRow(true);
  }

  /* ---------- line items ---------- */
let active=-1;
const quantity=v=>Math.max(1,Number(v)||1);
function normalizeNumbers(){
 for(const it of items)it.qty=quantity(it.qty);
 for(const id of ['taxPct','discount']){
  const field=$(id);
  if(document.activeElement!==field&&Number(field.value)<0)field.value='0'
 }
}
function pagePosition(mount){
 return mount.offsetTop-(document.querySelector('.stage').clientHeight-mount.offsetHeight)/2
}
let glide=0,glideGoal=null;
function stopGlide(){cancelAnimationFrame(glide);glideGoal=null}
function glideTo(y){
 const stage=document.querySelector('.stage'),goal=Math.max(0,Math.min(y,stage.scrollHeight-stage.clientHeight));
 if(goal===glideGoal)return;
 stopGlide();
 const from=stage.scrollTop;
 if(reduceMotion()||Math.abs(goal-from)<2){stage.scrollTop=goal;return}
 glideGoal=goal;let start;
 glide=requestAnimationFrame(function step(now){
  start??=now;const t=Math.min(1,(now-start)/350);
  stage.scrollTop=from+(goal-from)*(1-(1-t)**3);
  if(t<1)glide=requestAnimationFrame(step);else glideGoal=null
 })
}
for(const type of ['wheel','pointerdown','touchstart'])document.querySelector('.stage').addEventListener(type,stopGlide,{passive:true});
function markRow(jump=false){
 const frame=$('frame');
 frame.querySelectorAll('.editing').forEach(r=>r.classList.remove('editing'));
 if(isMobile())return;
 const id=document.activeElement?.id?.replace(/Pick$/,'');
 if(id)frame.querySelectorAll('.sheet [data-edit~="'+id+'"]').forEach(r=>r.classList.add('editing'));
 if(active<0||!$('g-items').classList.contains('open'))return;
 const rows=frame.querySelectorAll('.sheet [data-item="'+active+'"]');
 rows.forEach(r=>r.classList.add('editing'));
 if(jump&&rows.length&&!isMobile())glideTo(pagePosition(rows[0].closest('.mount')))
}

function hasItem(it){return !!it.desc.trim()||it.rate!==''}
function summarize(row,it,i){
 const rate=it.rate===''?'':fmt.format(Number(it.rate));
 const amount=rate?fmt.format(Number(it.qty)*Number(it.rate)):'';
 row.querySelector('.summary').innerHTML=`<i>${String(i+1).padStart(2,'0')}</i><span>${esc(it.desc)}<small>${rate?esc(it.qty+' × '+rate):''}</small></span><b>${esc(amount)}</b>`
}
function renderItemRows(){
 const wrap=$('itemRows'),scroller=document.querySelector('.panel-scroll'),top=scroller.scrollTop;
 wrap.replaceChildren();wrap.classList.toggle('solo',items.length===1);
 items.forEach((it,i)=>{
  const row=document.createElement('div');row.className='itemSlot';
  row.innerHTML=`<button class="summary"></button><div class="lineEdit" data-no="${String(i+1).padStart(2,'0')}">
    <input class="desc" aria-label="Description" placeholder="Description">
    <label class="tag"><span>Rate</span><input class="rate" aria-label="Rate" placeholder="${ccy}" type="number" min="0" step="any" inputmode="decimal"></label>
    <label class="tag"><span>Qty</span><input class="qty" aria-label="Quantity" placeholder="1" type="number" min="1" step="any" inputmode="decimal"></label>
    <button aria-label="Duplicate item" title="Duplicate"><svg viewBox="0 0 20 20"><rect x="7" y="7" width="10" height="10" rx="2"/><path d="M4 13H3a1 1 0 0 1-1-1V4a2 2 0 0 1 2-2h8a1 1 0 0 1 1 1v1"/></svg></button>
    <button aria-label="Delete item" title="Delete"><svg viewBox="0 0 20 20"><path d="M3 5h14M8 5V3h4v2M5 5l1 12h8l1-12M8.5 8v6m3-6v6"/></svg></button></div>`;
  wrap.append(row);summarize(row,it,i);
  row.classList.toggle('editingItem',active===i);
  row.firstChild.onclick=()=>editItem(i);
  for(const input of row.querySelectorAll('input')){
    const key=input.className;input.value=it[key];
    input.oninput=()=>{
      if(key==='qty'){
        it.qty=quantity(input.value);
        if(input.value!==''&&Number(input.value)<1)input.value='1'
      }else it[key]=input.value;
      render()
    };
    if(key==='qty')input.onblur=()=>{input.value=it.qty};
    if(key==='qty')input.onfocus=()=>input.select()
  }
  const [dup,del]=row.querySelectorAll('.lineEdit button');
  dup.onclick=()=>{if(!hasItem(it))return;items.splice(i+1,0,{...it});active=-1;renderItemRows();render();editItem(i+1)};
  del.onclick=()=>deleteItem(i)
 });
 scroller.scrollTop=top;markRow()
}
function deleteItem(i){
 const it=items[i],wrap=$('itemRows'),old=wrap.children[i],height=old.offsetHeight,top=old.offsetTop,ghost=old.cloneNode(true);
 items.splice(i,1);active=-1;
 if(!items.length){items.push({desc:'',qty:1,rate:''});active=0}
 renderItemRows();render();
 if(active===0){if(!isMobile())wrap.querySelector('.desc').focus({preventScroll:true})}
 else if(!reduceMotion()){
  const next=wrap.children[i],time={duration:280,easing:'cubic-bezier(.32,.72,.24,1)'};
  ghost.classList.add('leaving');ghost.inert=true;ghost.setAttribute('aria-hidden','true');ghost.style.top=top+'px';
  wrap.append(ghost);
  ghost.animate([{opacity:1},{opacity:0}],{duration:150,fill:'forwards'}).finished.then(()=>ghost.remove(),()=>ghost.remove());
  if(next)next.animate([{marginTop:height+'px'},{marginTop:0}],time);
  else wrap.animate([{paddingBottom:height+'px'},{paddingBottom:0}],time)
 }
 if(!hasItem(it))return;
 enqueueUndo({id:current,it,i,until:Date.now()+6000})
}
const removals=[];
let expiry;
function enqueueUndo(entry){removals.push(entry);displayUndo()}
function displayUndo(){
 clearTimeout(expiry);
 const now=Date.now();
 for(let i=removals.length-1;i>=0;i--)if(removals[i].until<=now||!docs[removals[i].id])removals.splice(i,1);
 const bar=$('undoBar'),last=removals.at(-1);
 bar.hidden=!last;if(!last)return;
 const {it,id}=last;
 const label=it.desc.trim();
 const prefix=id===current?'':'#'+docs[id].values.invNo+' · ';
 bar.querySelector('span').textContent=prefix+(label?'“'+(label.length>28?label.slice(0,27)+'…':label)+'”':'Item')+' removed.';
 expiry=setTimeout(displayUndo,Math.max(1,last.until-now))
}
$('undoBar').querySelector('button').onclick=()=>{
 const last=removals.pop();
 if(!last||last.until<=Date.now()||!docs[last.id])return displayUndo();
 const {it,id,i}=last;
 if(id!==current)show(docs[id],id);
 finishItem();
 if(items.length===1&&!hasItem(items[0]))items=[];
 const at=Math.min(i,items.length);items.splice(at,0,it);active=-1;
 renderItemRows();render();displayUndo();
 if(!$('g-items').classList.contains('open'))toggle('g-items');
 const row=$('itemRows').children[at];
 if(!reduceMotion())row.animate([{opacity:0},{opacity:1}],{duration:280});
 row.querySelector('.summary').focus({preventScroll:true});row.scrollIntoView({block:'nearest'})
};
function finishItem(){
 if(active<0)return;
 if(items.length===1&&!hasItem(items[0]))return; // the only row stays open, ready to fill
 const i=active,row=$('itemRows').children[i];active=-1;
 if(!hasItem(items[i])){items.splice(i,1);renderItemRows();render()}
 else{summarize(row,items[i],i);row.classList.remove('editingItem');markRow()}
}
function editItem(i){
 const it=items[i];finishItem();active=items.indexOf(it);
 const row=$('itemRows').children[active];
 row.offsetHeight; // start the height transition from the collapsed row
 row.classList.add('editingItem');row.scrollIntoView({block:'nearest'});
 row.ontransitionend=e=>{if(e.target===row&&row.matches('.editingItem'))row.scrollIntoView({block:'nearest'})};row.querySelector('.desc').focus({preventScroll:true});markRow(true)
}
function addItem(){
 if(active>=0&&!hasItem(items[active])){$('itemRows').querySelector('.editingItem .desc').focus();return}
 finishItem();items.push({desc:'',qty:1,rate:''});renderItemRows();render();editItem(items.length-1)
}
document.addEventListener('click',e=>{
 if(active>=0&&!e.target.closest('.itemSlot,.add-item,#library,#frame [data-item],#mToggle,#mClose,#mPreview,#undoBar'))finishItem()
},true);
/* click the paper to jump to the field behind it (on phones a tap still zooms) */
function openField(id){
 const el=$(id),g=el.closest('.group'),target=picks.get(el)||el;
 if(!g.classList.contains('open'))toggle(g.id);
 target.focus({preventScroll:true});
 setTimeout(()=>target.scrollIntoView({block:'nearest',behavior:reduceMotion()?'auto':'smooth'}),reduceMotion()?0:300)
}
$('frame').addEventListener('click',e=>{
 if(isMobile()||String(getSelection()))return;
 const row=e.target.closest('[data-item]'),block=e.target.closest('[data-edit]');
 if(row){if(!$('g-items').classList.contains('open'))toggle('g-items');editItem(Number(row.dataset.item))}
 else if(block)openField(block.dataset.edit.split(' ')[0])
});
for(const type of ['focusin','focusout'])document.querySelector('.panel').addEventListener(type,()=>setTimeout(markRow,0));
$('itemRows').addEventListener('keydown',e=>{
 if(e.key==='Escape'){const row=e.target.closest('.itemSlot');finishItem();if(active<0)(row?.isConnected?row.querySelector('.summary'):document.querySelector('.add-item')).focus()}
 if(e.key==='Tab'&&e.target.matches('.editingItem button:last-child')&&!e.shiftKey)setTimeout(finishItem,0)
});
  /* ---------- smart paste ---------- */
  function smartParse(text){
    let email="", phone="", name="", contact="";
    const addr=[], leftovers=[];
    const rawLines = text.split(/\n+/).map(x=>x.trim()).filter(Boolean);
    const labelRe = /^(billed to|bill to|invoice to|attn|attention|c\/o|contact|address|addr|company|studio|name|email|e-mail|phone|tel|telephone|mobile)\s*[:：]\s*/i;
    let hadLabels=false;
    for(const l of rawLines){
      const m = l.match(labelRe);
      if(m){
        hadLabels=true;
        const label=m[1].toLowerCase(), val=l.slice(m[0].length).trim();
        if(!val) continue;
        if(/attn|attention|c\/o|contact/.test(label)) contact=contact||val;
        else if(/address|addr/.test(label)) addr.push(val);
        else if(/e-?mail/.test(label)) email=email||val;
        else if(/phone|tel|mobile/.test(label)) phone=phone||val;
        else name=name||val;
      } else leftovers.push(l);
    }
    let rest = leftovers.join("\n");
    if(!email) email=(rest.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)||[""])[0];
    if(!phone) phone=(rest.match(/(\+?\d{1,2}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/)||[""])[0];
    if(email) rest=rest.replace(email," ");
    if(phone) rest=rest.replace(phone," ");
    let lines = rest.split(/\n+/).map(x=>x.replace(/^[,;·|\s]+|[,;·|\s]+$/g,"")).filter(Boolean);
    let fromCommas=false;
    if(lines.length===1 && !hadLabels){
      lines = lines[0].split(/[,;]+/).map(x=>x.trim()).filter(Boolean);
      fromCommas=true;
    }
    const street=/^(?:\d+[a-z]?\s+|(?:apt|unit|suite|po box)\b)|\b(?:street|st|road|rd|avenue|ave|lane|blvd|boulevard|drive|way|place)\.?$|[省市区县路街巷号弄]|\b\d{5}(?:-\d{4})?$/i;
    if(!name && !addr.length && lines.length && (!street.test(lines[0]) || /(?:\b(?:studio|productions|inc|llc)\b|公司|工作室)/i.test(lines[0])) && !lines[0].includes('@'))name=lines.shift();
    addr.push(...lines);
    const address = (fromCommas && addr.length>2)
      ? addr.slice(0,-2).join(" ")+"\n"+addr.slice(-2).join(", ")
      : addr.join("\n");
    return {name, contact, email, phone, address};
  }  function flash(el){ el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); }
  function applyPaste(target,text){
    const parsed=smartParse(text);
    const fields=target==='from'
      ? {name:'fromName',address:'fromAddr',email:'fromEmail',phone:'fromPhone'}
      : {name:'toName',contact:'toContact',address:'toAddr',email:'toEmail'};
    const before=Object.fromEntries(Object.values(fields).map(id=>[id,$(id).value]));
    const names=s=>s.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
    const replacing=parsed.name && Object.values(before).some(Boolean) &&
      names(parsed.name)!==names(before[fields.name]);
    for(const [part,id] of Object.entries(fields)){
      if(!parsed[part]&&!replacing)continue;
      $(id).value=parsed[part]||'';
      if($(id).value!==before[id])flash($(id))
    }
    if(target==='from')saveMe();
    render();
    if(replacing){
      const owner=current;
      setNote(target==='from'?'Your details were replaced.':'Client details replaced.','Undo',()=>{
        if(current!==owner)return;
        for(const [id,value] of Object.entries(before))$(id).value=value;
        if(target==='from')saveMe();
        render()
      })
    }
  }
  document.querySelectorAll(".paste textarea").forEach(t=>{
    t.addEventListener("paste", e=>{
      const text = (e.clipboardData||window.clipboardData).getData("text");
      if(text && text.trim()){
        e.preventDefault();
        applyPaste(t.dataset.target, text);
        t.value=""; t.blur();
      }
    });
    const typed=()=>{if(t.value.trim()){const text=t.value;t.value="";applyPaste(t.dataset.target,text)}};
    t.addEventListener("change",typed);
    t.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();typed()}});
  });

  /* ---------- helpers ---------- */
  function dateFmt(d){
    if(!d) return "—";
    return new Date(d+"T00:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"});
  }
  function setText(id,val,phText){
    const el = $(id);
    if(val && val.trim()!==""){ el.textContent = val; el.classList.remove("empty"); }
    else if(phText!==undefined){ el.innerHTML = `<span class="ph">${phText}</span>`; el.classList.add("empty"); }
    else { el.textContent = ""; }
  }
  function setRV(id, text){
    const el = $(id);
    if(text){ el.textContent = text; el.classList.add("filled"); }
    else { el.textContent = ""; el.classList.remove("filled"); }
  }

  /* ---------- main render ---------- */
  function render(){
    normalizeNumbers();
    syncPickers();
    checkNumber();
    const no = $("invNo").value.trim() || lastNumber || "001";
    $("pvNo").textContent = no;
    if(items.some(hasItem)||$('toName').value.trim()||$('project').value.trim())numbered=true;
    const heading=numbered&&$('invNo').value.trim()||'New Invoice';
    $('editorTitle').textContent=heading;
    $('editorTitle').title=heading;

    const issue = $("issueDate").value;
    $("pvIssue").textContent = dateFmt(issue);
    const net = parseInt($("terms").value,10);
    let dueTxt;
    if(issue){
      const d = new Date(issue+"T00:00:00"); d.setDate(d.getDate()+net);
      dueTxt = net===0 ? "On receipt" : dateFmt(new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10));
    } else dueTxt = net===0 ? "On receipt" : "Net "+net;
    $("pvDue").textContent = dueTxt;

    const po = $("poNo").value.trim();
    $("pvPoWrap").style.display = po ? "" : "none";
    $("pvPo").textContent = po;

    setText("pvFromName", $("fromName").value, "Your name");
    $("pvFromAddr").textContent = $("fromAddr").value;
    $("pvFromContact").textContent = [$("fromEmail").value.trim(),$("fromPhone").value.trim()].filter(Boolean).join("\n");

    setText("pvToName", $("toName").value, "Client");
    $("pvToContactLine").textContent = $("toContact").value;
    $("pvToAddr").textContent = $("toAddr").value;
    $("pvToEmail").textContent = $("toEmail").value;

    const proj = $("project").value.trim();
    $("pvProjWrap").style.display = proj ? "" : "none";
    $("pvProj").textContent = proj;

    /* rows drop the ISO code (the total carries it) so the columns stay on one line */
    const code=fmt.resolvedOptions().currencyDisplay==="code";
    const cell=n=>code?fmt.formatToParts(n).filter(p=>p.type!=="currency"&&p.type!=="literal").map(p=>p.value).join(""):fmt.format(n);
    const tbody = $("pvItems"); tbody.innerHTML = "";
    let subtotal = 0, filled = 0;
    items.forEach((it,i)=>{
      if(!hasItem(it))return;
      const qty = parseFloat(it.qty)||0, rate = parseFloat(it.rate)||0;
      const amt = qty*rate; subtotal += amt;
      const has = (it.desc && it.desc.trim()!=="") || it.rate!=="";
      if(has) filled++;
      const tr = document.createElement("tr");tr.dataset.item=i;
      tr.innerHTML = `
        <td>${has ? (esc(it.desc)||"&nbsp;") : '<span class="ph">Description of work</span>'}</td>
        <td class="qty r">${has ? qty : ""}</td>
        <td class="rate r">${it.rate!=="" ? cell(rate) : ""}</td>
        <td class="amt r">${it.rate!=="" ? cell(amt) : ""}</td>`;
      tbody.appendChild(tr);
    });

    $("pvSub").textContent = fmt.format(subtotal);
    const disc = Math.min(Math.max(0,subtotal),Math.max(0,Number($("discount").value)||0));
    $("pvDiscRow").style.display = disc>0 ? "flex" : "none";
    if(disc>0) $("pvDisc").textContent = "−"+fmt.format(disc);
    const taxPct = Math.max(0,Number($("taxPct").value)||0);
    if(document.activeElement!==$('discount')&&Number($('discount').value)>disc)$('discount').value=disc;
    const taxable = Math.max(subtotal-disc,0);
    const tax = taxable*taxPct/100;
    $("pvTaxRow").style.display = taxPct>0 ? "flex" : "none";
    if(taxPct>0){ $("pvTaxLabel").textContent="Tax ("+taxPct+"%)"; $("pvTax").textContent=fmt.format(tax); }
    const total = taxable+tax;
    $("pvTotal").textContent = fmt.format(total);
    $("pvCcy").textContent = ccy;

    const payV = $("payment").value.trim(), noteV = $("notes").value.trim();
    $("pvFoot").style.display = (payV || noteV) ? "flex" : "none";
    $("pvPayCol").style.display = payV ? "" : "none";
    $("pvNotesCol").style.display = noteV ? "" : "none";
    $("pvPayment").textContent = payV;
    $("pvNotes").textContent = noteV;

    /* live title = PDF filename on every browser, incl. iOS which skips beforeprint */
    const tNm = $("fromName").value.trim().replace(/[^\w\u4e00-\u9fa5-]+/g,"-");
    document.title = tNm ? tNm+"_Invoice_"+no : "Invoice_"+no;

    if(ready){revision++;setNote()}

    /* row summaries */
    setRV("rv-details", no+" · "+(net===0?"On receipt":"Net "+net));
    $("rv-details").classList.add("filled");
    setRV("rv-from", $("fromName").value.trim());
    setRV("rv-to", $("toName").value.trim());
    setRV("rv-items", filled ? filled+(filled>1?" items · ":" item · ")+fmt.format(total) : "");
    setRV("rv-pay", $("payment").value.trim().split(/\r?\n/)[0]);
    setRV("rv-notes", $("notes").value.trim().split(/\r?\n/)[0]);
    const decimal=fmt.formatToParts(0).find(p=>p.type==='decimal')?.value;
    if(decimal)$('page').querySelectorAll('td.r,.t-row>span:last-child,.t-due .v').forEach(el=>{
      const value=el.textContent,i=value.lastIndexOf(decimal);
      if(i<0)return;
      const dot=document.createElement('span');dot.className='radix';dot.textContent=decimal;
      el.replaceChildren(value.slice(0,i),dot,value.slice(i+1))
    });
    updatePages(); if(ready) saveDoc();
  }

function fitFigures(src,measure){
 const page=document.createElement('div');
 page.className='page';
 const table=src.querySelector('table').cloneNode(true);
 const totals=src.querySelector('.totals').cloneNode(true);
 page.append(table,totals);measure.append(page);
 const ranges=[...table.querySelectorAll('td.r')].map(td=>{
   const r=document.createRange();r.selectNodeContents(td);return [td.classList[0],r]
 });
 const widths={qty:90,rate:90,amt:120};
 let size=13,gap=20;
 for(;;){
   page.style.setProperty('--figures',size+'px');
   for(const k of Object.keys(widths))widths[k]=k==='amt'?120:90;
   for(const [k,r] of ranges){
     const width=Math.ceil(r.getBoundingClientRect().width);
     widths[k]=Math.max(widths[k],width+(k==='amt'?gap:0)+3)
   }
   if(widths.qty+widths.rate+widths.amt+gap<=table.clientWidth-196)break;
   if(gap>10)gap=10;else if(size>9)size-=.5;else break
 }
 const style={'--figures':size+'px'};
 for(const [k,w] of Object.entries(widths))style['--'+k]=w+'px';
 const value=totals.querySelector('.v'),label=totals.querySelector('.t-due .k');
 value.style.fontSize='26px';
 let font=26;
 while(value.offsetWidth+label.offsetWidth+14>totals.clientWidth&&font>13)value.style.fontSize=(font-=.5)+'px';
 src.querySelector('.t-due .v').style.fontSize=value.style.fontSize;
 page.remove();
 return style
}
function updatePages(){
 const src=$('page'), q=s=>src.querySelector(s),label=$('pvNo').textContent;
 const m=$('measure'),frame=$('frame');
 m.replaceChildren();
 const sizes=fitFigures(src,m);
 function copy(el){const c=el.cloneNode(true);c.removeAttribute('id');c.querySelectorAll('[id]').forEach(n=>n.removeAttribute('id'));return c}
 let page,table;
 function next(){
  page=document.createElement('div');page.className='page sheet';table=null;
  for(const [key,val] of Object.entries(sizes))page.style.setProperty(key,val);
  if(m.children.length){
   const head=document.createElement('div');head.className='cont';
   head.textContent=label.toUpperCase();page.append(head)
  }
  m.append(page)
 }
 next();
 const full=()=>page.offsetHeight>1050;
 function block(node){
  page.append(node);
  if(full()){node.remove();next();page.append(node)}
 }
 for(const e of src.children){if(e.matches('table'))break;block(copy(e))}
 function startTable(){
  table=document.createElement('table');table.className='items';table.append(copy(q('thead')));table.createTBody();page.append(table)
 }
 const rows=[...$('pvItems').rows].map(copy);
 while(rows.length){
  const row=rows.shift();
  if(!table)startTable();
  table.tBodies[0].append(row);
  if(full()){
   // Split an oversized first item in place instead of leaving a header-only page.
   if(table.rows.length>2||row.offsetHeight<160){
    row.remove();if(!table.rows[1])table.remove();
    next();startTable();table.tBodies[0].append(row)
   }
   if(full()){
    const parts=Array.from(row.cells[0].textContent);
    let a=0,b=parts.length;
    while(a+1<b){let mid=(a+b)>>1;row.cells[0].textContent=parts.slice(0,mid).join('');if(full())b=mid;else a=mid}
    if(!a){
     row.cells[0].textContent=parts.join('');
     row.remove();table.remove();next();startTable();table.tBodies[0].append(row)
    }
    const space=parts.lastIndexOf(' ',a-1);
    if(space>a*.85)a=space+1;
    if(a){row.cells[0].textContent=parts.slice(0,a).join('');const more=copy(row);more.cells[0].textContent=parts.slice(a).join('');for(let j=1;j<4;j++)more.cells[j].textContent='';rows.unshift(more)}
   }
  }
 }
 const totals=copy(q('.totals'));page.append(totals);
 if(full()){
  totals.remove();const last=table?.rows.length>2?table.rows[table.rows.length-1]:null;
  next();if(last){startTable();table.tBodies[0].append(last);if(page.offsetHeight+totals.offsetHeight+20>1050){table.remove();m.children[m.children.length-2].querySelector('tbody').append(last)}}
  block(totals)
 }
 if($('pvFoot').style.display!=='none'){
  const foot=copy($('pvFoot'));
  page.append(foot);
  // Limit pasted runs of empty paragraphs only when they would force pagination.
  if(full())for(const body of foot.querySelectorAll('.body')){
   body.textContent=body.textContent.replace(/\n(?:[ \t]*\n){2,}/g,'\n\n')
  }
  // Keep the same column grid as From / Bill to, even with tighter vertical spacing.
  if(full()){
   const first=m.children.length===1;
   if(first)page.classList.add('tight');
   if(full()){
    page.classList.remove('tight');
    foot.classList.add('stacked');
    if(full()&&first)page.classList.add('tight')
   }
  }
  if(full()){
   page.classList.remove('tight');
   foot.remove();
   let group;
   for(const col of [...foot.children]){
    if(col.style.display==='none')continue;
    let rest=col.querySelector('.body').textContent;
    while(rest){
     if(!group){
      group=foot.cloneNode(false);group.classList.add('flow');page.append(group)
     }
     const part=copy(col),body=part.querySelector('.body');
     group.append(part);body.textContent=rest;
     if(!full())break;
     // Measure at real column width, preferring paragraph and word boundaries.
     const chars=Array.from(rest);
     let lo=0,hi=chars.length;
     while(hi-lo>1){
      const mid=Math.floor((hi+lo)/2);
      body.textContent=chars.slice(0,mid).join('');
      if(full())hi=mid;else lo=mid
     }
     let chunk=chars.slice(0,lo).join('');
     const para=chunk.lastIndexOf('\n');
     if(para>chunk.length*.35)chunk=chunk.slice(0,para+1);
     else if(chunk.lastIndexOf(' ')>chunk.length*.75)chunk=chunk.slice(0,chunk.lastIndexOf(' ')+1);
     body.textContent=chunk.trimEnd();
     // An isolated first line followed by many blank lines can never grow
     // to two visible lines. Always consume text on a fresh continuation.
     const fresh=page.firstElementChild?.classList.contains('cont')&&page.children.length===2&&group.children.length===1;
     if(fresh&&!chunk.trim())throw Error('Couldn’t fit this text on a page.');
     if(!fresh&&(!chunk.trim()||body.offsetHeight<28)){
      part.remove();if(!group.children.length)group.remove();
     }else rest=rest.slice(chunk.length).trimStart();
     next();group=null
    }
   }
  }
 }
 if(arrival&&!isMobile())arrival.cancel();
 const previous=frame.querySelectorAll('.mount').length;
 frame.querySelectorAll('.mount').forEach(x=>x.remove());
 const pages=[...m.children];
 pages.forEach((p,i)=>{if(pages.length>1){const f=document.createElement('div');f.className='folio';f.textContent=(i+1)+' / '+pages.length;p.append(f)}const mount=document.createElement('div'),border=document.createElement('div');
 mount.className='mount';border.className='paperFrame';
 frame.querySelectorAll(':scope>.gl,:scope>.cdot').forEach(g=>border.append(g.cloneNode(true)));
 border.append(p);mount.append(border);frame.append(mount)});
 scalePage();markRow(document.activeElement?.closest('.lineEdit'));
 if(ready&&previous&&pages.length>previous)layPaper(pages.at(-1))
}
function layPaper(sheet){
 if(sheet&&!isMobile()&&!reduceMotion())sheet.animate([{transform:'translateY(-8%)',opacity:0},{transform:'none',opacity:1}],{duration:280,easing:'ease-out'})
}
const reduceMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
let arrival;
function prepareArrival(old){
 const mobile=isMobile(),target=mobile?$('g-items'):$('frame').querySelector('.sheet');
 if(!target||reduceMotion())return;
 const ghost=mobile?null:old;
 if(ghost){
   ghost.className='page';ghost.setAttribute('aria-hidden','true');
   ghost.style.cssText='position:absolute;inset:24px;pointer-events:none;z-index:1';
   target.before(ghost)
 }
 let anim,moves=[],clear;
 const cancel=()=>{
   window.removeEventListener('resize',cancel);
   anim?.cancel();moves.forEach(m=>m.cancel());clear?.();ghost?.remove();
   if(arrival?.cancel===cancel)arrival=null
 };
 const play=async()=>{
   const app=document.querySelector('.app');
   await Promise.allSettled(app.getAnimations().filter(a=>a.transitionProperty==='transform').map(a=>a.finished));
   if(arrival?.cancel!==cancel||!target.isConnected||!$('library').inert||reduceMotion())return cancel();
   window.addEventListener('resize',cancel);
   if(mobile){
     anim=target.animate([{transform:'translateY(-22px)',opacity:.25},{transform:'none',opacity:1}],
       {duration:630,easing:'cubic-bezier(.2,.55,.25,1)'})
   }else{
     // Dots, lines and sheet close to a single point, then open as the new sheet.
     const paper=target.closest('.paperFrame'),box=document.createElement('div');
     box.className='trim';
     box.innerHTML=MARKS;
     paper.append(box);$('frame').classList.add('trimming');
     const time={duration:1200,fill:'both'},shut='cubic-bezier(.6,0,.2,1)',open='cubic-bezier(.35,0,.1,1)';
     const wide='-1px',point='552px 432px';
     anim=box.animate([{inset:wide,easing:shut},{inset:point,offset:.46},{inset:point,offset:.52,easing:open},{inset:wide}],time);
     moves=[anim,
       ghost.animate([{scale:1,easing:shut},{scale:0,offset:.46},{scale:0}],time),
       target.animate([{scale:0},{scale:0,offset:.52,easing:open},{scale:1}],time),
       paper.animate([{backgroundColor:'#ffffff59'},{backgroundColor:'#ffffff00',offset:.12},{backgroundColor:'#ffffff00',offset:.88},{backgroundColor:'#ffffff59'}],time),
       ...slideLines(433,[{at:0,easing:shut},{at:1,offset:.46},{at:1,offset:.52,easing:open},{at:0}],time.duration)];
     clear=()=>{box.remove();if(!$('frame').querySelector('.trim'))$('frame').classList.remove('trimming')}
   }
   anim.finished.then(cancel, cancel)
 };
 arrival={cancel,play}
}
const fields=[...document.querySelectorAll('.panel input[id],.panel textarea[id],.panel select[id]')];
const key='ubp.invoice.4';let docs={},defaults;
let numbered=false;
$('invNo').addEventListener('input',()=>{
 if($('invNo').value.trim())numbered=true
},true);
function data(){
 const values=Object.fromEntries(fields.map(e=>[e.id,e.value]));
 for(const id of ['discount','taxPct'])if(Number(values[id])<0)values[id]='0';
 return {numbered,values,items:structuredClone(items.filter(hasItem)),total:$('pvTotal').textContent,time:Date.now()}}
function saveState(ok){$('status').textContent=ok?'':'Changes couldn’t be saved.'}
const prefix='ubp.v26.doc.',selected='ubp.v26.selected';
let base=null,conflict=false;
function readLibrary(){
 try{
  const old=JSON.parse(localStorage.getItem(key)||'{}'),all={...old.docs};
  for(const name of Object.keys(localStorage)){
   if(!name.startsWith(prefix))continue;
   const id=name.slice(prefix.length),doc=JSON.parse(localStorage.getItem(name));
   if(doc)all[id]=doc;else delete all[id]
  }
  return {docs:all,current:localStorage.getItem(selected)||old.current}
 }catch{return null}
}
function record(id){try{return localStorage.getItem(prefix+id)}catch{return null}}
function remember(){
 try{localStorage.setItem(selected,current);return true}catch{return false}
}
function saveDoc(){
 const d=data(),stored=record(current);
 if(stored!==base){
  // Another tab edited/deleted this very invoice. Preserve both versions.
  const prev=current;
  if(stored&&stored!=='null')docs[prev]=JSON.parse(stored);else delete docs[prev];
  current=crypto.randomUUID();base=null;conflict=true;
  for(const entry of removals)if(entry.id===prev)entry.id=current
 }
 docs[current]=d;
 try{
  const raw=JSON.stringify(d);localStorage.setItem(prefix+current,raw);base=raw;
  saveState(remember());
  if(conflict)$('status').textContent='Edited in another tab. Saved your changes as a separate copy.'
 }catch{saveState(false)}
}
function forget(id){
 reserve(docs[id].values.invNo);
 try{localStorage.setItem(prefix+id,'null')}catch{saveState(false);return}
 delete docs[id];displayUndo();
 if(id===current){
   const k=Object.keys(docs)[0];if(k)show(docs[k],k);else{const blank=structuredClone(defaults);blank.values.invNo=number();blank.values.issueDate=localDay(new Date());show(blank)}
 }
 historyList()
}
window.addEventListener('storage',e=>{
 if(!e.key?.startsWith(prefix))return;
 const id=e.key.slice(prefix.length);
 if(id===current){
  if(record(id)!==base){
    const raw=record(id);
    if(!raw||raw==='null')delete docs[id];else docs[id]=JSON.parse(raw);
    displayUndo();
    $('status').textContent='Changed in another tab. Further edits will create a separate copy.'
  }
 }else{
  const raw=record(id);
  if(!raw||raw==='null')delete docs[id];else docs[id]=JSON.parse(raw);
  displayUndo()
 }
 checkNumber();if(!$('library').inert)historyList()
});
function show(d,id=crypto.randomUUID(),keepOpen=false){
 arrival?.cancel();arrival=null;revision++;setNote();
 clearTimeout(labelTimer);
 if(!exporting)document.querySelector('.btn-export').textContent='Export PDF';
 current=id;ready=false;active=-1;conflict=false;base=record(id);
 if(base&&base!=='null')d=docs[id]=JSON.parse(base);
 fields.forEach(e=>e.value=d.values[e.id]??'');
 items=structuredClone(d.items.filter(hasItem));setCurrency($('currency').value);
 normalizeNumbers();
 lastNumber=$('invNo').value.trim();
 if(!lastNumber)$('invNo').value=lastNumber=number('');
 const existing=!!docs[id];
 numbered=d.numbered??existing;
 if(!items.length){
   items.push({desc:'',qty:1,rate:''});active=0;
   if(!$('g-items').classList.contains('open'))toggle('g-items')
 }
 renderItemRows();render();ready=true;
 if(existing){docs[id].total=$('pvTotal').textContent;saveState(remember())}
 else saveDoc();
 stopGlide();document.querySelector('.stage').scrollTop=0;document.querySelector('.panel-scroll').scrollTop=0;
 displayUndo();
 if(!keepOpen)manageDocs(false)
}
const serialKey='ubp.v27.max.';
const maxima=new Map();
function pattern(value){
 const raw=String(value||'').trim();
 // A date alone is not a counter.
 if(/^\d{4}[-/.]?\d{2}[-/.]?\d{2}$/.test(raw)){
   const digits=raw.replace(/\D/g,'');
   if(/^((19|20)\d\d)(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(digits))
     return {prefix:raw+'-',width:2,n:0n}
 }
 const match=raw.match(/^(.*?)(\d+)$/u);
 return match?{prefix:match[1],width:match[2].length,n:BigInt(match[2])}:
   {prefix:raw?raw.replace(/[-_ ]+$/,'')+'-':'',width:3,n:0n}
}
function peak(prefix){
 const key=serialKey+prefix.toLowerCase();
 let n=maxima.get(key)||0n;
 try{const saved=BigInt(localStorage.getItem(key)||0);if(saved>n)n=saved}catch{}
 return n
}
function reserve(value){
 const {prefix,n}=pattern(value),key=serialKey+prefix.toLowerCase();
 if(n<=peak(prefix))return;
 maxima.set(key,n);
 try{localStorage.setItem(key,String(n))}catch{}
}
function number(source=$('invNo').value){
 const {prefix,width,n}=pattern(source);
 let top=peak(prefix);if(n>top)top=n;
 for(const d of Object.values(docs)){
   const other=pattern(d.values.invNo);
   if(other.prefix.toLowerCase()===prefix.toLowerCase()&&other.n>top)top=other.n
 }
 const next=prefix+String(top+1n).padStart(width,'0');
 reserve(next);
 return next
}
function checkNumber(){
 const value=$('invNo').value.trim().toLowerCase();
 $('numberHint').hidden=!value||!Object.entries(docs).some(([id,d])=>
   id!==current&&String(d.values.invNo||'').trim().toLowerCase()===value)
}
$('invNo').addEventListener('blur',()=>{
 if(!$('invNo').value.trim()){$('invNo').value=lastNumber||number('');render()}
 lastNumber=$('invNo').value.trim();reserve(lastNumber)
});
let lastNumber='',closeNew,creating=false;
function newDoc(){
 if(creating)return;
 creating=true;
 let d=structuredClone(defaults);d.values.invNo=number();d.values.currency=ccy;d.values.issueDate=localDay(new Date());
 for(const k of ['fromName','fromEmail','fromAddr','fromPhone','payment','notes','terms'])d.values[k]=$(k).value;
 const old=$('frame').querySelector('.sheet')?.cloneNode(true);
 show(d,crypto.randomUUID(),true);
 prepareArrival(old);
 manageDocs(true);
 $('entries').querySelector('.current')?.classList.add('fresh');
 const created=current;
 clearTimeout(closeNew);closeNew=setTimeout(()=>{if(current!==created)return;manageDocs(false);if(!isMobile()&&active>=0)$('itemRows').children[active]?.querySelector('.desc').focus({preventScroll:true})},260);

}
function sample(){
 let d=structuredClone(defaults);
 Object.assign(d.values,{currency:'USD',invNo:'060',fromName:'Alex Chen',toName:'Studio North',project:'Winter campaign · Location production',payment:'',notes:'Receipts attached separately. Thank you!',fromAddr:'',fromPhone:'',fromEmail:''});
 d.items=Array.from({length:60},(_,i)=>({desc:['Taxi to location','Crew lunch','Film processing and scans','Train to studio','Overnight stay','Props and supplies'][i%6],date:d.values.issueDate.slice(0,8)+String(1+Math.floor(i/6)).padStart(2,'0'),category:['Travel','Meals','Film','Travel','Hotel','Props'][i%6],qty:1,rate:[28,16.5,49,12,178,21][i%6]}));
 show(d);if(!$('g-items').classList.contains('open'))toggle('g-items')
}
function sizeShelf(){
 const list=$('entries'),last=list.lastElementChild;
 if(last)document.body.style.setProperty('--contentHeight',(last.offsetTop+last.offsetHeight+22)+'px')
}
window.addEventListener('resize',sizeShelf);
function manageDocs(open=$('library').inert){
 clearTimeout(closeNew);if(!open)creating=false;$('options').hidden=true;
 document.body.classList.toggle('managing',open);
 if(open){document.querySelector('.panel-scroll').scrollTop=0;historyList();$('entries').scrollTop=0;$('entries').querySelector('.current')?.scrollIntoView({block:'nearest'})}
 const wasOpen=!$('library').inert;
 $('library').inert=!open;
 if(open)$('library').querySelector('header button').focus({preventScroll:true});
 else if(wasOpen)$('manage').focus({preventScroll:true});
 if(open&&arrival&&!arrival.play)arrival.cancel();
 if(!open&&arrival?.play){const play=arrival.play;arrival.play=null;play()}
 $('manage').querySelector('span').textContent=open?'Close':'All invoices';
 $('manage').setAttribute('aria-expanded',String(open))
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){
   if(!$('options').hidden){$('options').hidden=true;$('options').opener?.focus({preventScroll:true})}
   else if(!$('library').inert)manageDocs(false);
   else if($('mPreview').classList.contains('on'))mPreview(false);
   return
 }
 if(e.key!=='Tab')return;
 const scope=!$('options').hidden?$('options'):!$('library').inert?$('library'):!$('calendar').hidden?$('calendar'):!$('done').hidden?$('done'):null;
 if(!scope){
   if($('mPreview').classList.contains('on')){e.preventDefault();$('mClose').focus()}
   return
 }
 const buttons=[...scope.querySelectorAll('button:not(:disabled),a[href],#doodle')].filter(el=>el.getClientRects().length);
 if(scope===$('library'))buttons.push($('manage'));
 const first=buttons[0],last=buttons.at(-1);
 if(!buttons.includes(document.activeElement)||document.activeElement===(e.shiftKey?first:last)){
   e.preventDefault();(e.shiftKey?last:first)?.focus()
 }
});
document.addEventListener('click',e=>{
 if(!e.target.closest('.dots'))$('options').hidden=true;
 if(!e.target.closest('#library,#options,#manage')&&!$('library').inert)manageDocs(false)
});
$('entries').onscroll=()=>{$('options').hidden=true};
window.addEventListener('resize',()=>{$('options').hidden=true});
function historyList(){
 const list=$('entries');list.replaceChildren();
 for(const [id,d] of Object.entries(docs).sort((a,b)=>b[1].time-a[1].time)){
  const row=document.createElement('div');row.className='entry'+(id===current?' current':'');
  const v=d.values;
  row.innerHTML=`<button class="doc" aria-current="${id===current}"><strong>#${esc(v.invNo||'001')}</strong><span>${esc(v.project||v.toName||'Invoice')}</span><small>${esc(dateFmt(v.issueDate))} <b>${esc(d.total)}</b></small></button><button class="dots" aria-label="Invoice actions" aria-haspopup="true">•••</button>`;
  const actions=document.createElement('div');
  row.querySelector('.doc').onclick=()=>{
   if(id===current&&base===record(id))return;
   show(d,id,true);
   list.querySelectorAll('.current').forEach(el=>{el.classList.remove('current');el.querySelector('.doc').setAttribute('aria-current','false')});
   row.classList.add('current');row.querySelector('.doc').setAttribute('aria-current','true')
  };
  row.querySelector('.dots').onclick=e=>{
   const pop=$('options'),rect=e.currentTarget.getBoundingClientRect();
   if(!pop.hidden&&pop.dataset.doc===id){pop.hidden=true;return}
   pop.dataset.doc=id;pop.replaceChildren(actions);pop.hidden=false;pop.opener=e.currentTarget;actions.querySelector('button').focus({preventScroll:true});
   pop.style.top=rect.bottom+'px';pop.style.left=Math.max(8,Math.min(innerWidth-156,rect.right-148))+'px'
  };
  function action(name,fn){const btn=document.createElement('button');btn.textContent=name;btn.onclick=()=>{$('options').hidden=true;fn()};actions.append(btn)}
  action('Duplicate',()=>{let c=structuredClone(d);c.values.invNo=number(d.values.invNo);c.values.issueDate=localDay(new Date());show(c)});
  action('Export PDF',()=>{show(d,id);exportPDF()});
  action('Delete',()=>{if(confirm('Delete invoice #'+v.invNo+'? This can’t be undone.')){forget(id)}});
  list.append(row)
 }
 sizeShelf()

}
const localPreview=['localhost','127.0.0.1',''].includes(location.hostname);
function boot(){
 $('invNo').value='001';defaults=data();
 const saved=readLibrary();
 if(saved){docs=saved.docs;current=saved.current||Object.keys(docs)[0];if(!docs[current])current=Object.keys(docs)[0]}
 for(const d of Object.values(docs))reserve(d.values.invNo);
 if(docs[current])show(docs[current],current);
 else if(localPreview&&location.hash==='#film'){
 const d=structuredClone(defaults);
 Object.assign(d.values,{currency:'USD',fromName:'Alex Chen',fromAddr:'',fromPhone:'',fromEmail:'',payment:'',toName:'Studio North',project:'Winter campaign',invNo:'026'});
 d.items=[{desc:'Modeling fee',qty:1,rate:800},{desc:'35 mm film',qty:4,rate:15},{desc:'Taxi to studio',qty:1,rate:35}];
 show(d);toggle('g-items')
 }else if(localPreview&&['#demo','#many'].includes(location.hash)){
 if(location.hash==='#many')for(let n=22;n>-78;n--){
  const d=structuredClone(defaults),i=23-n,rate=250+i*15;
  Object.assign(d.values,{invNo:'INV-'+(801-i),project:['Studio day','Lookbook','Location shoot','Fittings','Editorial'][i%5]+' · '+(801-i),currency:'USD',issueDate:new Date(Date.UTC(2026,11,20-i*2)).toISOString().slice(0,10)});
  d.items=[{desc:'Model fee',qty:1,rate}];d.total=rate.toLocaleString('en-US',{style:'currency',currency:'USD'});d.time-=10000*i;docs[crypto.randomUUID()]=d
 }

 for(const [n,project,rate] of [['023','Studio portraits',850],['024','Holiday lookbook',1240],['025','Editorial shoot',560]]){
 const d=structuredClone(defaults);Object.assign(d.values,{invNo:n,project,currency:'USD'});d.items=[{desc:'Model fee',qty:1,rate}];d.total=rate.toLocaleString('en-US',{style:'currency',currency:'USD'});d.time-=Number(26-n)*1000;docs[crypto.randomUUID()]=d
 }
 for(const [id,d] of Object.entries(docs)){try{localStorage.setItem(prefix+id,JSON.stringify(d))}catch{}}
 sample()
}else{const blank=structuredClone(defaults);if(peak('')>0n)blank.values.invNo=number('');show(blank)}
}

  /* ---------- scaling ---------- */
  const isMobile = () => window.matchMedia("(max-width:880px)").matches;
  let mZoom = false;
  function scalePage(){
    const stage = document.querySelector(".stage");
    if(stage && stage.offsetParent!==null){
      const s = Math.min((stage.clientWidth-88)/866, (stage.clientHeight-88)/1106, 1);
      stage.classList.toggle('multi',document.querySelectorAll('#frame .sheet').length>1);
      stage.style.setProperty('--fit',s);
      stage.style.setProperty('--paper',1106*s+'px');
      stage.style.setProperty('--edge',(stage.clientHeight-1106*s)/2+'px');
    }
    const mp = $("mPreview");
    if(mp && mp.classList.contains("on")){
      const fit = Math.min((window.innerWidth-24)/866,(window.innerHeight-150)/1106);
      const sc = mZoom ? Math.min(fit*1.9, 1) : fit;
      const el2 = $("mPageScale");
      el2.style.transformOrigin = "top left";
      el2.style.transform = "scale("+sc+")";
      el2.style.width = "866px";
      el2.style.height = (1106*sc*document.querySelectorAll("#frame .sheet").length+90)+"px";
      el2.style.marginLeft = Math.max((window.innerWidth-866*sc)/2, 12)+"px";
      el2.style.marginTop = mZoom ? "60px" : Math.max((window.innerHeight-74-1106*sc)/2, 60)+"px";
      mp.style.overflow=mZoom||document.querySelectorAll("#frame .sheet").length>1?"auto":"hidden";
    }
  }
  window.addEventListener('resize',()=>{scalePage();markRow()});

  /* ---------- mobile preview ---------- */
  let previewTimer;
  function mPreview(on){
    clearTimeout(previewTimer);
    const mp = $("mPreview");
    if(on){
      $("mPageScale").appendChild($("frame"));
      mp.classList.add("on");
      mZoom = false;
      $("mToggle").style.display="none";
      $("mClose").style.display="block";
      scalePage();
      $('mClose').focus({preventScroll:true});markRow();
      const hit=$('g-items').classList.contains('open')&&mp.querySelector('.sheet [data-item="'+active+'"]');
      mp.scrollTop=0;
      if(hit&&mp.querySelectorAll('.sheet').length>1)mp.scrollTop=Math.max(0,hit.getBoundingClientRect().top-mp.getBoundingClientRect().top-innerHeight/2);
    }else{
      mp.classList.remove("on");
      previewTimer=setTimeout(()=>{if(!mp.classList.contains('on')){$("pageScale").appendChild($("frame"));scalePage()}},reduceMotion()?0:280);
      $("mToggle").style.display="flex";
      $("mClose").style.display="none";
      $("mToggle").focus({preventScroll:true});
    }
  }
  window.addEventListener('resize',()=>{if(!isMobile()&&$('mPreview').classList.contains('on'))mPreview(false)});
  /* tap the paper to zoom in for reading; tap again to fit */
  $("mPageScale").addEventListener("click", ()=>{
    mZoom = !mZoom;
    scalePage();
    if(!mZoom) $("mPreview").scrollTo({top:0,left:0,behavior:"smooth"});
  });

  /* ---------- export ---------- */
  // Measure unscaled pages independently of the preview zoom and mobile visibility.
  // Measure the browser baseline from a zero-height inline box in a matching line.
  const baselines=new Map();
  function baseline(style){
    const key=[style.fontWeight,style.fontSize,style.lineHeight].join('/');
    if(!baselines.has(key)){
      const line=document.createElement('div'),marker=document.createElement('span');
      Object.assign(line.style,{fontFamily:style.fontFamily,fontSize:style.fontSize,fontWeight:style.fontWeight,lineHeight:style.lineHeight});
      marker.style.cssText='display:inline-block;height:0;width:0;vertical-align:baseline';
      line.append('H',marker);$('measure').append(line);
      const range=document.createRange();range.selectNodeContents(line.firstChild);
      baselines.set(key,marker.getBoundingClientRect().top-range.getBoundingClientRect().top);
      line.remove()
    }
    return baselines.get(key)
  }
  // Safari rounds the box of a single letter to whole pixels, which breaks the kerning.
  // A span's own width isn't rounded, so place each letter from the widths of the text before it.
  function letterOffsets(text,style){
    const box=document.createElement('div'),chars=Array.from(text);
    box.style.cssText='position:absolute;white-space:pre';
    for(const key of ['fontFamily','fontSize','fontWeight','fontKerning','fontVariantLigatures','fontVariantNumeric','letterSpacing'])box.style[key]=style[key];
    const add=value=>{
      const line=document.createElement('div'),span=document.createElement('span');
      span.textContent=value;line.append(span);box.append(line);return span
    };
    const single=new Map();
    let before='';
    const upTo=chars.map(ch=>{
      if(!single.has(ch))single.set(ch,add(ch));
      return add(before+=ch)
    });
    $('measure').append(box);
    const width=span=>span.getBoundingClientRect().width;
    const offsets=upTo.map((span,i)=>width(span)-width(single.get(chars[i])));
    box.remove();
    return offsets
  }
  // WebKit can report the first glyph after a newline on the previous line.
  // Keep each explicit line in its own text node in the export clone only.
  function splitPDFLines(sheet){
    const walker=document.createTreeWalker(sheet,NodeFilter.SHOW_TEXT),nodes=[];
    while(walker.nextNode()){
      const node=walker.currentNode;
      if(/[\r\n]/.test(node.data)&&/^(pre|pre-line|pre-wrap|break-spaces)$/.test(getComputedStyle(node.parentElement).whiteSpace))nodes.push(node)
    }
    for(const node of nodes){
      const lines=node.data.split(/\r\n?|\n/);
      node.replaceWith(...lines.flatMap((line,i)=>i?[document.createElement('br'),line]:[line]))
    }
  }
  function pageLayout(sheet){
    splitPDFLines(sheet);
    const root=sheet.getBoundingClientRect(),runs=[],rules=[];
    if(sheet.scrollHeight>1057||sheet.scrollWidth>817)throw Error('Some text is too long to fit. Try shortening it before exporting.');
    const walk=document.createTreeWalker(sheet,NodeFilter.SHOW_TEXT);
    const range=document.createRange();
    while(walk.nextNode()){
      const node=walk.currentNode,el=node.parentElement;
      if(!node.data.trim()||!el.getClientRects().length)continue;
      const style=getComputedStyle(el),size=parseFloat(style.fontSize);
      range.selectNodeContents(node);
      const lines=[...range.getClientRects()]; // whole lines aren't rounded either
      let run=null,index=0;
      for(let ch of node.data){
        range.setStart(node,index);index+=ch.length;range.setEnd(node,index);
        const rect=range.getBoundingClientRect();
        if(!rect.width||!rect.height||/[\r\n]/.test(ch))continue;
        if(style.textTransform==='uppercase')ch=ch.toUpperCase();
        const top=rect.top-root.top;
        if(!run||Math.abs(run.top-top)>1||rect.left<run.left-1){
          const line=lines.find(l=>Math.abs(l.top-rect.top)<=1&&Math.abs(l.left-rect.left)<=1)||rect;
          run={text:'',top,left:rect.left,x:line.left-root.left,size,color:style.color,style,
            medium:Number(style.fontWeight)>=500,y:top+baseline(style)};
          runs.push(run)
        }
        run.text+=ch
      }
    }
    for(const run of runs){
      run.offsets=letterOffsets(run.text,run.style);
      if(run.color==='rgb(20, 20, 20)')run.color='rgb(29, 29, 29)';
      if(run.color==='rgb(139, 139, 134)')run.color='rgb(143, 143, 138)'
    }
    for(const el of sheet.querySelectorAll('th,td,.t-due,.page-foot')){
      const rect=el.getBoundingClientRect();if(!rect.width)continue;
      const style=getComputedStyle(el),bottom=el.matches('th,td');
      rules.push({x:rect.left-root.left,end:rect.right-root.left,y:(bottom?rect.bottom:rect.top+.5)-root.top,
        color:bottom?style.borderBottomColor:style.borderTopColor})
    }
    return {runs,rules}
  }
  const assetLoads=new Map();
  function pdfAsset(name){
    if(!assetLoads.has(name))assetLoads.set(name,new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src='pdf-assets/'+name;
      script.onload=resolve;script.onerror=()=>{assetLoads.delete(name);reject(Error('Couldn’t load the PDF tools. Try again or use Print.'))};
      document.head.append(script)
    }));
    return assetLoads.get(name)
  }
  function loadPDFTools(){
    return Promise.all(['pdf-lib.min.js','fontkit.umd.min.js','bdo-print.js'].map(pdfAsset))
  }
  window.addEventListener('load',()=>{
    const warm=()=>loadPDFTools().catch(()=>{ /* Retry on export. */ });
    if('requestIdleCallback' in window)requestIdleCallback(warm,{timeout:2500});
    else setTimeout(warm,500)
  });
  const resources=new Map();
  function fontAsset(name){
    if(!resources.has(name)){
      const promise=fetch('pdf-assets/cjk/'+name).then(r=>{
        if(!r.ok)throw Error();
        return name.endsWith('.json')?r.json():r.arrayBuffer()
      }).catch(()=>{
        resources.delete(name);
        throw Error('Couldn’t load the font for this invoice. Try again or use Print.')
      });
      resources.set(name,promise)
    }
    return resources.get(name)
  }
  async function extraFonts(chars,doc,opts){
    const fonts=new Map();
    if(!chars.size)return fonts;
    // A local file cannot fetch sibling binaries in most browsers.
    if(location.protocol==='file:'){
      await pdfAsset('noto.js');
      const font=await doc.embedFont(window.notoData,opts);
      const supported=new Set(font.getCharacterSet());
      for(const ch of chars)if(supported.has(ch.codePointAt(0)))fonts.set(ch,font)
    }else{
      const common=new Set(await fontAsset('common.json')),chunks=new Map();
      for(const ch of chars){
        const cp=ch.codePointAt(0);
        const key=common.has(ch)?'common':cp>=0x3400&&cp<0xa000?String(cp>>11):'extra';
        if(!chunks.has(key))chunks.set(key,[]);
        chunks.get(key).push(ch)
      }
      await Promise.all([...chunks].map(async ([key,letters])=>{
        const bytes=await fontAsset(key+'.ttf');
        const font=await doc.embedFont(bytes,{...opts,customName:'InvoiceCJK'+key});
        const supported=new Set(font.getCharacterSet());
        for(const ch of letters)if(supported.has(ch.codePointAt(0)))fonts.set(ch,font)
      }))
    }
    for(const ch of chars)if(!fonts.has(ch))throw Error('“'+ch+'” can’t go in the PDF. Save it from the print window instead.');
    return fonts
  }
  async function buildPDF(layout,title){
    const {PDFDocument,rgb,beginText,endText,setFontAndSize,setFillingColor,moveText,PDFOperator,PDFNumber,PDFArray}=PDFLib;
    const doc=await PDFDocument.create();doc.setTitle(title);
    doc.registerFontkit(window.fontkit);
    const opts={subset:true,features:{liga:false,kern:false}};
    const normal=await doc.embedFont(window.invoicePrintFonts[350],opts);
    const medium=await doc.embedFont(window.invoicePrintFonts[450],opts);
    const western=new Set(normal.getCharacterSet());
    const extra=new Set();
    for(const {runs} of layout)for(const {text} of runs)for(const ch of text)
      if(!western.has(ch.codePointAt(0)))extra.add(ch);
    const fonts=await extraFonts(extra,doc,opts);
    const ink=css=>rgb(...css.match(/\d+/g).slice(0,3).map(n=>Number(n)/255));
    for(const {runs,rules} of layout){
      const page=doc.addPage([612,792]);
      for(const r of rules)page.drawLine({start:{x:r.x*.75,y:792-r.y*.75},end:{x:r.end*.75,y:792-r.y*.75},thickness:.75,color:ink(r.color)});
      const keys=new Map();
      for(const r of runs){
        const size=r.size*.75,chars=Array.from(r.text);
        let i=0;
        while(i<chars.length){
          const fontFor=ch=>fonts.get(ch)||(r.medium?medium:normal),font=fontFor(chars[i]);
          if(!keys.has(font))keys.set(font,page.node.newFontDictionary(font.name,font.ref));
          const start=i,parts=PDFArray.withContext(doc.context);
          const origin=r.offsets[i]??0;
          let cursor=origin;
          while(i<chars.length&&fontFor(chars[i])===font){
            const ch=chars[i];

            const position=r.offsets[i]??cursor;
            if(i>start)parts.push(PDFNumber.of((cursor-position)*1000/r.size));
            parts.push(font.encodeText(ch));
            cursor=position+font.widthOfTextAtSize(ch,r.size);
            i++
          }
          page.pushOperators(beginText(),setFillingColor(ink(r.color)),setFontAndSize(keys.get(font),size),
            moveText((r.x+origin)*.75,792-r.y*.75),PDFOperator.of('TJ',[parts]),endText())
        }
      }
    }
    return doc.save()
  }
  let exporting=false,labelTimer,revision=0;
  function setNote(text='',label='',fn=null){

    doneRun++;closeDone(false);
    const note=$('note');note.hidden=!text;
    note.querySelector(':scope>span').textContent=text;
    const btn=note.querySelector('button');btn.textContent=label;btn.onclick=fn
  }
  for(const id of ['payment','notes']){
    const field=$(id);
    field.addEventListener('keydown',e=>{
      if(e.key!=='Tab'||e.shiftKey||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||field.value.trim())return;
      e.preventDefault();
      field.value=id==='payment'?field.placeholder.split('\n').slice(1).join('\n'):field.placeholder.replace(/^e\.g\. /,'');
      field.dispatchEvent(new Event('input',{bubbles:true}));
      const start=field.value.indexOf('you@email.com');
      if(start>=0)field.setSelectionRange(start,start+13);
    });
  }
  const chicken=$('doodle');
  let strokes=[];
  chicken.onclick=()=>{
    if(reduceMotion())return;
    // Replay only the final two strikes, leaving the lettering in place.
    for(const a of strokes){a.currentTime=2600;a.play()}
  };
  chicken.onkeydown=e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();if(!e.repeat)chicken.onclick()}
  };
  const appleMobile=/iPhone|iPad|iPod/.test(navigator.userAgent)||
    (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  function offerPDF(file,title){
    const message=$('done').querySelector('.again');
    const pdf=new File([file],title+'.pdf',{type:'application/pdf'});
    const data={files:[pdf]};
    const open=document.createElement('button');
    open.textContent='Open PDF';
    open.onclick=()=>{
      const url=URL.createObjectURL(file);
      window.open(url,'_blank','noopener');
      setTimeout(()=>URL.revokeObjectURL(url),120000);
    };
    function guide(){
      message.replaceChildren(open,', then tap ••• → Share → Save to Files.');
    }
    guide();
    if(navigator.share&&navigator.canShare?.(data)){
      const share=document.createElement('button');
      share.className='sharePDF';share.textContent='Share PDF';
      share.onclick=async()=>{
        try{await navigator.share(data)}
        catch(err){if(err.name!=='AbortError')guide()}
      };
      message.replaceChildren('Choose Save to Files in the share menu, or send your invoice directly.',share);
    }
  }
  /* result card, laid over the preview */
  let doneRun=0,boil;
  async function showDone(save,settled,file,title){
    const card=$('done'),run=++doneRun;
    if(appleMobile)offerPDF(file,title);else $('doneAgain').onclick=save;
    // the timeout covers a tab that is hidden before the marks finish
    await Promise.race([settled,new Promise(done=>setTimeout(done,1300))]);
    if(run!==doneRun)return;
    card.hidden=false;clearInterval(boil);
    $('doneClose').focus({preventScroll:true});
    if(reduceMotion())return;
    strokes=chicken.getAnimations({subtree:true}).filter(a=>a.animationName?.startsWith('gc-'));
    let seed=1; // redraw the line a few times a second, like a hand-drawn loop
    boil=setInterval(()=>{
      if(card.hidden)return clearInterval(boil);
      seed=seed%3+1;$('wobble').setAttribute('seed',seed)
    },280)
  }
  function closeDone(restore=true){
    if($('done').hidden)return;
    $('done').hidden=true;clearInterval(boil);
    if(restore)document.querySelector('.btn-export').focus({preventScroll:true})
  }
  $('done').onclick=e=>{if(e.target===$('done'))closeDone()};
  $('doneClose').onclick=()=>closeDone();
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeDone()});

  /* the corner dots plus the horizontal lines; the two vertical lines are drawn by #frame itself */
  const MARKS='<i class="cdot tl"></i><i class="cdot tr"></i><i class="cdot bl"></i><i class="cdot br"></i><i class="gl gl-t"></i><i class="gl gl-b"></i>';
  function slideLines(distance,frames,duration){
    const fit=Number(document.querySelector('.stage').style.getPropertyValue('--fit'))||1;
    return [['::before',1],['::after',-1]].map(([pseudoElement,side])=>$('frame').animate(
      frames.map(({at,...rest})=>({...rest,transform:'translateX('+side*at*distance*fit+'px)'})),{duration,pseudoElement}))
  }
  /* shutter: crop marks close in on the sheet, it flashes, they release */
  function trim(duration=1000){
    if(isMobile()||reduceMotion())return;
    const frame=$('frame');
    frame.querySelectorAll('.trim,.shutter').forEach(x=>x.remove());
    const runs=[...frame.querySelectorAll('.paperFrame')].map(paper=>{
      const box=document.createElement('div');box.className='trim';
      box.innerHTML=MARKS;
      const light=document.createElement('div');light.className='shutter';
      paper.append(light,box);
      light.animate([{opacity:0},{opacity:0,offset:.36},{opacity:1,offset:.4},{opacity:1,offset:.45,easing:'ease-out'},{opacity:0,offset:.85},{opacity:0}],{duration});
      const ease='cubic-bezier(.5,0,.1,1)';
      return box.animate([
        {inset:'-1px',borderColor:'#14141400',easing:ease},
        {inset:'23px',borderColor:'#141414',offset:.36},
        {inset:'23px',borderColor:'#141414',offset:.62,easing:ease},
        {inset:'-1px',borderColor:'#14141400'}
      ],{duration}).finished.catch(()=>{}).then(()=>{box.remove();light.remove()})
    });
    frame.classList.add('trimming');
    const glide='cubic-bezier(.5,0,.1,1)';
    slideLines(24,[{at:0,easing:glide},{at:1,offset:.36},{at:1,offset:.62,easing:glide},{at:0}],duration);
    return Promise.all(runs).then(()=>{if(!frame.querySelector('.trim'))frame.classList.remove('trimming')})
  }
  async function exportPDF(force=false){
    if(exporting)return;
    reserve($('invNo').value);
    const missing=[];
    if(!$('fromName').value.trim())missing.push(['your name',()=>openField('fromName')]);
    if(!$('toName').value.trim())missing.push(['a client',()=>openField('toName')]);
    if(/you@email\.com|Routing 000000000|Acct 0000000000/.test($('payment').value)&&!force){
      openField('payment');
      setNote('Replace the sample payment details before exporting.','Export anyway',()=>exportPDF(true));
      return
    }
    if(!items.some(hasItem))missing.push(['an item',()=>{if(!$('g-items').classList.contains('open'))toggle('g-items');addItem()}]);
    if(missing.length&&!force){
      missing[0][1]();
      setNote('Add '+missing.map(m=>m[0]).join(', ').replace(/, ([^,]*)$/,' and $1')+' to finish.','Export anyway',()=>exportPDF(true));
      return
    }
    setNote();clearTimeout(labelTimer);let done=false;
    const owner=current,atRevision=revision;
    const unchanged=()=>owner===current&&atRevision===revision;
    exporting=true;
    const btn=document.querySelector('.btn-export');btn.disabled=true;btn.textContent='Exporting…';
    const holder=document.createElement('div');
    holder.style.cssText='position:fixed;top:0;left:-3000px;width:816px;visibility:hidden;pointer-events:none';
    try{
      await fontReady;await document.fonts.ready;
      if(!unchanged())return;
      const title=document.title;
      document.querySelectorAll('#frame .sheet').forEach(sheet=>holder.append(sheet.cloneNode(true)));
      holder.querySelectorAll('.ph').forEach(el=>el.remove());
      document.body.append(holder);
      const layout=Array.from(holder.children,pageLayout);holder.remove();
      await loadPDFTools();
      const bytes=await buildPDF(layout,title);
      const file=new Blob([bytes],{type:'application/pdf'});
      const save=()=>{
        const link=document.createElement('a'),url=URL.createObjectURL(file);
        link.href=url;link.download=title+'.pdf';document.body.append(link);link.click();link.remove();
        setTimeout(()=>URL.revokeObjectURL(url),60000)
      };
      if(!appleMobile)save();
      if(!unchanged())return;
      done=true;
      showDone(save,trim(),file,title)
    }catch(err){console.error(err);if(unchanged())setNote(err.message,'Print',()=>window.print())}
    finally{
      holder.remove();btn.disabled=false;exporting=false;
      btn.textContent=done&&!appleMobile?'Exported':'Export PDF';
      if(done)labelTimer=setTimeout(()=>{btn.textContent='Export PDF'},1800)
    }
  }
  /* export: page renders from the stage; put it back in the overlay afterwards */
  window.addEventListener("beforeprint", ()=>{
    $("pageScale").appendChild($("frame"));
  });
  window.addEventListener("afterprint", ()=>{
    if($("mPreview").classList.contains("on")){
      $("mPageScale").appendChild($("frame"));
      scalePage();
    }
  });

  /* ---------- remember my info (this device only) ---------- */
  const LS_KEY = "invoice.me.v1";
  let saveT = null;
  function saveMe(){
    clearTimeout(saveT);
    saveT = setTimeout(()=>{
      try{
        localStorage.setItem(LS_KEY, JSON.stringify({
          fromName: $("fromName").value,
          fromAddr: $("fromAddr").value,
          fromEmail: $("fromEmail").value,
          fromPhone: $("fromPhone").value,
          payment: $("payment").value,
          notes: $("notes").value,
          terms: $("terms").value
        }));
      }catch(e){/* storage unavailable (private mode etc) — silently skip */}
    }, 400);
  }
  function loadMe(){
    try{
      const d = JSON.parse(localStorage.getItem(LS_KEY)||"null");
      if(!d) return;
      if(d.fromName) $("fromName").value = d.fromName;
      if(d.fromAddr) $("fromAddr").value = d.fromAddr;
      if(d.fromEmail) $("fromEmail").value = d.fromEmail;
      if(d.fromPhone) $("fromPhone").value = d.fromPhone;
      if(d.payment) $("payment").value = d.payment;
      if(d.notes) $("notes").value = d.notes;
      if(d.terms) $("terms").value = d.terms;
    }catch(e){}
  }
  ["fromName","fromAddr","fromEmail","fromPhone","payment","notes"].forEach(id=>
    $(id).addEventListener("input", saveMe));
  $("terms").addEventListener("change", saveMe);

  /* ---------- init ---------- */
  document.querySelectorAll(".panel input, .panel textarea, .panel select")
    .forEach(el=>el.addEventListener("input", render));
  for(const id of ['taxPct','discount']){
    const field=$(id);
    field.addEventListener('blur',()=>{if(Number(field.value)<0){field.value='0';render()}});
  }
  $('discount').addEventListener('blur',()=>{
    const limit=Math.max(0,items.reduce((sum,it)=>sum+quantity(it.qty)*(Number(it.rate)||0),0));
    if(Number($('discount').value)>limit){$('discount').value=limit;render()}
  });
  $("terms").addEventListener("change", render);
  /* currency select: build options, restore or auto-detect */
  const selCcy = $("currency");
  CURRENCIES.forEach(c=>{
    const o = document.createElement("option");
    o.value = c[0]; o.textContent = c[1];
    selCcy.appendChild(o);
  });
  selCcy.addEventListener("change", ()=>{
    setCurrency(selCcy.value);renderItemRows();
    try{ localStorage.setItem("invoice.ccy.v1", selCcy.value); }catch(e){}
    render();
  });

  $("issueDate").value = new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
  loadMe();
  let savedCcy = null;
  try{ savedCcy = localStorage.getItem("invoice.ccy.v1"); }catch(e){}
  const startCcy = (savedCcy && CURRENCIES.some(c=>c[0]===savedCcy)) ? savedCcy : detectCurrency();
  selCcy.value = startCcy;
  setCurrency(startCcy);

const calendar=$('calendar');
let source,month;
function localDay(date){
 return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')
}
function dateControl(input){
 input.readOnly=true;input.classList.add('datePicker');input.type='text';input.placeholder='Select date';input.setAttribute('aria-haspopup','dialog');
 input.onclick=()=>{
  if(source===input&&!calendar.hidden){calendar.hidden=true;return}
  source=input;month=input.value?new Date(input.value+'T12:00:00'):new Date();
  month.setDate(1);drawMonth()
 };
 input.onkeydown=e=>{if(['Enter',' ','ArrowDown'].includes(e.key)){e.preventDefault();e.stopPropagation();input.click();calendar.querySelector('.chosen,.today,.days button')?.focus({preventScroll:true})}}
}
function chooseDay(day){
 calendar.hidden=true;source.value=day;
 source.dispatchEvent(new Event('input',{bubbles:true}));
 source.dispatchEvent(new Event('change',{bubbles:true}));
 source.focus({preventScroll:true})
}
function drawMonth(){
 const year=month.getFullYear(),m=month.getMonth(),today=localDay(new Date());
 calendar.innerHTML='<header><strong></strong><button aria-label="Previous month"></button><button aria-label="Next month"></button></header><div class="days"></div><footer><button>Clear</button><button>Today</button></footer>';
 calendar.querySelector('strong').textContent=month.toLocaleString('en-US',{month:'long',year:'numeric'});
 calendar.querySelectorAll('header button').forEach((b,i)=>b.onclick=()=>{month.setMonth(m+(i?1:-1));drawMonth();calendar.querySelectorAll('header button')[i].focus({preventScroll:true})});
 const grid=calendar.querySelector('.days');
 for(const day of 'SMTWTFS'){const label=document.createElement('small');label.textContent=day;grid.append(label)}
 for(let i=1;i<=new Date(year,m+1,0).getDate();i++){
  const value=localDay(new Date(year,m,i)),btn=document.createElement('button');
  btn.textContent=i;btn.setAttribute('aria-label',value);btn.onclick=()=>chooseDay(value);
  if(i===1)btn.style.gridColumnStart=month.getDay()+1;
  btn.classList.toggle('today',value===today);btn.classList.toggle('chosen',value===source.value);
  grid.append(btn)
 }
 calendar.querySelector('footer button').onclick=()=>chooseDay('');
 calendar.querySelector('footer button:last-child').onclick=()=>chooseDay(today);
 calendar.hidden=false;
 const rect=source.getBoundingClientRect(),h=calendar.offsetHeight;
 calendar.style.left=Math.max(6,Math.min(innerWidth-calendar.offsetWidth-8,rect.left))+'px';
 calendar.style.top=Math.max(5,rect.bottom+8+h<=innerHeight?rect.bottom+6:rect.top-h-6)+'px'
}
document.querySelectorAll('input[type=date]').forEach(dateControl);
document.addEventListener('pointerdown',e=>{if(!calendar.contains(e.target)&&source!==e.target)calendar.hidden=true});
document.addEventListener('keydown',e=>{if(!calendar.hidden&&e.key==='Escape'){calendar.hidden=true;source.focus({preventScroll:true})}});
document.addEventListener('scroll',e=>{if(e.target!==calendar)calendar.hidden=true},true);
window.addEventListener('resize',()=>calendar.hidden=true);


  $('itemRows').addEventListener('keydown',e=>{
    if(e.target.tagName==='INPUT'&&e.key==='Enter'&&!e.isComposing){e.preventDefault();addItem()}
  });
const picker=document.createElement('div');picker.id='picker';picker.hidden=true;picker.setAttribute('role','menu');document.body.append(picker);
const picks=new Map();let anchor;
function syncPickers(){
 for(const [sel,b] of picks)b.textContent=sel.selectedOptions[0]?.textContent||''
}
function closePicker(focus=false){
 picker.hidden=true;
 anchor?.setAttribute('aria-expanded','false');
 if(focus)anchor?.focus({preventScroll:true})
}
for(const [id,title] of [['currency','Currency'],['terms','Payment terms']]){
 const sel=$(id),b=document.createElement('button');
 sel.hidden=true;sel.after(b);picks.set(sel,b);
 b.className='pick';b.id=id+'Pick';b.setAttribute('aria-haspopup','menu');b.setAttribute('aria-controls','picker');b.setAttribute('aria-expanded','false');
 b.onclick=()=>{
  if(!picker.hidden&&anchor===b){closePicker();return}
  closePicker();anchor=b;picker.replaceChildren();picker.setAttribute('aria-label',title);
  for(const option of sel.options){
   const item=document.createElement('button');item.setAttribute('role','menuitemradio');item.setAttribute('aria-checked',String(option.selected));item.textContent=option.text;
   item.onclick=()=>{closePicker(true);sel.value=option.value;sel.dispatchEvent(new Event('change',{bubbles:true}));syncPickers()};
   picker.append(item)
  }
  const rect=b.getBoundingClientRect();picker.style.width=Math.max(195,rect.width)+'px';
  picker.hidden=false;b.setAttribute('aria-expanded','true');
  picker.style.left=Math.max(6,Math.min(innerWidth-picker.offsetWidth-8,rect.left))+'px';
  picker.style.top=Math.max(6,rect.bottom+picker.offsetHeight+10<innerHeight?rect.bottom+7:rect.top-picker.offsetHeight-7)+'px';
  const choice=picker.children[sel.selectedIndex];choice.focus({preventScroll:true});picker.scrollTop=choice.offsetTop-picker.clientHeight/2
 }
}
picker.onkeydown=e=>{
 if(e.key==='Escape'||e.key==='Tab'){closePicker(true);return}
 if(!['ArrowUp','ArrowDown'].includes(e.key))return;
 e.preventDefault();const choices=[...picker.children],i=choices.indexOf(document.activeElement);
 choices[(i+(e.key==='ArrowUp'?-1:1)+choices.length)%choices.length].focus()
};
document.addEventListener('pointerdown',e=>{if(!picker.contains(e.target)&&e.target!==anchor)closePicker()});
document.addEventListener('scroll',e=>{if(e.target!==picker)closePicker()},true);
window.addEventListener('resize',()=>closePicker());

  boot(); fontReady.then(()=>document.fonts.ready).then(()=>{updatePages()});
  /* open the first row on load — invites the first tap */
  if(!document.querySelector('.group.open'))$(items.length>5?'g-items':'g-details').classList.add('open');
syncSections();
if(localPreview&&['#demo','#many','#motion-test'].includes(location.hash))manageDocs(true)
