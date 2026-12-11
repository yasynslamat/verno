const config=window.APP_CONFIG;
const ADMIN_EMAIL='matisahray@gmail.com';
const $=selector=>document.querySelector(selector);
let db=null;
let appointments=[];
let activeFilter='all';
let isLoading=false;

const statusLabels={
  pending:'در انتظار تأیید',
  confirmed:'تأیید شده',
  cancelled:'لغو شده'
};

if(config?.SUPABASE_URL&&config?.SUPABASE_ANON_KEY&&window.supabase){
  db=window.supabase.createClient(config.SUPABASE_URL,config.SUPABASE_ANON_KEY);
}else{
  $('#loginStatus').textContent='تنظیمات اتصال به سامانه کامل نیست.';
}

function isAdmin(user){
  return user?.email?.toLowerCase()===ADMIN_EMAIL;
}

function setFeedback(selector,message,type=''){
  const element=$(selector);
  element.textContent=message;
  element.dataset.state=type;
}

function tehranDateKey(value){
  const parts=new Intl.DateTimeFormat('en-CA',{
    timeZone:'Asia/Tehran',
    year:'numeric',
    month:'2-digit',
    day:'2-digit'
  }).formatToParts(value);
  const values=Object.fromEntries(parts.filter(part=>part.type!=='literal').map(part=>[part.type,part.value]));
  return values.year+'-'+values.month+'-'+values.day;
}

function formatAppointmentDate(value){
  const date=new Date(value);
  if(Number.isNaN(date.getTime()))return 'تاریخ نامشخص';
  return new Intl.DateTimeFormat('fa-IR',{
    weekday:'long',
    day:'numeric',
    month:'long',
    year:'numeric',
    timeZone:'Asia/Tehran'
  }).format(date);
}

function formatAppointmentTime(value){
  const date=new Date(value);
  if(Number.isNaN(date.getTime()))return '--:--';
  return new Intl.DateTimeFormat('fa-IR',{
    hour:'2-digit',
    minute:'2-digit',
    hour12:false,
    timeZone:'Asia/Tehran'
  }).format(date);
}

function toEnglishDigits(value){
  return String(value??'').replace(/[۰-۹٠-٩]/g,digit=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)>=0
    ?String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))
    :String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
}

function updateStats(){
  const today=tehranDateKey(new Date());
  const count={
    all:appointments.length,
    today:appointments.filter(item=>tehranDateKey(new Date(item.starts_at))===today).length,
    pending:appointments.filter(item=>item.status==='pending').length,
    confirmed:appointments.filter(item=>item.status==='confirmed').length
  };
  $('#countAll').textContent=new Intl.NumberFormat('fa-IR').format(count.all);
  $('#countToday').textContent=new Intl.NumberFormat('fa-IR').format(count.today);
  $('#countPending').textContent=new Intl.NumberFormat('fa-IR').format(count.pending);
  $('#countConfirmed').textContent=new Intl.NumberFormat('fa-IR').format(count.confirmed);
  $('#appointmentsTotal').textContent=new Intl.NumberFormat('fa-IR').format(count.all)+' درخواست';
}

function createDetail(label,value){
  const detail=document.createElement('div');
  detail.className='admin-detail';
  const key=document.createElement('small');
  key.textContent=label;
  const content=document.createElement('span');
  content.textContent=value;
  detail.append(key,content);
  return detail;
}

function createAction(label,nextStatus,appointmentId,style){
  const button=document.createElement('button');
  button.type='button';
  button.className='admin-action '+style;
  button.textContent=label;
  button.addEventListener('click',()=>updateAppointmentStatus(appointmentId,nextStatus,button));
  return button;
}

function createAppointmentCard(appointment){
  const card=document.createElement('article');
  const status=appointment.status||'unknown';
  card.className='admin-appointment-card status-'+status;

  const header=document.createElement('div');
  header.className='admin-card-header';
  const customer=document.createElement('div');
  customer.className='admin-customer';
  const name=document.createElement('h3');
  name.textContent=appointment.customer_name||'مشتری بدون نام';
  const service=document.createElement('span');
  service.textContent=appointment.service_name||'خدمت نامشخص';
  customer.append(name,service);

  const badge=document.createElement('span');
  badge.className='admin-status-badge status-'+status;
  badge.textContent=statusLabels[status]||'وضعیت نامشخص';
  header.append(customer,badge);

  const details=document.createElement('div');
  details.className='admin-card-details';
  details.append(
    createDetail('تاریخ',formatAppointmentDate(appointment.starts_at)),
    createDetail('ساعت',formatAppointmentTime(appointment.starts_at)),
    createDetail('شماره تماس',appointment.phone||'ثبت نشده')
  );
  if(appointment.note){
    details.append(createDetail('توضیحات',appointment.note));
  }

  const footer=document.createElement('div');
  footer.className='admin-card-footer';
  const id=document.createElement('small');
  id.textContent='شناسه: '+String(appointment.id??'—');
  footer.append(id);

  const actions=document.createElement('div');
  actions.className='admin-card-actions';
  if(status==='pending'){
    actions.append(
      createAction('تأیید نوبت','confirmed',appointment.id,'is-confirm'),
      createAction('لغو درخواست','cancelled',appointment.id,'is-cancel')
    );
  }else if(status==='confirmed'){
    actions.append(createAction('لغو نوبت','cancelled',appointment.id,'is-cancel'));
  }else if(status==='cancelled'){
    actions.append(createAction('بازگردانی به انتظار','pending',appointment.id,'is-neutral'));
  }
  footer.append(actions);
  card.append(header,details,footer);
  return card;
}

