const cfg=window.APP_CONFIG;
const ADMIN_EMAIL=String(cfg.ADMIN_EMAIL||'').toLowerCase();
const toman=n=>new Intl.NumberFormat('fa-IR').format(n)+' تومان';
const serviceList=document.querySelector('#servicesList');
const serviceSelect=document.querySelector('#serviceSelect');
const dateInput=document.querySelector('#date');
const timeSelect=document.querySelector('#time');
const form=document.querySelector('#bookingForm');
const statusEl=document.querySelector('#status');
const bookingGate=document.querySelector('#bookingGate');

let db=null;
let slotRequest=0;
let currentUser=null;

let activeServices=Array.isArray(cfg.SERVICES)?cfg.SERVICES:[];
function renderServiceCatalog(){
  serviceList.replaceChildren();
  serviceSelect.replaceChildren();
  const placeholder=document.createElement('option');
  placeholder.value='';
  placeholder.textContent='انتخاب خدمت';
  serviceSelect.append(placeholder);

  activeServices.forEach((service,index)=>{
    const card=document.createElement('article');
    card.className='service';
    const number=document.createElement('span');
    number.className='num';
    number.textContent=String(index+1).padStart(2,'0')+' / SERVICE';
    const name=document.createElement('h3');
    name.textContent=service.name;
    const description=document.createElement('p');
    description.textContent=service.description||'';
    const price=document.createElement('strong');
    price.textContent=toman(service.price);
    const duration=document.createElement('p');
    duration.textContent='مدت تقریبی: '+(service.duration_minutes||cfg.SLOT_MINUTES)+' دقیقه';
    card.append(number,name,description,price,duration);
    serviceList.append(card);

    const option=document.createElement('option');
    option.value=service.id;
    option.textContent=service.name+' — '+toman(service.price);
    serviceSelect.append(option);
  });
  serviceSelect.value='';
}
renderServiceCatalog();

async function loadServiceCatalog(){
  if(!db)return;
  const {data,error}=await db.from('services')
    .select('id,name,description,price,duration_minutes,active,sort_order')
    .eq('active',true)
    .order('sort_order',{ascending:true})
    .order('name',{ascending:true});
  if(error){
    console.error('Service catalog could not be loaded:',error);
    const notice=document.querySelector('#servicesStatus');
    if(notice)notice.textContent='نمایش فهرست پیش‌فرض؛ برای فعال‌شدن مدیریت خدمات، migration خدمات در Supabase اجرا شود.';
    return;
  }
  activeServices=data||[];
  renderServiceCatalog();
  const notice=document.querySelector('#servicesStatus');
  if(notice)notice.textContent='';
}

if(window.jalaliDatepicker){
  window.jalaliDatepicker.startWatch({
    minDate:'today',
    persianDigits:true,
    targetValueInput:'attr',
    targetValueType:'attr',
    dayRendering(day){
      if(day.weekDay===6)return {...day,isValid:false};
      return day;
    }
  });
}

function setNavigationAuth(user){
  const navAuth=document.querySelector("#navAuth");
  const navAccount=document.querySelector("#navAccount");
  const loggedIn=!!user;
  navAuth.hidden=loggedIn;
  navAccount.hidden=!loggedIn;
}

function setBookingAccess(user){
  currentUser=user&&user.email?.toLowerCase()!==ADMIN_EMAIL?user:null;
  setNavigationAuth(currentUser);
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
  db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY,{
    auth:{storageKey:cfg.AUTH_STORAGE_KEYS.CUSTOMER}
  });
  loadServiceCatalog();
  db.auth.onAuthStateChange((event,session)=>setBookingAccess(session?.user||null));
  db.auth.getUser().then(({data,error})=>{
    if(error)console.error(error);
    setBookingAccess(data?.user||null);
  });
}else{
  setBookingAccess(null);
  statusEl.textContent='اتصال سامانه رزرو در دسترس نیست.';
}

