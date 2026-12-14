const config=window.APP_CONFIG;
const ADMIN_EMAIL=String(config?.ADMIN_EMAIL||'').toLowerCase();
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
  db=window.supabase.createClient(config.SUPABASE_URL,config.SUPABASE_ANON_KEY,{
    auth:{storageKey:config.AUTH_STORAGE_KEYS.ADMIN}
  });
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



/* Portfolio image management */
const PORTFOLIO_BUCKET='portfolio';
function setPortfolioFeedback(message,type=''){
  const element=$('#portfolioFeedback');
  element.textContent=message;
  element.dataset.state=type;
}
function renderPortfolioFiles(files){
  const list=$('#portfolioList');
  list.replaceChildren();
  $('#portfolioTotal').textContent=new Intl.NumberFormat('fa-IR').format(files.length)+' تصویر';
  if(!files.length){
    const empty=document.createElement('div');
    empty.className='admin-empty';
    empty.textContent='هنوز تصویری بارگذاری نشده است.';
    list.append(empty);
    return;
  }
  files.forEach(file=>{
    const card=document.createElement('article');
    card.className='admin-portfolio-card';
    const {data}=db.storage.from(PORTFOLIO_BUCKET).getPublicUrl(file.name);
    const image=document.createElement('img');
    image.src=data.publicUrl;
    image.alt='نمونه‌کار بارگذاری‌شده';
    image.loading='lazy';
    const remove=document.createElement('button');
    remove.type='button';
    remove.className='admin-action is-cancel';
    remove.textContent='حذف تصویر';
    remove.addEventListener('click',()=>deletePortfolioFile(file.name,remove));
    card.append(image,remove);
    list.append(card);
  });
}
async function loadPortfolioFiles(){
  if(!db)return;
  setPortfolioFeedback('در حال دریافت تصاویر…');
  try{
    const {data,error}=await db.storage.from(PORTFOLIO_BUCKET).list('',{
      limit:100,sortBy:{column:'created_at',order:'desc'}
    });
    if(error)throw error;
    const files=(data||[]).filter(file=>file.name&&!file.name.startsWith('.'));
    renderPortfolioFiles(files);
    setPortfolioFeedback('فهرست تصاویر بروزرسانی شد.','success');
  }catch(error){
    renderPortfolioFiles([]);
    setPortfolioFeedback('دریافت تصاویر ممکن نشد. ابتدا فایل portfolio-storage.sql را در SQL Editor سوپابیس اجرا کن.','error');
  }
}
async function deletePortfolioFile(name,button){
  if(button.disabled)return;
  if(!window.confirm('این تصویر از نمونه‌کارهای سایت حذف شود؟'))return;
  button.disabled=true;
  try{
    const {error}=await db.storage.from(PORTFOLIO_BUCKET).remove([name]);
    if(error)throw error;
    await loadPortfolioFiles();
    setPortfolioFeedback('تصویر حذف شد.','success');
  }catch(error){
    setPortfolioFeedback('حذف تصویر انجام نشد؛ دسترسی مدیر را بررسی کن.','error');
    button.disabled=false;
  }
}
$('#portfolioForm').addEventListener('submit',async event=>{
  event.preventDefault();
  const files=Array.from($('#portfolioFiles').files||[]);
  if(!db||!files.length)return;
  if(files.some(file=>!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024)){
    setPortfolioFeedback('فقط JPG، PNG یا WEBP با حجم حداکثر ۸ مگابایت مجاز است.','error');
    return;
  }
  const button=$('#uploadPortfolio');
  button.disabled=true;
  setPortfolioFeedback('در حال بارگذاری تصاویر…');
  try{
    for(const file of files){
      const extension=file.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g,'')||'jpg';
      const path=Date.now()+'-'+crypto.randomUUID()+'.'+extension;
      const {error}=await db.storage.from(PORTFOLIO_BUCKET).upload(path,file,{
        cacheControl:'3600',upsert:false,contentType:file.type
      });
      if(error)throw error;
    }
    $('#portfolioForm').reset();
    await loadPortfolioFiles();
    setPortfolioFeedback('تصاویر با موفقیت بارگذاری شدند.','success');
  }catch(error){
    setPortfolioFeedback('بارگذاری کامل نشد. تنظیمات Storage و دسترسی مدیر را بررسی کن.','error');
  }finally{
    button.disabled=false;
  }
});