function normalizeSearch(value){
  return toEnglishDigits(value).toLowerCase().replace(/\s+/g,' ').trim();
}

function renderAppointments(){
  const container=$('#appointments');
  const query=normalizeSearch($('#appointmentSearch').value);
  const filtered=appointments.filter(item=>{
    const matchesStatus=activeFilter==='all'||item.status===activeFilter;
    const searchable=normalizeSearch([item.customer_name,item.phone,item.service_name].join(' '));
    return matchesStatus&&(!query||searchable.includes(query));
  }).sort((a,b)=>new Date(a.starts_at)-new Date(b.starts_at));

  container.replaceChildren();
  if(!filtered.length){
    const empty=document.createElement('div');
    empty.className='admin-empty';
    const title=document.createElement('strong');
    title.textContent=appointments.length?'موردی با این مشخصات پیدا نشد':'هنوز درخواستی ثبت نشده است';
    const copy=document.createElement('p');
    copy.textContent=appointments.length
      ?'عبارت جست‌وجو یا فیلتر وضعیت را تغییر بده.'
      :'به‌محض ثبت نوبت جدید، اطلاعات آن اینجا نمایش داده می‌شود.';
    empty.append(title,copy);
    container.append(empty);
    return;
  }

  const fragment=document.createDocumentFragment();
  filtered.forEach(item=>fragment.append(createAppointmentCard(item)));
  container.append(fragment);
}

async function loadAppointments(){
  if(!db||isLoading)return;
  isLoading=true;
  $('#refresh').disabled=true;
  setFeedback('#adminStatus','در حال دریافت نوبت‌ها…');
  try{
    const {data,error}=await db.from('appointments')
      .select('id,customer_name,phone,service_name,starts_at,ends_at,status,note')
      .order('starts_at',{ascending:true});
    if(error)throw error;
    appointments=data||[];
    updateStats();
    renderAppointments();
    $('#lastUpdated').textContent='آخرین بروزرسانی: '+new Intl.DateTimeFormat('fa-IR',{
      hour:'2-digit',minute:'2-digit',timeZone:'Asia/Tehran'
    }).format(new Date());
    setFeedback('#adminStatus',new Intl.NumberFormat('fa-IR').format(appointments.length)+' نوبت دریافت شد.','success');
  }catch(error){
    setFeedback('#adminStatus','دریافت نوبت‌ها ممکن نشد. لطفاً دوباره تلاش کن.','error');
  }finally{
    isLoading=false;
    $('#refresh').disabled=false;
  }
}

async function updateAppointmentStatus(appointmentId,status,button){
  if(!db||button.disabled)return;
  const originalText=button.textContent;
  button.disabled=true;
  button.textContent='در حال ثبت…';
  try{
    const {error}=await db.from('appointments')
      .update({status})
      .eq('id',appointmentId);
    if(error)throw error;
    await loadAppointments();
  }catch(error){
    setFeedback('#adminStatus','تغییر وضعیت انجام نشد. دسترسی دیتابیس را بررسی کن.','error');
    button.disabled=false;
    button.textContent=originalText;
  }
}

async function showDashboard(user){
  if(!isAdmin(user)){
    await db.auth.signOut();
    setFeedback('#loginStatus','این حساب اجازه ورود به پنل مدیریت را ندارد.','error');
    return;
  }
  $('#loginBox').classList.add('hidden');
  $('#dashboard').classList.remove('hidden');
  await loadAppointments();
}

$('#loginForm').addEventListener('submit',async event=>{
  event.preventDefault();
  if(!db)return;
  const button=$('#login');
  button.disabled=true;
  setFeedback('#loginStatus','در حال بررسی اطلاعات ورود…');
  try{
    const {data,error}=await db.auth.signInWithPassword({
      email:$('#email').value.trim(),
      password:$('#password').value
    });
    if(error)throw error;
    if(!isAdmin(data.user)){
      await db.auth.signOut();
      setFeedback('#loginStatus','این حساب اجازه ورود به پنل مدیریت را ندارد.','error');
      return;
    }
    await showDashboard(data.user);
  }catch(error){
    setFeedback('#loginStatus','ورود انجام نشد. ایمیل و رمز عبور را بررسی کن.','error');
  }finally{
    button.disabled=false;
  }
});

$('#refresh').addEventListener('click',loadAppointments);
$('#logout').addEventListener('click',async()=>{
  if(db)await db.auth.signOut();
  appointments=[];
  $('#dashboard').classList.add('hidden');
  $('#loginBox').classList.remove('hidden');
  $('#loginForm').reset();
  setFeedback('#loginStatus','از حساب مدیریت خارج شدی.');
});

$('#appointmentSearch').addEventListener('input',renderAppointments);
document.querySelectorAll('.admin-filters [data-filter]').forEach(button=>{
  button.addEventListener('click',()=>{
    activeFilter=button.dataset.filter;
    document.querySelectorAll('.admin-filters [data-filter]').forEach(item=>{
      const selected=item===button;
      item.classList.toggle('active',selected);
      item.setAttribute('aria-pressed',String(selected));
    });
    renderAppointments();
  });
});

(async()=>{
  if(!db)return;
  const {data,error}=await db.auth.getUser();
  if(error||!data.user)return;
  await showDashboard(data.user);
})();