function zonedParts(date,timeZone){
  const parts=new Intl.DateTimeFormat('en-CA',{
    timeZone,
    year:'numeric',
    month:'2-digit',
    day:'2-digit',
    hour:'2-digit',
    minute:'2-digit',
    second:'2-digit',
    hourCycle:'h23'
  }).formatToParts(date);
  return Object.fromEntries(parts
    .filter(part=>part.type!=='literal')
    .map(part=>[part.type,Number(part.value)]));
}

function tehranDate(dateString,timeString){
  const [year,month,day]=dateString.split('-').map(Number);
  const [hour,minute]=timeString.split(':').map(Number);
  const target=Date.UTC(year,month-1,day,hour,minute,0);
  let timestamp=target;

  for(let attempt=0;attempt<4;attempt++){
    const p=zonedParts(new Date(timestamp),'Asia/Tehran');
    const represented=Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second);
    const difference=target-represented;
    if(difference===0)break;
    timestamp+=difference;
  }
  return new Date(timestamp);
}

function tehranToday(){
  const p=zonedParts(new Date(),'Asia/Tehran');
  return [p.year,String(p.month).padStart(2,'0'),String(p.day).padStart(2,'0')].join('-');
}

function overlaps(start,end,booked){
  return booked.some(slot=>start<new Date(slot.ends_at)&&end>new Date(slot.starts_at));
}

async function makeSlots(){
  const requestId=++slotRequest;
  const selectedService=activeServices.find(item=>item.id===serviceSelect.value);
  const slotDuration=selectedService?.duration_minutes||cfg.SLOT_MINUTES;
  timeSelect.replaceChildren();

  if(!currentUser){
    timeSelect.innerHTML='<option value="">برای مشاهده ساعت‌ها وارد حساب شو</option>';
    return;
  }
  if(!dateInput.value){
    timeSelect.innerHTML='<option value="">ابتدا تاریخ را انتخاب کن</option>';
    return;
  }

  const weekday=new Date(dateInput.value+'T12:00:00Z').getUTCDay();
  if(cfg.CLOSED_DAYS.includes(weekday)){
    timeSelect.innerHTML='<option value="">این روز تعطیل است</option>';
    return;
  }

  let booked=[];
  if(db){
    timeSelect.innerHTML='<option value="">در حال بررسی ساعت‌های آزاد…</option>';
    const {data,error}=await db.rpc('get_booked_slots',{p_day:dateInput.value});
    if(requestId!==slotRequest)return;
    if(error){
      timeSelect.innerHTML='<option value="">دریافت ساعت‌های آزاد ممکن نشد</option>';
      statusEl.textContent='ارتباط با سامانه نوبت‌دهی برقرار نشد.';
      return;
    }
    booked=data||[];
  }

  timeSelect.replaceChildren();
  const now=new Date();
  let count=0;

  for(let minutes=cfg.OPEN_HOUR*60;minutes+slotDuration<=cfg.CLOSE_HOUR*60;minutes+=cfg.SLOT_MINUTES){
    const hour=String(Math.floor(minutes/60)).padStart(2,'0');
    const minute=String(minutes%60).padStart(2,'0');
    const value=hour+':'+minute;
    const start=tehranDate(dateInput.value,value);
    const end=new Date(start.getTime()+slotDuration*60000);

    if(dateInput.value===tehranToday()&&start<=now)continue;
    if(db&&overlaps(start,end,booked))continue;

    const option=document.createElement('option');
    option.value=value;
    option.textContent=value;
    timeSelect.append(option);
    count++;
  }

  if(!count)timeSelect.innerHTML='<option value="">برای این روز ساعت آزادی وجود ندارد</option>';
}

document.querySelector('#dateJalali').addEventListener('jdp:change',makeSlots);
serviceSelect.addEventListener('change',makeSlots);