let services=[];
let serviceBusy=false;

function setServiceFeedback(message,type=''){
  const feedback=$('#serviceFeedback');
  feedback.textContent=message;
  feedback.dataset.state=type;
}

function resetServiceForm(){
  $('#serviceForm').reset();
  $('#serviceId').value='';
  $('#serviceDuration').value='40';
  $('#serviceFormTitle').textContent='افزودن خدمت جدید';
  $('#saveService').innerHTML='ذخیره خدمت <span>↙</span>';
  setServiceFeedback('');
}

function formatToman(value){
  return new Intl.NumberFormat('fa-IR').format(value)+' تومان';
}

function renderServices(){
  const list=$('#servicesList');
  list.replaceChildren();
  $('#servicesTotal').textContent=new Intl.NumberFormat('fa-IR').format(services.length)+' خدمت';
  if(!services.length){
    const empty=document.createElement('div');
    empty.className='admin-empty';
    empty.textContent='هنوز خدمتی ثبت نشده است.';
    list.append(empty);
    return;
  }

  services.forEach(service=>{
    const card=document.createElement('article');
    card.className='admin-service-card'+(service.active?'':' is-inactive');
    const info=document.createElement('div');
    info.className='admin-service-info';
    const title=document.createElement('div');
    title.className='admin-service-title';
    const name=document.createElement('h3');
    name.textContent=service.name;
    const state=document.createElement('span');
    state.className='admin-service-state'+(service.active?' is-active':'');
    state.textContent=service.active?'فعال':'غیرفعال';
    title.append(name,state);
    const description=document.createElement('p');
    description.textContent=service.description||'بدون توضیحات';
    const meta=document.createElement('div');
    meta.className='admin-service-meta';
    const price=document.createElement('strong');
    price.textContent=formatToman(service.price);
    const duration=document.createElement('span');
    duration.textContent=new Intl.NumberFormat('fa-IR').format(service.duration_minutes)+' دقیقه';
    meta.append(price,duration);
    info.append(title,description,meta);

    const actions=document.createElement('div');
    actions.className='admin-service-actions';
    const edit=document.createElement('button');
    edit.type='button';
    edit.className='admin-action is-neutral';
    edit.textContent='ویرایش';
    edit.addEventListener('click',()=>editService(service));
    const toggle=document.createElement('button');
    toggle.type='button';
    toggle.className='admin-action '+(service.active?'is-cancel':'is-confirm');
    toggle.textContent=service.active?'غیرفعال‌کردن':'فعال‌کردن';
    toggle.addEventListener('click',()=>toggleService(service,toggle));
    actions.append(edit,toggle);
    card.append(info,actions);
    list.append(card);
  });
}

function editService(service){
  $('#serviceId').value=service.id;
  $('#serviceName').value=service.name;
  $('#serviceDescription').value=service.description||'';
  $('#servicePrice').value=service.price;
  $('#serviceDuration').value=service.duration_minutes;
  $('#serviceFormTitle').textContent='ویرایش خدمت';
  $('#saveService').textContent='ذخیره تغییرات';
  setServiceFeedback('در حال ویرایش: '+service.name);
  $('#serviceName').focus();
  $('#serviceForm').scrollIntoView({behavior:'smooth',block:'center'});
}

async function loadServices(){
  if(!db||serviceBusy)return;
  serviceBusy=true;
  setServiceFeedback('در حال دریافت فهرست خدمات…');
  try{
    const {data,error}=await db.from('services')
      .select('id,name,description,price,duration_minutes,active,sort_order')
      .order('sort_order',{ascending:true})
      .order('name',{ascending:true});
    if(error)throw error;
    services=data||[];
    renderServices();
    setServiceFeedback('فهرست خدمات بروزرسانی شد.','success');
  }catch(error){
    setServiceFeedback('دریافت خدمات انجام نشد. ابتدا migration خدمات را در Supabase اجرا کن.','error');
  }finally{
    serviceBusy=false;
  }
}

