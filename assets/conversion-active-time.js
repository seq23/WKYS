// Founder-only coarse, local activity measurement. No event details, IDs of customers,
// cookies, recording, or idle time are transmitted. Lower-bound observation, not timesheet.
export function activeClock({idleMs=30000,capMinutes=60}={}){
 let last=null,ms=0;
 return {observe(now,visible=true){if(!visible||!Number.isFinite(now)){last=null;return;}if(last!==null&&now>=last&&now-last<=idleMs)ms=Math.min(capMinutes*60000,ms+now-last);last=now;},resetIdle(){last=null;},take(){const minutes=Math.floor(ms/60000);ms=0;last=null;return minutes;}};
}
export function attachActiveClock(root,active){
 const clock=activeClock(),event=e=>{if(e.isTrusted&&active()&&root.isConnected)clock.observe(performance.now(),document.visibilityState==='visible'&&document.hasFocus());};
 for(const name of ['pointerdown','keydown','wheel'])root.addEventListener(name,event,{passive:true});
 // A hidden or unfocused tab must not contribute elapsed time. Stop listeners on logout
 // or removal of the panel; there is no interval or background reporting.
 const controller=new AbortController(),reset=()=>{clock.resetIdle();if(!root.isConnected||!active())controller.abort();};
 window.addEventListener('blur',reset,{signal:controller.signal});document.addEventListener('visibilitychange',reset,{signal:controller.signal});
 return {take:()=>clock.take(),dispose:()=>{controller.abort();for(const name of ['pointerdown','keydown','wheel'])root.removeEventListener(name,event);}};
}