form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!db){
    statusEl.textContent='اتصال سامانه رزرو در دسترس نیست.';
    return;
  }

  const {data:userData}=await db.auth.getUser();
  currentUser=userData.user;
  setBookingAccess(currentUser);

  if(!currentUser){
    statusEl.textContent='برای رزرو ابتدا وارد حساب کاربری‌ات شو.';
    window.location.href='account.html?next=booking';
    return;
  }

  const values=new FormData(form);
  const service=activeServices.find(item=>item.id===values.get('service'));
  const date=String(values.get('date')||'');
  const time=String(values.get('time')||'');

  if(!service||!date||!time){
    statusEl.textContent='لطفاً خدمت، تاریخ و ساعت را کامل انتخاب کن.';
    return;
  }

  const name=String(values.get('name')||'').trim();
  const phone=String(values.get('phone')||'').trim();
  if(!name||!phone){
    statusEl.textContent='نام و شماره تماس را وارد کن.';
    return;
  }

  const submitButton=form.querySelector('button[type="submit"]');
  submitButton.disabled=true;

  try{
    const {data:booked,error:availabilityError}=await db.rpc('get_booked_slots',{p_day:date});
    if(availabilityError)throw availabilityError;

    const start=tehranDate(date,time);
    const end=new Date(start.getTime()+(service.duration_minutes||cfg.SLOT_MINUTES)*60000);

    if(overlaps(start,end,booked||[])){
      statusEl.textContent='این ساعت همین الان رزرو شده؛ ساعت دیگری انتخاب کن.';
      await makeSlots();
      return;
    }

    const {error}=await db.from('appointments').insert({
      user_id:currentUser.id,
      customer_name:name,
      phone,
      service_name:service.name,
      starts_at:start.toISOString(),
      ends_at:end.toISOString(),
      note:String(values.get('note')||'').trim(),
      status:'pending'
    });

    if(error){
      if(error.code==='23P01'){
        statusEl.textContent='این ساعت توسط شخص دیگری رزرو شده؛ ساعت دیگری انتخاب کن.';
        await makeSlots();
        return;
      }
      throw error;
    }

    statusEl.textContent='درخواستت ثبت شد. وضعیت نوبت را می‌توانی در حساب کاربری‌ات ببینی.';
    await makeSlots();
  }catch(error){
    console.error(error);
    statusEl.textContent='ثبت نوبت انجام نشد. لطفاً دوباره تلاش کن.';
  }finally{
    submitButton.disabled=false;
  }
});

const menuButton=document.querySelector('#hamb');
const mainNav=document.querySelector('#nav');

function closeMobileMenu(){
  mainNav.classList.remove('open');
  menuButton.setAttribute('aria-expanded','false');
  menuButton.setAttribute('aria-label','باز کردن منو');
}
menuButton.addEventListener('click',()=>{
  const isOpen=mainNav.classList.toggle('open');
  menuButton.setAttribute('aria-expanded',String(isOpen));
  menuButton.setAttribute('aria-label',isOpen?'بستن منو':'باز کردن منو');
});
mainNav.querySelectorAll('a').forEach(link=>link.addEventListener('click',closeMobileMenu));
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeMobileMenu();});
document.addEventListener('click',event=>{
  if(mainNav.classList.contains('open')&&!mainNav.contains(event.target)&&!menuButton.contains(event.target))closeMobileMenu();
});

const revealTargets=document.querySelectorAll(
  '.hero-copy,.hero-visual,.about > *,#services .section-head,.service,#gallery .section-head,.portrait-card,.portrait-note,.booking > *, .closing > *'
);
revealTargets.forEach((element,index)=>{
  element.classList.add('reveal');
  if(element.matches('.service,.portrait-card'))element.style.setProperty('--reveal-delay',Math.min(index%4,3)*90+'ms');
});
let revealObserver=null;
const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const revealFallback=()=>revealTargets.forEach(element=>element.classList.add('is-visible'));

