/* Same registration from the portal, normal guide and embedded ZoneGolf maps.
 * Relative to this script, not a hardcoded host or /gvik/ path. */
(()=>{
 if(!('serviceWorker' in navigator)||!window.isSecureContext)return;
 const root=new URL('.',document.currentScript.src);
 const ready=(async()=>{
  try{
   await navigator.serviceWorker.register(new URL('map-cache-sw.js',root),{scope:root.pathname,updateViaCache:'none'});
   if(navigator.serviceWorker.controller)return true;
   await new Promise(resolve=>{
    const changed=()=>{clearTimeout(timer);navigator.serviceWorker.removeEventListener('controllerchange',changed);resolve()};
    const timer=setTimeout(changed,1200);
    navigator.serviceWorker.addEventListener('controllerchange',changed);
    if(navigator.serviceWorker.controller)changed();
   });
   return !!navigator.serviceWorker.controller;
  }catch{return false}
 })();
 // Boot waits briefly on first direct visit, rather than delaying play
 // indefinitely when Service Workers are unavailable.
 window.teeMapCacheReady=Promise.race([ready,new Promise(resolve=>setTimeout(()=>resolve(false),1500))]);
})();
