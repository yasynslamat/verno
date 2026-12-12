(()=>{
  const init=()=>{
    const root=document.documentElement;
    const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const selector='.hero-copy,.hero-visual,.about > *,#services .section-head,.service,#gallery .section-head,.portrait-card,.portrait-note,.booking > *,.closing > *';
    let observer=null;
    const show=element=>element.classList.add('is-visible');
    const observe=element=>{
      if(!(element instanceof Element)||!element.matches(selector))return;
      element.classList.add('reveal');
      if(reduceMotion||!observer){show(element);return;}
      observer.observe(element);
    };
    if(reduceMotion){document.querySelectorAll(selector).forEach(element=>{element.classList.add('reveal','is-visible');});return;}
    if('IntersectionObserver' in window){
      observer=new IntersectionObserver((entries,activeObserver)=>{
        entries.forEach(entry=>{
          if(entry.isIntersecting){show(entry.target);activeObserver.unobserve(entry.target);}
        });
      },{threshold:0.01,rootMargin:'0px 0px -5% 0px'});
      root.classList.add('verno-reveal-ready');
    }
    document.querySelectorAll(selector).forEach(observe);
    const services=document.querySelector('#servicesList');
    if(services&&'MutationObserver' in window){
      new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{
        if(node.nodeType!==1)return;
        if(node.matches('.service'))observe(node);
        node.querySelectorAll?.('.service').forEach(observe);
      }))).observe(services,{childList:true,subtree:true});
    }
    if(observer)window.setTimeout(()=>document.querySelectorAll('html.verno-reveal-ready .reveal:not(.is-visible)').forEach(show),2500);
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();
