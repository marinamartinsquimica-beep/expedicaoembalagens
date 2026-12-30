"use strict";
let catalogo=[], stockReady=false, editingEntradaId=null, deletingEntradaId=null;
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
function fifo(c,b=state.demo){return (b.entradas||[]).filter(e=>!e.excluida&&e.codigo===c&&saldoEntrada(e,b)>0).sort((a,b)=>a.data.localeCompare(b.data))}
function noticeStock(t,error=false){$("stockMessage").textContent=t;$("stockMessage").className="notice"+(error?" error":"")}
function optionsProd(){const c=$("stockCategory").value;const p=catalogo.filter(x=>x.categoria===c);$("stockProduct").innerHTML='<option value="">Escolher embalagem</option>'+p.map(x=>'<option value="'+esc(x.codigo)+'">'+esc(x.codigo+' — '+x.nome)+'</option>').join("");$("stockCode").value=""}
function entradaSnapshot(e){return {codigo:e.codigo,nf:e.nf,data:e.data,volume:e.volume,...(e.excluida?{excluida:true}:{})}}
function ajustarEntrada(id,values,motivo){
 if(state.mode!=="demo"||!stockReady||!storageOK)throw Error("Edição indisponível neste modo.");
 const next=structuredClone(state), b=next.demo, e=b.entradas.find(x=>x.id===id);
 if(!e||e.excluida)throw Error("Entrada não encontrada ou excluída.");
 const depois=validaEntrada({codigo:values.codigo,nf:values.nf,data:values.data,volume:values.volume}), antes=entradaSnapshot(e);
 motivo=String(motivo??"").trim();
 if(!motivo||motivo.length>500)throw Error("Informe o motivo do ajuste (até 500 caracteres).");
 if(JSON.stringify(antes)===JSON.stringify(depois))throw Error("Nenhuma alteração foi feita.");
 const expedido=e.volume-saldoEntrada(e,b);
 if(depois.volume<expedido)throw Error("O volume não pode ser menor que o já expedido ("+fmt(expedido)+").");
 if(expedido>0&&(depois.codigo!==antes.codigo||depois.nf!==antes.nf))throw Error("Código e NF não podem mudar após expedição, para preservar a rastreabilidade dos envios.");
 if(b.entradas.some(x=>!x.excluida&&x.id!==id&&keyEntrada(x)===keyEntrada(depois)))throw Error("Já existe uma entrada com este código, NF e data.");
 const log=b.ajustesEntradas??(b.ajustesEntradas=[]);
 let protocolo;do{protocolo="AJ-"+crypto.randomUUID()}while(log.some(a=>a.id===protocolo));
 const a={tipo:"Edição",id:protocolo,entradaId:id,at:new Date().toISOString(),motivo,antes,depois,expedido,saldoAntes:antes.volume-expedido,saldoDepois:depois.volume-expedido};
 Object.assign(e,depois);log.push(a);
 if(!persist(next))throw Error("Falha ao salvar. Nenhum ajuste foi registrado.");
 return a;
}
function excluirEntrada(id,motivo){
 if(state.mode!=="demo"||!stockReady||!storageOK)throw Error("Exclusão indisponível neste modo.");
 const next=structuredClone(state), b=next.demo, e=b.entradas.find(x=>x.id===id);
 if(!e||e.excluida)throw Error("Entrada não encontrada ou já excluída.");
 motivo=String(motivo??"").trim();if(!motivo||motivo.length>500)throw Error("Informe o motivo da exclusão (até 500 caracteres).");
 const saldo=saldoEntrada(e,b),expedido=e.volume-saldo,antes=entradaSnapshot(e),depois={...antes,excluida:true};
 const log=b.ajustesEntradas??(b.ajustesEntradas=[]);let protocolo;do{protocolo="AJ-"+crypto.randomUUID()}while(log.some(a=>a.id===protocolo));
 const a={tipo:"Exclusão",id:protocolo,entradaId:id,at:new Date().toISOString(),motivo,antes,depois,expedido,saldoAntes:saldo,saldoDepois:0};
 e.excluida=true;log.push(a);
 if(!persist(next))throw Error("Falha ao salvar. Nenhuma exclusão registrada.");
 return a;
}
function abrirExclusaoEntrada(id){
 if(state.mode!=="demo"||!stockReady||!storageOK)return;
 const e=(state.demo.entradas||[]).find(x=>x.id===id&&!x.excluida);if(!e)return;
 deletingEntradaId=id;$("deleteEntryInfo").textContent=e.codigo+" • NF "+e.nf+" • saldo a retirar: "+fmt(saldoEntrada(e))+" un. Envios anteriores serão preservados.";
 $("deleteReason").value="";$("deleteEntryError").textContent="";$("deleteEntryDialog").showModal();
}
function editarEntrada(id){
 if(state.mode!=="demo"||!stockReady||!storageOK)return;
 const e=(state.demo.entradas||[]).find(x=>x.id===id&&!x.excluida),p=e&&sku(e.codigo);
 if(!p)return;
 editingEntradaId=id;changeTab("estoque");
 $("stockCategory").value=p.categoria;optionsProd();$("stockProduct").value=e.codigo;$("stockCode").value=e.codigo;
 $("stockNF").value=e.nf;$("stockDate").value=e.data;$("stockVolume").value=e.volume;$("stockReason").value="";
 drawStock();noticeStock("Corrija os campos e informe o motivo. O histórico original será preservado.");
 $("stockForm").scrollIntoView({behavior:"smooth",block:"start"});
}
function cancelarEdicaoEntrada(){
 editingEntradaId=null;$("stockReason").value="";$("stockNF").value="";$("stockVolume").value="";$("stockDate").value=dateToday();
 $("stockCategory").value="";optionsProd();drawStock();
}
function drawAjustesEntradas(){
 const b=state.demo, demo=state.mode==="demo";
 const ajustes=demo?(b.ajustesEntradas||[]).filter(a=>!(b.entradas||[]).some(e=>e.id===a.entradaId&&e.excluida)):[];
 $("entryAdjustments").innerHTML=ajustes.length?[...ajustes].reverse().map(a=>'<article class="history-row"><strong>'+esc(a.id)+'</strong><div class="muted">'+esc(stamp(a.at))+'</div><p>'+esc(a.motivo)+'</p><div>Antes: '+esc(a.antes.codigo)+' · NF '+esc(a.antes.nf)+' · '+esc(date(a.antes.data))+' · '+fmt(a.antes.volume)+'</div><div>Depois: '+esc(a.depois.codigo)+' · NF '+esc(a.depois.nf)+' · '+esc(date(a.depois.data))+' · '+fmt(a.depois.volume)+'</div><div>Diferença de volume: '+fmt(a.depois.volume-a.antes.volume)+'</div></article>').join(""):'<div class="empty">Nenhum ajuste de entrada registrado.</div>';
 const finalizadas=demo?(b.entradas||[]).filter(e=>!e.excluida&&saldoEntrada(e,b)===0):[];
 $("closedEntries").innerHTML=finalizadas.length?finalizadas.map(e=>'<article class="history-row"><strong>'+esc(e.codigo)+' · NF '+esc(e.nf)+'</strong><div class="muted">'+esc(date(e.data))+' · '+esc(statusEntrada(e,b))+'</div><button type="button" class="outline" data-edit-entry="'+esc(e.id)+'">Editar entrada</button> <button type="button" class="danger-outline" data-delete-entry="'+esc(e.id)+'">Excluir entrada</button></article>').join(""):'<div class="empty">Nenhuma entrada finalizada.</div>';
}
function validarAjustesBackup(b){
 if(b.ajustesEntradas===undefined){if((b.entradas||[]).some(e=>e.excluida))throw Error("Exclusão sem protocolo.");return;}
 if(!Array.isArray(b.ajustesEntradas))throw Error("Histórico de ajustes inválido.");
 const ids=new Set(), entradas=new Map((b.entradas||[]).map(e=>[e.id,e])), ultimos=new Map();
 for(const a of b.ajustesEntradas){
  if(!a||typeof a.id!=="string"||!/^AJ-[0-9a-f-]{36}$/i.test(a.id)||ids.has(a.id)||!entradas.has(a.entradaId)||!Number.isFinite(Date.parse(a.at))||typeof a.motivo!=="string"||!a.motivo.trim()||a.motivo.length>500)throw Error("Registro de ajuste inválido.");
  validaEntrada(a.antes);validaEntrada(a.depois);
  const excl=a.tipo==="Exclusão";if(a.antes.excluida||(excl?(!a.depois.excluida||a.saldoDepois!==0||JSON.stringify(entradaSnapshot({...a.depois,excluida:false}))!==JSON.stringify(entradaSnapshot(a.antes))):a.depois.excluida))throw Error("Tipo de ajuste inválido.");
  if(!Number.isSafeInteger(a.expedido)||a.expedido<0||a.saldoAntes!==a.antes.volume-a.expedido||(!excl&&a.saldoDepois!==a.depois.volume-a.expedido)||a.saldoAntes<0||a.saldoDepois<0)throw Error("Saldo de ajuste inválido.");
  if(ultimos.has(a.entradaId)&&JSON.stringify(ultimos.get(a.entradaId))!==JSON.stringify(entradaSnapshot(a.antes)))throw Error("Sequência de ajustes divergente.");
  ids.add(a.id);ultimos.set(a.entradaId,entradaSnapshot(a.depois));
 }
 for(const [id,last] of ultimos)if(JSON.stringify(last)!==JSON.stringify(entradaSnapshot(entradas.get(id))))throw Error("Último ajuste diverge da entrada.");for(const e of entradas.values())if(e.excluida&&!ultimos.get(e.id)?.excluida)throw Error("Exclusão sem protocolo.");
}
function linhasAjustes(b){
 return [["Código único do ajuste","ID entrada","Data e hora","Motivo","Código anterior","Código corrigido","NF anterior","NF corrigida","Data anterior","Data corrigida","Volume anterior","Volume corrigido","Diferença de volume","Volume já expedido","Saldo anterior","Saldo corrigido","Tipo de ajuste","Diferença de saldo","Situação após ajuste"],...(b.ajustesEntradas||[]).map(a=>[a.id,a.entradaId,stamp(a.at),a.motivo,a.antes.codigo,a.depois.codigo,a.antes.nf,a.depois.nf,date(a.antes.data),date(a.depois.data),a.antes.volume,a.depois.volume,a.depois.volume-a.antes.volume,a.expedido,a.saldoAntes,a.saldoDepois,a.tipo||"Edição",a.saldoDepois-a.saldoAntes,a.depois.excluida?"Entrada excluída":"Entrada ajustada"])];
}
function drawStock(){
 const demo=state.mode==="demo";
 $("stockMode").textContent=demo?"Homologação • estoque fictício neste aparelho":"Consulta anterior. Para testar entradas e FIFO, selecione Demonstração em Ajustes.";
 $("stockForm").querySelectorAll("input,select,button").forEach(x=>x.disabled=!demo||!stockReady);
 const edited=demo&&(state.demo.entradas||[]).find(e=>e.id===editingEntradaId&&!e.excluida);
 if(!edited)editingEntradaId=null;
 $("stockFormTitle").textContent=edited?"Editar entrada":"Entrada de estoque";
 $("stockSubmit").textContent=edited?"Salvar ajuste":"Dar entrada";
 $("stockReasonWrap").classList.toggle("hidden",!edited);
 $("stockReason").required=!!edited;
 $("stockCancelEdit").classList.toggle("hidden",!edited);
 if(edited&&edited.volume-saldoEntrada(edited)>0){$("stockCategory").disabled=true;$("stockProduct").disabled=true;$("stockNF").disabled=true;}
 $("stockImport").disabled=!demo||!stockReady;
 $("stockModel").disabled=!stockReady;
 const q=$("stockSearch").value.toLowerCase(), rows=demo?estoqueAtivo(state.demo):[];
 $("stockTotal").textContent=fmt(rows.reduce((n,e)=>n+saldoEntrada(e),0));
 $("stockList").innerHTML=rows.filter(e=>[e.codigo,e.nf,sku(e.codigo)?.nome,sku(e.codigo)?.categoria].join(" ").toLowerCase().includes(q)).slice().sort((a,b)=>a.codigo.localeCompare(b.codigo)||a.data.localeCompare(b.data)||a.id.localeCompare(b.id)).map(e=>{
 const p=sku(e.codigo)||{nome:e.codigo,categoria:""};const saldo=saldoEntrada(e);
 return '<article class="order"><div class="order-head"><strong>'+esc(e.codigo)+'</strong><span class="pill '+(saldo?'':'concluido')+'">'+fmt(saldo)+' disponíveis</span></div><h3>'+esc(p.nome)+'</h3><div class="muted">'+esc(p.categoria)+' · Entrada '+esc(date(e.data))+'</div><div>NF: <strong>'+esc(e.nf)+'</strong></div><div class="metrics"><div><small>Entrada</small><b>'+fmt(e.volume)+'</b></div><div><small>Expedido</small><b>'+fmt(e.volume-saldo)+'</b></div><div><small>Saldo</small><b>'+fmt(saldo)+'</b></div></div><div class="actions"><button type="button" class="outline" data-edit-entry="'+esc(e.id)+'">Editar entrada</button><button type="button" class="danger-outline" data-delete-entry="'+esc(e.id)+'">Excluir entrada</button></div></article>'
 }).join("")||(demo&&!rows.length?'<div class="empty"><strong>SEM ESTOQUE</strong></div>':'<div class="empty">Nenhum estoque nesta seleção.</div>');
}
function drawFIFO(o){
 const prev=$("nf").value, was=$("nf").dataset.order;
 const rows=state.mode==="demo"&&o?.balance?fifo(o.codigo):[];
 $("nf").innerHTML='<option value="">Escolha a Nota Fiscal</option>'+rows.map((e,i)=>'<option value="'+esc(e.id)+'">'+(i===0?"FIFO • ":"")+esc("NF "+e.nf+" · "+date(e.data)+" · Saldo "+fmt(saldoEntrada(e)))+'</option>').join("");
 const enabled=rows.length>0&&storageOK&&stockReady;
 $("stockAddFromOrder").classList.toggle("hidden",!(state.mode==="demo"&&stockReady&&o?.balance&&!rows.length&&sku(o.codigo)));
 const active=was===o?.id&&rows.some(e=>e.id===prev)?prev:rows[0]?.id||"";
 $("nf").value=active;$("nf").dataset.order=o?.id||"";
 $("nf").disabled=!enabled;$("volume").disabled=!enabled;$("confirm").disabled=!enabled;
 if(!enabled){$("volume").value="";$("fifoMessage").textContent=o?.balance?(state.mode==="demo"?"SEM ESTOQUE. Registre uma entrada para este produto.":"Novos envios reais indisponíveis até a integração."):"";return}
 const e=rows.find(x=>x.id===active);const lim=Math.min(o.balance,saldoEntrada(e));
 $("volume").max=lim;
 if(was!==o.id||prev!==active||!$("volume").value||Number($("volume").value)>lim)$("volume").value=lim;
 $("fifoMessage").textContent=(e.id===rows[0].id?"Sugestão FIFO: ":"NF selecionada: ")+e.nf+" • "+fmt(lim)+" unidades disponíveis para o pedido.";
}
function selectNF(){const o=summary().find(x=>x.id===current),e=(state.demo.entradas||[]).find(x=>x.id===$("nf").value);if(!o||!e)return;const max=Math.min(o.balance,saldoEntrada(e));$("volume").value=max;$("volume").max=max;$("fifoMessage").textContent="NF "+e.nf+" • "+fmt(max)+" unidades disponíveis para o pedido."}
function addEntries(entries){
 if(state.mode!=="demo"||!stockReady)throw Error("Selecione Demonstração.");
 const next=structuredClone(state), existing=new Map(next.demo.entradas.filter(x=>!x.excluida).map(x=>[keyEntrada(x),x]));let added=0, skipped=0;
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
 validarAjustesBackup(state.demo);$("stockDate").value=dateToday();optionsProd();render();
 }catch(e){noticeStock(e.message,true)}
 $("stockCategory").onchange=optionsProd;$("stockProduct").onchange=()=>{$("stockCode").value=$("stockProduct").value};
 $("stockSearch").oninput=drawStock;
 for(const el of ["stockList","closedEntries"])$(el).onclick=ev=>{const btn=ev.target.closest("[data-edit-entry]"),del=ev.target.closest("[data-delete-entry]");if(del)abrirExclusaoEntrada(del.dataset.deleteEntry);else if(btn)editarEntrada(btn.dataset.editEntry)};
 $("deleteEntryCancel").onclick=()=>{$("deleteEntryDialog").close();deletingEntradaId=null};
 $("deleteEntryForm").onsubmit=ev=>{ev.preventDefault();try{const a=excluirEntrada(deletingEntradaId,$("deleteReason").value);$("deleteEntryDialog").close();deletingEntradaId=null;if(editingEntradaId===a.entradaId)cancelarEdicaoEntrada();render();noticeStock("Entrada excluída. Protocolo: "+a.id); }catch(err){$("deleteEntryError").textContent=err.message}};
 $("stockCancelEdit").onclick=()=>{cancelarEdicaoEntrada();noticeStock("Edição cancelada. Nenhum dado alterado.")};
 $("stockForm").onsubmit=e=>{e.preventDefault();try{const values={codigo:$("stockProduct").value,nf:$("stockNF").value.trim(),data:$("stockDate").value,volume:Number($("stockVolume").value)};if(editingEntradaId){const a=ajustarEntrada(editingEntradaId,values,$("stockReason").value);cancelarEdicaoEntrada();render();noticeStock("Ajuste registrado: "+a.id)}else{const result=addEntries([values]);noticeStock(result.added?"Entrada registrada.":"Entrada idêntica já existente.");$("stockNF").value="";$("stockVolume").value=""}}catch(err){noticeStock(err.message,true)}};
 $("stockModel").onclick=modelStock;$("stockImport").onclick=()=>$("stockFile").click();
 $("stockFile").onchange=async e=>{try{if(e.target.files[0]){const a=await importStock(e.target.files[0]);noticeStock(a.added+" entrada(s) registrada(s); "+a.skipped+" duplicada(s) ignorada(s).")}}catch(err){noticeStock(err.message,true)}finally{e.target.value=""}};
 $("nf").onchange=selectNF;
 $("stockAddFromOrder").onclick=prepararEntradaDoPedido;
}

