'use strict';
const el = id => document.getElementById(id);
const form = el('form');
const field = name => form.elements.namedItem(name);
const fmt = new Intl.NumberFormat('ar-EG',{maximumFractionDigits:2});
const dateFmt = new Intl.DateTimeFormat('ar-EG',{dateStyle:'medium'});
let db, rows=[], editing=null, busy=false;
function localDate(){const n=new Date();return [n.getFullYear(),n.getMonth()+1,n.getDate()].map(x=>String(x).padStart(2,'0')).join('-')}
function norm(s){return s.trim().replace(/[٠-٩۰-۹]/g,c=>{const n=c.charCodeAt(0);return String(n>=1776?n-1776:n-1632)}).replace(/٫/g,'.')}
function openDB(){return new Promise((ok,no)=>{const r=indexedDB.open('car-maintenance-local-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('maintenance',{keyPath:'id',autoIncrement:true});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);r.onblocked=()=>no(new Error('blocked'));})}
function transact(mode,fn){return new Promise((ok,no)=>{const t=db.transaction('maintenance',mode),r=fn(t.objectStore('maintenance'));t.oncomplete=()=>ok(r.result);t.onabort=()=>no(t.error||r.error);})}
function reset(){editing=null;form.reset();field('date').value=localDate();el('form-title').textContent='سجّل صيانة جديدة';el('save').textContent='حفظ الصيانة';el('cancel').hidden=true}
function edit(row){editing=row.id;for(const k of ['job','date','km','cost','shop','note'])field(k).value=row[k]??'';el('form-title').textContent='تعديل الصيانة';el('save').textContent='حفظ التعديل';el('cancel').hidden=false;field('job').focus()}
function button(txt,css,act){const b=document.createElement('button');b.type='button';b.className=css;b.textContent=txt;b.addEventListener('click',act);return b}
function p(tag,txt,css){const n=document.createElement(tag);n.textContent=txt;if(css)n.className=css;return n}
async function refresh(){rows=(await transact('readonly',s=>s.getAll())).sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);
el('count').textContent=fmt.format(rows.length);el('total').textContent=fmt.format(rows.reduce((a,b)=>a+(b.cost??0),0))+' ج.م.';el('empty').hidden=rows.length>0;el('export').disabled=!rows.length;
el('records').replaceChildren(...rows.map(row=>{const li=p('li','');const d=[dateFmt.format(new Date(row.date+'T12:00:00')),row.km==null?'':fmt.format(row.km)+' كم',row.cost==null?'التكلفة غير مسجّلة':fmt.format(row.cost)+' ج.م.',row.shop].filter(Boolean).join(' · ');const a=p('div','','row-actions');
a.append(button('تعديل','light',()=>edit(row)),button('حذف','danger',async()=>{if(!confirm('تحذف عملية الصيانة دي؟'))return;try{await transact('readwrite',s=>s.delete(row.id));if(editing===row.id)reset();await refresh();el('status').textContent='تم الحذف.'}catch{el('status').textContent='الحذف ما تمّش.'}}));li.append(p('strong',row.job),p('p',d,'details'));if(row.note)li.append(p('p',row.note,'details'));li.append(a);return li}));}
form.addEventListener('submit',async e=>{e.preventDefault();if(busy||!db)return;const job=field('job').value.trim(),km=norm(field('km').value),cost=norm(field('cost').value),date=field('date').value;
if(!job){el('status').textContent='اكتب نوع الصيانة.';return}
if((km&&!/^[0-9]{1,9}$/.test(km))||(cost&&!/^[0-9]{1,10}(\.[0-9]{1,2})?$/.test(cost))){el('status').textContent='العداد رقم صحيح والتكلفة رقم بالجنيه، بدون فواصل آلاف.';return}
const row={job,date,km:km?Number(km):null,cost:cost?Number(cost):null,shop:field('shop').value.trim(),note:field('note').value.trim()};if(editing!==null)row.id=editing;busy=true;el('save').disabled=true;try{await transact('readwrite',s=>s.put(row));reset();await refresh();el('status').textContent='اتحفظت على الجهاز ده.'}catch{el('status').textContent='الحفظ ما تمّش. اتأكد إن المتصفح يسمح بالتخزين.'}finally{busy=false;el('save').disabled=false}});
el('cancel').addEventListener('click',()=>{reset();el('status').textContent=''});
el('export').addEventListener('click',()=>{const a=document.createElement('a');const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,records:rows},null,2)],{type:'application/json'}));a.href=url;a.download='car-maintenance-'+localDate()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
reset();openDB().then(async x=>{db=x;await refresh();el('save').disabled=false}).catch(()=>{el('status').textContent='التخزين المحلي غير متاح في المتصفح ده.'});
if('serviceWorker'in navigator){const state=el('offline');const ready=()=>{if(navigator.serviceWorker.controller)state.textContent='جاهز للاستخدام بدون إنترنت'};navigator.serviceWorker.addEventListener('controllerchange',ready);navigator.serviceWorker.register('./sw.js').then(ready).catch(()=>{state.textContent='العمل بدون إنترنت غير متاح هنا'})}else el('offline').textContent='العمل بدون إنترنت غير متاح هنا';
