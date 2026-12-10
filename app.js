const cfg = window.APP_CONFIG;
const toman = n => new Intl.NumberFormat('fa-IR').format(n) + ' تومان';
const serviceList = document.querySelector('#servicesList');
const serviceSelect = document.querySelector('#serviceSelect');
serviceList.innerHTML = cfg.SERVICES.map((s,i)=>`<article class="service"><span class="num">0${i+1} / SERVICE</span><h3>${s.name}</h3><p>${s.description}</p><strong>${toman(s.price)}</strong><p>مدت تقریبی: ${cfg.SLOT_MINUTES} دقیقه</p></article>`).join('');
serviceSelect.innerHTML = '<option value="">انتخاب خدمت</option>' + cfg.SERVICES.map(s=>`<option value="${s.id}">${s.name} — ${toman(s.price)}</option>`).join('');
const dateInput = document.querySelector('#date');
const timeSelect = document.querySelector('#time');
const today = new Date();
dateInput.min = new Date(today.getTime()-today.getTimezoneOffset()*60000).toISOString().slice(0,10);
function makeSlots(){
  timeSelect.innerHTML=''; const d = new Date(dateInput.value+'T12:00:00');
  if(!dateInput.value){timeSelect.innerHTML='<option value="">ابتدا تاریخ را انتخاب کن</option>';return;}
  if(cfg.CLOSED_DAYS.includes(d.getDay())){timeSelect.innerHTML='<option value="">این روز تعطیل است</option>';return;}
  const now = new Date(); let count=0;
  for(let m=cfg.OPEN_HOUR*60;m+cfg.SLOT_MINUTES<=cfg.CLOSE_HOUR*60;m+=cfg.SLOT_MINUTES){
    const h=String(Math.floor(m/60)).padStart(2,'0'), mm=String(m%60).padStart(2,'0');
    if(dateInput.value===new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10) && m<=now.getHours()*60+now.getMinutes()) continue;
    const o=document.createElement('option');o.value=`${h}:${mm}`;o.textContent=`${h}:${mm}`;timeSelect.append(o);count++;
  }
  if(!count)timeSelect.innerHTML='<option value="">ساعت آزادی باقی نمانده</option>';
}
dateInput.addEventListener('change',makeSlots);
document.querySelector('#bookingForm').addEventListener('submit',async e=>{
 e.preventDefault(); const f=new FormData(e.currentTarget); const s=cfg.SERVICES.find(x=>x.id===f.get('service'));
 const payload={name:f.get('name'),phone:f.get('phone'),service:s?.name,date:f.get('date'),time:f.get('time'),note:f.get('note')};
 const status=document.querySelector('#status');
 if(!s){status.textContent='لطفاً خدمت موردنظر را انتخاب کن.';return;}
 if(window.supabase && cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY){
   try{const client=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);const start=new Date(`${payload.date}T${payload.time}:00`);const end=new Date(start.getTime()+cfg.SLOT_MINUTES*60000);const {error}=await client.from('appointments').insert({customer_name:payload.name,phone:payload.phone,service_name:payload.service,starts_at:start.toISOString(),ends_at:end.toISOString(),note:payload.note,status:'pending'});if(error)throw error;status.textContent='درخواستت ثبت شد. پس از بررسی، برای تأیید نهایی باهات تماس می‌گیریم.';e.currentTarget.reset();makeSlots();return;}catch(err){status.textContent='ثبت آنلاین انجام نشد؛ از راه واتساپ درخواستت را ارسال کن.';}
 }
 const msg=`درخواست نوبت آرایشگاه متین صحرایی%0Aنام: ${encodeURIComponent(payload.name)}%0Aتلفن: ${encodeURIComponent(payload.phone)}%0Aخدمت: ${encodeURIComponent(payload.service)}%0Aتاریخ: ${payload.date}%0Aساعت: ${payload.time}%0Aتوضیحات: ${encodeURIComponent(payload.note||'ندارد')}`;
 window.open(`https://wa.me/${cfg.WHATSAPP_NUMBER}?text=${msg}`,'_blank');
});
document.querySelector('#hamb').addEventListener('click',()=>{const n=document.querySelector('#nav');n.classList.toggle('open');document.querySelector('#hamb').setAttribute('aria-expanded',n.classList.contains('open'));});
document.querySelectorAll('#nav a').forEach(a=>a.addEventListener('click',()=>document.querySelector('#nav').classList.remove('open')));