// Gerador de pedidos de homologação: usa apenas estoque simulado existente.
// Não cria estoque, não altera pedido anterior nem consulta Supabase.
function saldoLivreDemo(c,b=state.demo){
 const saldo=fifo(c,b).reduce((n,e)=>n+saldoEntrada(e,b),0);
 const pendentes=summary(b).filter(o=>!o.archived&&o.codigo===c).reduce((n,o)=>n+o.balance,0);
 return Math.max(0,saldo-pendentes);
}
function simularNovoPedido(){
 if(state.mode!=="demo")return;
 if(!stockReady){$("settingsMessage").textContent="Aguarde o carregamento do cadastro.";return}
 const chosen=catalogo.map(p=>({p,livre:saldoLivreDemo(p.codigo)})).filter(x=>x.livre>0).sort((a,b)=>b.livre-a.livre||a.p.codigo.localeCompare(b.p.codigo))[0];
 if(!chosen){changeTab("estoque");noticeStock("Não há saldo livre para um novo pedido simulado. Registre uma entrada ou conclua os pedidos pendentes.",true);return}
 const {p,livre}=chosen;const id="DEMO-"+crypto.randomUUID();const next=structuredClone(state);
 next.demo.orders.push({id,data:dateToday(),categoria:p.categoria,codigo:p.codigo,descricao:p.nome,pedir:Math.min(240,livre)});
 if(!persist(next)){$("settingsMessage").textContent="Não foi possível salvar o pedido.";return}
 current=id;$("search").value="";$("filter").value="open";$("nf").value="";$("volume").value="";changeTab("pedidos");render();setMessage("Pedido simulado criado. Confira a nota sugerida e confirme o envio.");
 $("formbox").scrollIntoView({behavior:"smooth",block:"start"});
}
function prepararEntradaDoPedido(){
 if(state.mode!=="demo"||!stockReady)return;
 const o=summary().find(x=>x.id===current&&!x.archived),p=o&&sku(o.codigo);
 if(!p||!o.balance)return;
 cancelarEdicaoEntrada();changeTab("estoque");$("stockCategory").value=p.categoria;optionsProd();$("stockProduct").value=p.codigo;$("stockCode").value=p.codigo;$("stockVolume").value=o.balance;
 $("stockNF").value="";noticeStock("Informe a Nota Fiscal e confirme a entrada simulada deste produto. O pedido existente será preservado.");
 $("stockForm").scrollIntoView({behavior:"smooth",block:"start"});
}