if(!reduceMotion&&'IntersectionObserver' in window){
  try{
    revealObserver=new IntersectionObserver((entries,observer)=>{
      entries.forEach(entry=>{
        if(entry.isIntersecting||entry.intersectionRatio>0){
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },{threshold:0,rootMargin:'0px 0px -8% 0px'});
    revealTargets.forEach(element=>revealObserver.observe(element));
    document.documentElement.classList.add('verno-reveal-ready');
    window.setTimeout(revealFallback,2200);
  }catch(error){
    revealObserver=null;
    revealFallback();
  }
}else{
  revealFallback();
}
const servicesRevealObserver=new MutationObserver(records=>{
  records.forEach(record=>{
    record.addedNodes.forEach(node=>{
      if(node.nodeType!==1)return;
      const cards=node.matches('.service')?[node]:[...node.querySelectorAll('.service')];
      cards.forEach((card,index)=>{
        card.classList.add('reveal');
        card.style.setProperty('--reveal-delay',Math.min(index,3)*90+'ms');
        if(revealObserver){revealObserver.observe(card);window.setTimeout(()=>card.classList.add('is-visible'),2200);}
        else card.classList.add('is-visible');
      });
    });
  });
});
servicesRevealObserver.observe(serviceList,{childList:true,subtree:true});

const lightbox=document.querySelector('#lightbox');
const lightboxImage=document.querySelector('#lightboxImage');
const lightboxCaption=document.querySelector('#lightboxCaption');
const lightboxCount=document.querySelector('#lightboxCount');
const galleryPhotos=[
  {src:'assets/matin-portrait-1.webp',alt:'پرتره سیاه‌وسفید متین صحرایی',caption:'MATIN SAHRAEI — THE BARBER'},
  {src:'assets/matin-portrait-2.webp',alt:'پرتره دوم سیاه‌وسفید متین صحرایی',caption:'MATIN SAHRAEI — PERSONAL STYLE'}
];
let activePhoto=0;
let lastLightboxTrigger=null;
function showLightboxPhoto(index){
  activePhoto=(index+galleryPhotos.length)%galleryPhotos.length;
  const photo=galleryPhotos[activePhoto];
  lightboxImage.src=photo.src;
  lightboxImage.alt=photo.alt;
  lightboxCaption.textContent=photo.caption;
  lightboxCount.textContent=String(activePhoto+1).padStart(2,'0')+' / '+String(galleryPhotos.length).padStart(2,'0');
}
function openLightbox(index,trigger){
  lastLightboxTrigger=trigger;
  showLightboxPhoto(index);
  lightbox.classList.add('is-open');
  lightbox.setAttribute('aria-hidden','false');
  document.body.classList.add('lightbox-open');
  lightbox.querySelector('.lightbox-close').focus();
}
function closeLightbox(){
  lightbox.classList.remove('is-open');
  lightbox.setAttribute('aria-hidden','true');
  document.body.classList.remove('lightbox-open');
  lightboxImage.removeAttribute('src');
  if(lastLightboxTrigger)lastLightboxTrigger.focus();
}
document.querySelectorAll('[data-lightbox]').forEach(button=>{
  button.addEventListener('click',()=>openLightbox(Number(button.dataset.lightbox),button));
});
lightbox.querySelector('.lightbox-close').addEventListener('click',closeLightbox);
lightbox.querySelector('.lightbox-prev').addEventListener('click',()=>showLightboxPhoto(activePhoto-1));
lightbox.querySelector('.lightbox-next').addEventListener('click',()=>showLightboxPhoto(activePhoto+1));
lightbox.addEventListener('click',event=>{if(event.target===lightbox)closeLightbox();});
document.addEventListener('keydown',event=>{
  if(!lightbox.classList.contains('is-open'))return;
  if(event.key==='Escape')closeLightbox();
  if(event.key==='ArrowLeft')showLightboxPhoto(activePhoto+1);
  if(event.key==='ArrowRight')showLightboxPhoto(activePhoto-1);
});