$('#serviceForm').addEventListener('submit',async event=>{
  event.preventDefault();
  if(!db)return;
  const button=$('#saveService');
  if(button.disabled)return;
  const id=$('#serviceId').value;
  const name=$('#serviceName').value.trim();
  const description=$('#serviceDescription').value.trim();
  const price=Number($('#servicePrice').value);
  const duration=Number($('#serviceDuration').value);
  if(!name||!Number.isSafeInteger(price)||price<0||!Number.isInteger(duration)||duration<10||duration>240){
    setServiceFeedback('نام، قیمت معتبر و مدت بین ۱۰ تا ۲۴۰ دقیقه وارد کن.','error');
    return;
  }

  button.disabled=true;
  setServiceFeedback('در حال ذخیره خدمت…');
  try{
    const payload={
      name,
      description,
      price,
      duration_minutes:duration
    };
    let result;
    if(id){
      result=await db.from('services').update(payload).eq('id',id);
    }else{
      payload.id=crypto.randomUUID();
      payload.active=true;
      payload.sort_order=services.length?Math.max(...services.map(item=>item.sort_order||0))+1:1;
      result=await db.from('services').insert(payload);
    }
    if(result.error)throw result.error;
    resetServiceForm();
    await loadServices();
    setServiceFeedback(id?'تغییرات خدمت ذخیره شد.':'خدمت جدید اضافه شد.','success');
  }catch(error){
    setServiceFeedback('ذخیره انجام نشد. دسترسی مدیر و اجرای migration را بررسی کن.','error');
  }finally{
    button.disabled=false;
  }
});

async function toggleService(service,button){
  if(!db||button.disabled)return;
  button.disabled=true;
  try{
    const {error}=await db.from('services').update({active:!service.active}).eq('id',service.id);
    if(error)throw error;
    await loadServices();
    setServiceFeedback(service.active?'خدمت غیرفعال شد و از رزرو جدید حذف شد.':'خدمت دوباره فعال شد.','success');
  }catch(error){
    setServiceFeedback('تغییر وضعیت خدمت انجام نشد. دسترسی دیتابیس را بررسی کن.','error');
    button.disabled=false;
  }
}

$('#serviceFormReset').addEventListener('click',resetServiceForm);

async function showDashboard(user){
  if(!isAdmin(user)){
    await db.auth.signOut();
    setFeedback('#loginStatus','این حساب اجازه ورود به پنل مدیریت را ندارد.','error');
    return;
  }
  $('#loginBox').classList.add('hidden');
  $('#dashboard').classList.remove('hidden');
  await Promise.all([loadAppointments(),loadServices(),loadPortfolioFiles()]);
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
    const code=String(error?.code||'').toLowerCase();
    const message=String(error?.message||'').toLowerCase();
    console.error('[Verno admin login]',{
      code:error?.code||null,
      status:error?.status||null,
      message:error?.message||String(error)
    });
    let feedback='خطای ورود: '+(error?.message||'خطای نامشخص');
    if(code==='invalid_credentials'||message.includes('invalid login credentials')){
      feedback='ایمیل یا رمز عبور واردشده صحیح نیست.';
    }else if(code==='email_not_confirmed'||message.includes('email not confirmed')){
      feedback='ایمیل حساب در Supabase تأیید نشده است.';
    }else if(code==='too_many_requests'||message.includes('too many requests')){
      feedback='تعداد تلاش‌های ورود زیاد بوده؛ کمی صبر کن و دوباره امتحان کن.';
    }else if(message.includes('failed to fetch')||message.includes('network')){
      feedback='اتصال به سرویس ورود برقرار نشد. اینترنت یا دسترسی مرورگر به Supabase را بررسی کن.';
    }
    setFeedback('#loginStatus',feedback,'error');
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