// Entradas zeradas ficam no registro histórico, não no estoque ativo.
function estoqueAtivo(b=state.demo){return (b.entradas||[]).filter(e=>!e.excluida&&saldoEntrada(e,b)>0)}
function statusEntrada(e,b=state.demo){
 if(e.excluida)return "Entrada excluída";if(saldoEntrada(e,b)>0)return "Nota com saldo";
 return (b.entradas||[]).some(x=>!x.excluida&&x.nf===e.nf&&saldoEntrada(x,b)>0)?"Item da nota finalizado":"Nota finalizada";
}
function notaStatusNovoEnvio(e,v,b=state.demo){
 if(saldoEntrada(e,b)-v>0)return "Nota com saldo";
 return (b.entradas||[]).some(x=>x.id!==e.id&&!x.excluida&&x.nf===e.nf&&saldoEntrada(x,b)>0)?"Item da nota finalizado":"Nota finalizada";
}
function notaStatusHistorico(h,b=state.demo){
 if(!h.entradaId)return "Envio anterior sem vínculo com estoque";
 if(["Nota com saldo","Item da nota finalizado","Nota finalizada"].includes(h.notaStatus))return h.notaStatus;
 const e=(b.entradas||[]).find(x=>x.id===h.entradaId), i=b.shipments.findIndex(x=>x.id===h.id);
 if(!e||i<0)return "Vínculo não encontrado";
 const at={...b,shipments:b.shipments.slice(0,i)};
 return notaStatusNovoEnvio(e,h.volume,at);
}
// Cenário explicitamente fictício e isolado: entradas de 100 e 160, pedido de 240.
function simularPedidoDuasNotas(){
 if(state.mode!=="demo"||!stockReady)return;
 const pendentes=summary(state.demo).filter(o=>!o.archived&&o.balance>0);
 const p=catalogo.find(x=>!pendentes.some(o=>o.codigo===x.codigo)&&!fifo(x.codigo,state.demo).length);
 if(!p){changeTab("estoque");noticeStock("Não há produto sem estoque disponível para isolar a simulação de duas notas. Conclua ou utilize os pedidos existentes.",true);return}
 const next=structuredClone(state), id="DEMO-"+crypto.randomUUID();
 const code=Date.now().toString();let seq=1;while(next.demo.entradas.some(e=>e.nf===code+String(seq).padStart(4,"0")||e.nf===code+String(seq+1).padStart(4,"0")))seq+=2;
 const nf1=code+String(seq).padStart(4,"0"),nf2=code+String(seq+1).padStart(4,"0");
 const old=new Date(dateToday()+"T12:00:00");old.setDate(old.getDate()-1);const data1=old.toLocaleDateString("en-CA");
 next.demo.entradas.push({id:crypto.randomUUID(),codigo:p.codigo,nf:nf1,data:data1,volume:100},{id:crypto.randomUUID(),codigo:p.codigo,nf:nf2,data:dateToday(),volume:160});
 next.demo.orders.push({id,data:dateToday(),categoria:p.categoria,codigo:p.codigo,descricao:p.nome,pedir:240});
 if(!persist(next)){$("settingsMessage").textContent="Falha ao salvar o cenário simulado.";return}
 current=id;$("search").value="";$("filter").value="open";$("nf").value="";$("volume").value="";changeTab("pedidos");render();setMessage("Cenário fictício: pedido de 240, duas NFs de 100 e 160. A primeira será finalizada; a segunda atenderá os 140 restantes e manterá 20 em estoque.");
 $("formbox").scrollIntoView({behavior:"smooth",block:"start"});
}
