'use strict';
const el = id => document.getElementById(id);
const form = el('form');
const field = name => form.elements.namedItem(name);
const fmt = new Intl.NumberFormat('ar-EG',{maximumFractionDigits:2});
const dateFmt = new Intl.DateTimeFormat('ar-EG',{dateStyle:'medium'});
let db, rows=[], allRows=[], cars=[], activeCar=0, editing=null, busy=false;
try{const saved=Number(localStorage.getItem('car-maintenance-active-v2'));if(Number.isSafeInteger(saved)&&saved>0)activeCar=saved}catch{}
const views=['home','cars','more'];
const nav=document.querySelector('.bottom-nav'),dockPath=el('dock-path');
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let dockX=null,dockFrame=0;
function drawDock(x){const w=nav.clientWidth,h=nav.clientHeight;if(!w||!h)return;dockPath.setAttribute('d',`M0 0 H${x-54} C${x-39} 0 ${x-35} 5 ${x-28} 16 C${x-21} 31 ${x-12} 36 ${x} 36 C${x+12} 36 ${x+21} 31 ${x+28} 16 C${x+35} 5 ${x+39} 0 ${x+54} 0 H${w} V${h} H0Z`)}
function moveDock(animate=true){const a=nav.querySelector('[aria-current="page"]').getBoundingClientRect(),outer=nav.getBoundingClientRect();const goal=a.left+a.width/2-outer.left;const from=dockX??goal;cancelAnimationFrame(dockFrame);
if(!animate||reducedMotion.matches||Math.abs(from-goal)<1){dockX=goal;drawDock(goal);return}
let start;function tick(now){start??=now;const t=Math.min(1,(now-start)/300);dockX=from+(goal-from)*(1-Math.pow(1-t,3));drawDock(dockX);if(t<1)dockFrame=requestAnimationFrame(tick)}dockFrame=requestAnimationFrame(tick)}
window.addEventListener('resize',()=>moveDock(false));
function renderView(){const dest=location.hash.slice(1),view=views.includes(dest)?dest:'home';for(const k of views){el('view-'+k).hidden=k!==view;const link=document.querySelector('[data-view="'+k+'"]');if(k===view)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current')}moveDock();window.scrollTo(0,0)}
window.addEventListener('hashchange',renderView);renderView();
function localDate(){const n=new Date();return [n.getFullYear(),n.getMonth()+1,n.getDate()].map(x=>String(x).padStart(2,'0')).join('-')}
function norm(s){return s.trim().replace(/[٠-٩۰-۹]/g,c=>{const n=c.charCodeAt(0);return String(n>=1776?n-1776:n-1632)}).replace(/٫/g,'.')}
function openDB(){return new Promise((ok,no)=>{const r=indexedDB.open('car-maintenance-local-v1',2);r.onupgradeneeded=()=>{const s=r.result.objectStoreNames;if(!s.contains('maintenance'))r.result.createObjectStore('maintenance',{keyPath:'id',autoIncrement:true});if(!s.contains('cars'))r.result.createObjectStore('cars',{keyPath:'id',autoIncrement:true});};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);r.onblocked=()=>no(new Error('blocked'));})}
function transact(mode,fn,store='maintenance'){return new Promise((ok,no)=>{const t=db.transaction(store,mode),r=fn(t.objectStore(store));t.oncomplete=()=>ok(r.result);t.onabort=()=>no(t.error||r.error);})}
function reset(){editing=null;form.reset();field('date').value=localDate();el('form-title').textContent='سجّل صيانة جديدة';el('save').textContent='حفظ الصيانة';el('cancel').hidden=true}
function edit(row){editing=row.id;for(const k of ['job','date','km','cost','shop','note'])field(k).value=row[k]??'';el('form-title').textContent='تعديل الصيانة';el('save').textContent='حفظ التعديل';el('cancel').hidden=false;field('job').focus()}
function button(txt,css,act){const b=document.createElement('button');b.type='button';b.className=css;b.textContent=txt;b.addEventListener('click',act);return b}
function p(tag,txt,css){const n=document.createElement(tag);n.textContent=txt;if(css)n.className=css;return n}
function renderCars(){const a=[{id:0,name:'العربية الأولى'},...cars];el('car-list').replaceChildren(...a.map(car=>{const li=p('li','');li.append(p('strong',car.name));if(car.id===activeCar)li.append(p('small','محددة حاليًا'));else li.append(button('اختيار','light',async()=>{if(busy)return;activeCar=car.id;try{localStorage.setItem('car-maintenance-active-v2',String(activeCar))}catch{}reset();el('status').textContent='';await refresh();location.hash='home'}));return li}));el('active-car').textContent='العربية الحالية: '+a.find(c=>c.id===activeCar).name}
async function refresh(){allRows=(await transact('readonly',s=>s.getAll())).sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);rows=allRows.filter(row=>(row.carId??0)===activeCar);renderCars();
el('count').textContent=fmt.format(rows.length);el('total').textContent=fmt.format(rows.reduce((a,b)=>a+(b.cost??0),0))+' ج.م.';el('empty').hidden=rows.length>0;el('export').disabled=!allRows.length&&!cars.length;
el('records').replaceChildren(...rows.map(row=>{const li=p('li','');const d=[dateFmt.format(new Date(row.date+'T12:00:00')),row.km==null?'':fmt.format(row.km)+' كم',row.cost==null?'التكلفة غير مسجّلة':fmt.format(row.cost)+' ج.م.',row.shop].filter(Boolean).join(' · ');const a=p('div','','row-actions');
a.append(button('تعديل','light',()=>edit(row)),button('حذف','danger',async()=>{if(!confirm('تحذف عملية الصيانة دي؟'))return;try{await transact('readwrite',s=>s.delete(row.id));if(editing===row.id)reset();await refresh();el('status').textContent='تم الحذف.'}catch{el('status').textContent='الحذف ما تمّش.'}}));li.append(p('strong',row.job),p('p',d,'details'));if(row.note)li.append(p('p',row.note,'details'));li.append(a);return li}));}
form.addEventListener('submit',async e=>{e.preventDefault();if(busy||!db)return;const job=field('job').value.trim(),km=norm(field('km').value),cost=norm(field('cost').value),date=field('date').value;
if(!job){el('status').textContent='اكتب نوع الصيانة.';return}
if((km&&!/^[0-9]{1,9}$/.test(km))||(cost&&!/^[0-9]{1,10}(\.[0-9]{1,2})?$/.test(cost))){el('status').textContent='العداد رقم صحيح والتكلفة رقم بالجنيه، بدون فواصل آلاف.';return}
const row={job,date,carId:activeCar,km:km?Number(km):null,cost:cost?Number(cost):null,shop:field('shop').value.trim(),note:field('note').value.trim()};if(editing!==null)row.id=editing;busy=true;el('save').disabled=true;try{await transact('readwrite',s=>s.put(row));reset();await refresh();el('status').textContent='اتحفظت على الجهاز ده.'}catch{el('status').textContent='الحفظ ما تمّش. اتأكد إن المتصفح يسمح بالتخزين.'}finally{busy=false;el('save').disabled=false}});
el('cancel').addEventListener('click',()=>{reset();el('status').textContent=''});
el('export').addEventListener('click',()=>{const a=document.createElement('a');const url=URL.createObjectURL(new Blob([JSON.stringify({version:2,cars:[{id:0,name:'العربية الأولى'},...cars],records:allRows},null,2)],{type:'application/json'}));a.href=url;a.download='car-maintenance-'+localDate()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
el('car-form').addEventListener('submit',async e=>{e.preventDefault();if(!db||busy)return;const name=el('car-name').value.trim();if(!name){el('car-status').textContent='اكتب اسم العربية.';return}if(name==='العربية الأولى'||cars.some(c=>c.name===name)){el('car-status').textContent='الاسم ده موجود بالفعل.';return}
busy=true;el('car-add').disabled=true;try{const id=await transact('readwrite',s=>s.add({name}),'cars');cars.push({id,name});el('car-form').reset();renderCars();el('export').disabled=false;el('car-status').textContent='تمت إضافة العربية. اختارها عشان تبدأ تسجل صيانتها.'}catch{el('car-status').textContent='العربية ما اتحفظتش.'}finally{busy=false;el('car-add').disabled=false}});
reset();openDB().then(async x=>{db=x;cars=await transact('readonly',s=>s.getAll(),'cars');if(activeCar&&!cars.some(c=>c.id===activeCar))activeCar=0;await refresh();el('save').disabled=false;el('car-add').disabled=false}).catch(()=>{el('status').textContent='التخزين المحلي غير متاح في المتصفح ده.';el('car-status').textContent=el('status').textContent;});
if('serviceWorker'in navigator){const state=el('offline');const ready=()=>{if(navigator.serviceWorker.controller)state.textContent='جاهز للاستخدام بدون إنترنت'};navigator.serviceWorker.addEventListener('controllerchange',ready);navigator.serviceWorker.register('./sw.js').then(ready).catch(()=>{state.textContent='العمل بدون إنترنت غير متاح هنا'})}else el('offline').textContent='العمل بدون إنترنت غير متاح هنا';

const installButton=el('install'),installHelp=el('install-help');
let installPrompt=null,alreadyInstalled=matchMedia('(display-mode:standalone)').matches||navigator.standalone===true;
function hideInstallHelp(){installHelp.hidden=true;installButton.setAttribute('aria-expanded','false')}
function setInstalled(){alreadyInstalled=true;installPrompt=null;installButton.hidden=true;hideInstallHelp()}
function explainInstall(){
 const android=/Android/i.test(navigator.userAgent);
 installHelp.textContent=android?'لو فاتح الصفحة من جوّه تطبيق تاني، افتحها في Chrome. من قائمة ⋮ اختار «إضافة إلى الشاشة الرئيسية» ثم «تثبيت» لو ظهر.':'من قائمة المتصفح، اختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية» لو الخيار متاح.';
 installHelp.hidden=false;installButton.setAttribute('aria-expanded','true');
}
if(alreadyInstalled)setInstalled();
window.addEventListener('beforeinstallprompt',event=>{if(alreadyInstalled)return;event.preventDefault();installPrompt=event;hideInstallHelp()});
window.addEventListener('appinstalled',setInstalled);
installButton.addEventListener('click',async()=>{
 if(alreadyInstalled)return;
 if(!installPrompt){if(installHelp.hidden)explainInstall();else hideInstallHelp();return;}
 const prompt=installPrompt;installPrompt=null;hideInstallHelp();installButton.disabled=true;
 try{await prompt.prompt();const choice=await prompt.userChoice;if(choice.outcome==='accepted')setInstalled()}catch{explainInstall()}finally{installButton.disabled=false}
});
