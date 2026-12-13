/* Dedicated portfolio page — reads the same public Supabase Storage bucket */
const themeToggle=document.querySelector('#themeToggle');
const THEME_STORAGE_KEY='verno-theme-v2';
function applyTheme(theme){
  const dark=theme==='dark';
  document.documentElement.dataset.theme=dark?'dark':'light';
  if(themeToggle){
    themeToggle.setAttribute('aria-pressed',String(dark));
    themeToggle.setAttribute('aria-label',dark?'فعال‌کردن تم روشن':'فعال‌کردن تم تاریک');
    const icon=themeToggle.querySelector('.theme-toggle-icon');
    if(icon)icon.textContent=dark?'☀':'☾';
  }
  const themeColor=document.querySelector('meta[name="theme-color"]');
  if(themeColor)themeColor.content=dark?'#111713':'#f3f0e8';
}
let savedTheme='light';
try{savedTheme=localStorage.getItem(THEME_STORAGE_KEY)==='dark'?'dark':'light'}catch(error){}
applyTheme(savedTheme);
themeToggle?.addEventListener('click',()=>{
  const next=document.documentElement.dataset.theme==='dark'?'light':'dark';
  try{localStorage.setItem(THEME_STORAGE_KEY,next)}catch(error){}
  applyTheme(next);
});

async function loadAllPortfolioImages(){
  const gallery=document.querySelector('#portfolioAll');
  const config=window.APP_CONFIG;
  if(!gallery||!window.supabase||!config?.SUPABASE_URL||!config?.SUPABASE_ANON_KEY)return;
  try{
    const client=window.supabase.createClient(config.SUPABASE_URL,config.SUPABASE_ANON_KEY);
    const {data,error}=await client.storage.from('portfolio').list('',{
      limit:100,sortBy:{column:'created_at',order:'desc'}
    });
    if(error)throw error;
    gallery.replaceChildren();
    (data||[]).filter(file=>file.name&&!file.name.startsWith('.')).forEach(file=>{
      const {data:publicData}=client.storage.from('portfolio').getPublicUrl(file.name);
      const card=document.createElement('article');
      card.className='portrait-card portfolio-uploaded-card';
      const image=document.createElement('img');
      image.src=publicData.publicUrl;
      image.alt='نمونه‌کار متین صحرایی';
      image.loading='lazy';
      card.append(image);
      gallery.append(card);
    });
  }catch(error){
    console.warn('Portfolio images could not be loaded:',error);
  }
}
loadAllPortfolioImages();
