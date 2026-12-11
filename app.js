const cfg=window.APP_CONFIG;
const toman=n=>new Intl.NumberFormat('fa-IR').format(n)+' تومان';
const serviceList=document.querySelector('#servicesList'),serviceSelect=document.querySelector('#serviceSelect');
const dateInput=document.querySelector('#date'),timeSelect=document.querySelector('#time');
const form=document.querySelector('#bookingForm'),statusEl=document.querySelector('#status');
let db=null,slotRequest=0,currentUser=null;
serviceList.innerHTML=cfg.SERVICES.map((s,i)=>`<article class="service"><span class="num">0${i+1} / SERVICE</span><h3>${s.name}</h3><p>${s.description}</p><strong>${toman(s.price)}</strong><p>مدت تقریبی: ${cfg.SLOT_MINUTES} دقیقه</p></article>`).join('');
serviceSelect.innerHTML='<option value="">انتخاب خدمت</option>'+cfg.SERVICES.map(s=>`<option value="${s.id}">${s.name} — ${toman(s.price)}</option>`).join('');
const bookingGate=document.querySelector('#bookingGate');
function setBookingAccess(user){
 currentUser=user||null;
 const allowed=!!currentUser;
 form.hidden=!allowed;
 bookingGate.hidden=allowed;
 if(allowed){
  const meta=currentUser.user_metadata||{};
  form.elements.name.value=meta.full_name||form.elements.name.value||'';
  form.elements.phone.value=meta.phone||form.elements.phone.value||'';
  statusEl.textContent='وارد حساب هستی؛ درخواست رزرو به حساب خودت متصل می‌شود.';
 }else{
  form.reset();
  statusEl.textContent='برای رزرو نوبت ابتدا وارد حساب کاربری‌ات شو.';
  timeSelect.innerHTML='<option value="">پس از ورود، تاریخ را انتخاب کن</option>';
 }
}
if(window.supabase&&cfg.SUPABASE_URL&&cfg.SUPABASE_ANON_KEY){
 db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
 db.auth.onAuthStateChange((event,session)=>setBookingAccess(session?.user||null));
 db.auth.getUser().then(({data,error})=>{if(error)console.error(error);setBookingAccess(data?.user||null);});
}else{
 setBookingAccess(null);
 statusEl.textContent='اتصال سامانه رزرو در دسترس نیست.';
}
const localToday=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);};
// The visible Jalali picker enforces the minimum date; #date stores the Gregorian ISO date.
function overlaps(start,end,booked){return booked.some(b=>start<new Date(b.ends_at)&&end>new Date(b.starts_at));}
async function makeSlots(){
 const requestId=++slotRequest;timeSelect.innerHTML='';
 if(!currentUser){timeSelect.innerHTML='<option value="">برای مشاهده ساعت‌ها وارد حساب شو</option>';return;}
 if(!dateInput.value){timeSelect.innerHTML='<option value="">ابتدا تاریخ را انتخاب کن</option>';return;}
 const day=new Date(dateInput.value+'T12:00:00');
 if(cfg.CLOSED_DAYS.includes(day.getDay())){timeSelect.innerHTML='<option value="">این روز تعطیل است</option>';return;}
 let booked=[];
 if(db){
  timeSelect.innerHTML='<option value="">در حال بررسی ساعت‌های آزاد…</option>';
  const {data,error}=await db.rpc('get_booked_slots',{p_day:dateInput.value});
  if(requestId!==slotRequest)return;
  if(error){timeSelect.innerHTML='<option value="">دریافت ساعت‌های آزاد ممکن نشد</option>';statusEl.textContent='ارتباط با سامانه نوبت‌دهی برقرار نشد.';return;}
  booked=data||[];
 }
 timeSelect.innerHTML='';const now=new Date();let count=0;
 for(let m=cfg.OPEN_HOUR*60;m+cfg.SLOT_MINUTES<=cfg.CLOSE_HOUR*60;m+=cfg.SLOT_MINUTES){
  const h=String(Math.floor(m/60)).padStart(2,'0'),mm=String(m%60).padStart(2,'0'),value=`${h}:${mm}`;
  const start=new Date(`${dateInput.value}T${value}:00`),end=new Date(start.getTime()+cfg.SLOT_MINUTES*60000);
  if(dateInput.value===localToday()&&start<=now)continue;
  if(db&&overlaps(start,end,booked))continue;
  const option=document.createElement('option');option.value=value;option.textContent=value;timeSelect.append(option);count++;
 }
 if(!count)timeSelect.innerHTML='<option value="">برای این روز ساعت آزادی وجود ندارد</option>';
}
document.querySelector('#dateJalali').addEventListener('jdp:change',makeSlots);
form.addEventListener('submit',async e=>{
 e.preventDefault();
 if(!db){statusEl.textContent='اتصال سامانه رزرو در دسترس نیست.';return;}
 const {data:userData}=await db.auth.getUser();currentUser=userData.user;
 setBookingAccess(currentUser);
 if(!currentUser){statusEl.textContent='برای رزرو ابتدا وارد حساب کاربری‌ات شو.';window.location.href='account.html?next=booking';return;}
 const f=new FormData(form),service=cfg.SERVICES.find(x=>x.id===f.get('service'));
 if(!service||!f.get('date')||!f.get('time')){statusEl.textContent='لطفاً خدمت، تاریخ و ساعت را کامل انتخاب کن.';return;}
 const name=String(f.get('name')||'').trim(),phone=String(f.get('phone')||'').trim();
 if(!name||!phone){statusEl.textContent='نام و شماره تماس را وارد کن.';return;}
 const submit=form.querySelector('button[type="submit"]');submit.disabled=true;
 try{
  const {data:booked,error:availabilityError}=await db.rpc('get_booked_slots',{p_day:f.get('date')});
  if(availabilityError)throw availabilityError;
  const start=new Date(`${f.get('date')}T${f.get('time')}:00`),end=new Date(start.getTime()+cfg.SLOT_MINUTES*60000);
  if(overlaps(start,end,booked||[])){statusEl.textContent='این ساعت همین الان رزرو شده؛ ساعت دیگری انتخاب کن.';await makeSlots();return;}
  const {error}=await db.from('appointments').insert({user_id:currentUser.id,customer_name:name,phone,service_name:service.name,starts_at:start.toISOString(),ends_at:end.toISOString(),note:String(f.get('note')||'').trim(),status:'pending'});
  if(error){if(error.code==='23P01'){statusEl.textContent='این ساعت توسط شخص دیگری رزرو شده؛ ساعت دیگری انتخاب کن.';await makeSlots();return;}throw error;}
  statusEl.textContent='درخواستت ثبت شد. وضعیت نوبت را می‌توانی در حساب کاربری‌ات ببینی.';
  await makeSlots();
 }catch(err){console.error(err);statusEl.textContent='ثبت نوبت انجام نشد. لطفاً دوباره تلاش کن.';}
 finally{submit.disabled=false;}
});
document.querySelector('#hamb').addEventListener('click',()=>{const nav=document.querySelector('#nav');nav.classList.toggle('open');document.querySelector('#hamb').setAttribute('aria-expanded',nav.classList.contains('open'));});
document.querySelectorAll('#nav a').forEach(a=>a.addEventListener('click',()=>document.querySelector('#nav').classList.remove('open')));
