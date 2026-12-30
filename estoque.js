"use strict";
let catalogo=[], stockReady=false;
function demoEntradas(){
 const today=dateToday(), prior=(days)=>{const d=new Date();d.setDate(d.getDate()-days);return d.toLocaleDateString("en-CA")};
 return [
 {id:"ST-DEMO-001",codigo:"ETJ.001",nf:"000125",data:prior(9),volume:200},
 {id:"ST-DEMO-002",codigo:"ETJ.001",nf:"000126",data:prior(4),volume:400},
 {id:"ST-DEMO-003",codigo:"CXA.001",nf:"000127",data:prior(6),volume:250},
 {id:"ST-DEMO-004",codigo:"DIV.001",nf:"000128",data:today,volume:700}
 ];
}
function sku(c){return catalogo.find(x=>x.codigo===c)}
function keyEntrada(e){return [e.codigo,e.nf,e.data].join("|")}
function validDate(d){return /^\d{4}-\d{2}-\d{2}$/.test(d)&&!isNaN(Date.parse(d))&&new Date(d+"T00:00:00Z").toISOString().slice(0,10)===d}
function validaEntrada(e){if(!sku(e.codigo))throw Error("Código não cadastrado: "+e.codigo);if(!/^\d{1,44}$/.test(e.nf))throw Error("Nota Fiscal deve conter de 1 a 44 dígitos.");if(!validDate(e.data))throw Error("Data de entrada inválida.");if(!Number.isSafeInteger(e.volume)||e.volume<=0)throw Error("Volume deve ser inteiro positivo.");return e}
function saldoEntrada(e,b=state.demo){return e.volume-b.shipments.filter(h=>h.entradaId===e.id).reduce((n,h)=>n+h.volume,0)}
function fifo(c,b=state.demo){return (b.entradas||[]).filter(e=>e.codigo===c&&saldoEntrada(e,b)>0).sort((a,b)=>a.data.localeCompare(b.data))}
function noticeStock(t,error=false){$("stockMessage").textContent=t;$("stockMessage").className="notice"+(error?" error":"")}
function optionsProd(){const c=$("stockCategory").value;const p=catalogo.filter(x=>x.categoria===c);$("stockProduct").innerHTML='<option value="">Escolher embalagem</option>'+p.map(x=>'<option value="'+esc(x.codigo)+'">'+esc(x.codigo+' — '+x.nome)+'</option>').join("");$("stockCode").value=""}
function drawStock(){
 const demo=state.mode==="demo";
 $("stockMode").textContent=demo?"Homologação • estoque fictício neste aparelho":"Consulta anterior. Para testar entradas e FIFO, selecione Demonstração em Ajustes.";
 $("stockForm").querySelectorAll("input,select,button").forEach(x=>x.disabled=!demo||!stockReady);
 $("stockImport").disabled=!demo||!stockReady;
 $("stockModel").disabled=!stockReady;
 const q=$("stockSearch").value.toLowerCase(), rows=demo?(state.demo.entradas||[]):[];
 $("stockTotal").textContent=fmt(rows.reduce((n,e)=>n+saldoEntrada(e),0));
 $("stockList").innerHTML=rows.filter(e=>[e.codigo,e.nf,sku(e.codigo)?.nome,sku(e.codigo)?.categoria].join(" ").toLowerCase().includes(q)).slice().sort((a,b)=>a.codigo.localeCompare(b.codigo)||a.data.localeCompare(b.data)||a.id.localeCompare(b.id)).map(e=>{
 const p=sku(e.codigo)||{nome:e.codigo,categoria:""};const saldo=saldoEntrada(e);
 return '<article class="order"><div class="order-head"><strong>'+esc(e.codigo)+'</strong><span class="pill '+(saldo?'':'concluido')+'">'+fmt(saldo)+' disponíveis</span></div><h3>'+esc(p.nome)+'</h3><div class="muted">'+esc(p.categoria)+' · Entrada '+esc(date(e.data))+'</div><div>NF: <strong>'+esc(e.nf)+'</strong></div><div class="metrics"><div><small>Entrada</small><b>'+fmt(e.volume)+'</b></div><div><small>Expedido</small><b>'+fmt(e.volume-saldo)+'</b></div><div><small>Saldo</small><b>'+fmt(saldo)+'</b></div></div></article>'
 }).join("")||'<div class="empty">Nenhum estoque nesta seleção.</div>';
}
function drawFIFO(o){
 const prev=$("nf").value, was=$("nf").dataset.order;
 const rows=state.mode==="demo"&&o?.balance?fifo(o.codigo):[];
 $("nf").innerHTML='<option value="">Escolha a Nota Fiscal</option>'+rows.map((e,i)=>'<option value="'+esc(e.id)+'">'+(i===0?"FIFO • ":"")+esc("NF "+e.nf+" · "+date(e.data)+" · Saldo "+fmt(saldoEntrada(e)))+'</option>').join("");
 const enabled=rows.length>0&&storageOK&&stockReady;
 const active=was===o?.id&&rows.some(e=>e.id===prev)?prev:rows[0]?.id||"";
 $("nf").value=active;$("nf").dataset.order=o?.id||"";
 $("nf").disabled=!enabled;$("volume").disabled=!enabled;$("confirm").disabled=!enabled;
 if(!enabled){$("volume").value="";$("fifoMessage").textContent=o?.balance?(state.mode==="demo"?"Sem saldo de estoque para esse produto. Registre uma entrada.":"Novos envios reais indisponíveis até a integração."):"";return}
 const e=rows.find(x=>x.id===active);const lim=Math.min(o.balance,saldoEntrada(e));
 $("volume").max=lim;
 if(was!==o.id||prev!==active||!$("volume").value||Number($("volume").value)>lim)$("volume").value=lim;
 $("fifoMessage").textContent=(e.id===rows[0].id?"Sugestão FIFO: ":"NF selecionada: ")+e.nf+" • "+fmt(lim)+" unidades disponíveis para o pedido.";
}
function selectNF(){const o=summary().find(x=>x.id===current),e=(state.demo.entradas||[]).find(x=>x.id===$("nf").value);if(!o||!e)return;const max=Math.min(o.balance,saldoEntrada(e));$("volume").value=max;$("volume").max=max;$("fifoMessage").textContent="NF "+e.nf+" • "+fmt(max)+" unidades disponíveis para o pedido."}
function addEntries(entries){
 if(state.mode!=="demo"||!stockReady)throw Error("Selecione Demonstração.");
 const next=structuredClone(state), existing=new Map(next.demo.entradas.map(x=>[keyEntrada(x),x]));let added=0, skipped=0;
 for(const item of entries){const e=validaEntrada(item),k=keyEntrada(e),old=existing.get(k);if(old){if(old.volume!==e.volume)throw Error("Entrada já cadastrada com volume diferente: "+e.codigo+" / "+e.nf+". Nenhuma linha foi importada.");skipped++;continue}const newEntry={...e,id:crypto.randomUUID()};existing.set(k,newEntry);next.demo.entradas.push(newEntry);added++}
 if(!persist(next))throw Error("Falha ao salvar estoque.");
 render();return {added,skipped};
}
function isoDate(v){let s=String(v??"").trim();if(/^\d{2}\/\d{2}\/\d{4}$/.test(s))return s.split("/").reverse().join("-");if(/^\d{1,6}(\.0+)?$/.test(s)&&window.XLSX){const d=XLSX.SSF.parse_date_code(Number(s));if(d)return [d.y,String(d.m).padStart(2,"0"),String(d.d).padStart(2,"0")].join("-")}return s}
const hnorm=s=>String(s??"").trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
async function importStock(file){
 if(!window.XLSX)throw Error("Leitor Excel indisponível.");
 const wb=XLSX.read(await file.arrayBuffer(),{type:"array",cellDates:false});
 const ws=wb.Sheets[wb.SheetNames[0]], rows=XLSX.utils.sheet_to_json(ws,{header:1,defval:"",raw:false,blankrows:false}), rawRows=XLSX.utils.sheet_to_json(ws,{header:1,defval:"",raw:true,blankrows:false});rawRows.shift();
 if(!rows.length)throw Error("Planilha vazia.");
 const headers=rows.shift().map(hnorm);
 const find=(...names)=>headers.findIndex(x=>names.includes(x));
 const ix={codigo:find("codigo"),categoria:find("categoria"),nome:find("embalagem","descricao"),nf:find("nota fiscal","nf"),data:find("data de entrada","data entrada"),volume:find("volume de entrada","volume","quantidade")};
 if([ix.codigo,ix.nf,ix.data,ix.volume].some(i=>i<0))throw Error("Use o modelo: Código, Nota Fiscal, Data de entrada e Volume de entrada.");
 const parsed=rows.filter(r=>r.some(v=>String(v).trim())).map((r,i)=>{try{
 const codigo=String(r[ix.codigo]).trim(),p=sku(codigo);
 if(p&&ix.categoria>=0&&String(r[ix.categoria]).trim()&&hnorm(r[ix.categoria])!==hnorm(p.categoria))throw Error("Categoria diferente do cadastro");
 if(p&&ix.nome>=0&&String(r[ix.nome]).trim()&&hnorm(r[ix.nome])!==hnorm(p.nome))throw Error("Embalagem diferente do cadastro");
 const rawVolume=rawRows[i][ix.volume], rawNF=rawRows[i][ix.nf];const num=typeof rawVolume==="number"?rawVolume:Number(String(rawVolume).trim());if(!Number.isSafeInteger(num)||num<=0)throw Error("Volume inválido");if(typeof rawNF==="number"&&(!Number.isSafeInteger(rawNF)||String(rawNF).length>15))throw Error("NF longa precisa estar como texto");
 return validaEntrada({codigo,nf:String(r[ix.nf]).trim(),data:isoDate(rawRows[i][ix.data]),volume:num})
 }catch(e){throw Error("Linha "+(i+2)+": "+e.message)}});
 if(!parsed.length)throw Error("Nenhuma entrada preenchida.");return addEntries(parsed);
}
function modelStock(){if(!window.XLSX){noticeStock("Leitor Excel indisponível.",true);return}const wb=XLSX.utils.book_new();const ws=XLSX.utils.aoa_to_sheet([["Categoria","Código","Embalagem","Nota Fiscal","Data de entrada","Volume de entrada"]]);ws["!cols"]=[18,14,42,24,18,22].map(wch=>({wch}));XLSX.utils.book_append_sheet(wb,ws,"Entradas");XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(catalogo.map(p=>({Categoria:p.categoria,Código:p.codigo,Embalagem:p.nome}))),"Cadastro");XLSX.writeFile(wb,"Modelo_Entradas_Embalagens.xlsx")}
async function bootStock(){
 try{catalogo=await fetch("./catalogo.json").then(r=>{if(!r.ok)throw Error("Cadastro indisponível");return r.json()});if(catalogo.length!==50)throw Error("Cadastro incompleto");stockReady=true;
 if(!Array.isArray(state.demo.entradas)){const next=structuredClone(state);next.demo.entradas=demoEntradas();persist(next)}
 $("stockCategory").innerHTML='<option value="">Escolher categoria</option>'+[...new Set(catalogo.map(x=>x.categoria))].map(c=>'<option>'+esc(c)+'</option>').join("");
 $("stockDate").value=dateToday();optionsProd();render();
 }catch(e){noticeStock(e.message,true)}
 $("stockCategory").onchange=optionsProd;$("stockProduct").onchange=()=>{$("stockCode").value=$("stockProduct").value};
 $("stockSearch").oninput=drawStock;
 $("stockForm").onsubmit=e=>{e.preventDefault();try{const result=addEntries([{codigo:$("stockProduct").value,nf:$("stockNF").value.trim(),data:$("stockDate").value,volume:Number($("stockVolume").value)}]);noticeStock(result.added?"Entrada registrada.":"Entrada idêntica já existente.");$("stockNF").value="";$("stockVolume").value=""}catch(err){noticeStock(err.message,true)}};
 $("stockModel").onclick=modelStock;$("stockImport").onclick=()=>$("stockFile").click();
 $("stockFile").onchange=async e=>{try{if(e.target.files[0]){const a=await importStock(e.target.files[0]);noticeStock(a.added+" entrada(s) registrada(s); "+a.skipped+" duplicada(s) ignorada(s).")}}catch(err){noticeStock(err.message,true)}finally{e.target.value=""}};
 $("nf").onchange=selectNF;
}
