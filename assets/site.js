const attributionModule=import('/assets/acquisition-attribution.js');
const spryAttribution=async()=>{try{return (await attributionModule).spryAttribution();}catch{return {};}};
attributionModule.then(m=>m.installAttribution()).catch(()=>{});
const menu=document.querySelector('.menu');
const navLinks=document.querySelector('#navlinks');
if(menu&&navLinks){
  const setMenu=(open)=>{menu.setAttribute('aria-expanded',String(open));menu.textContent=open?'Close menu':'Menu';navLinks.classList.toggle('open',open)};
  menu.addEventListener('click',()=>setMenu(menu.getAttribute('aria-expanded')!=='true'));
  navLinks.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>setMenu(false)));
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.getAttribute('aria-expanded')==='true'){setMenu(false);menu.focus()}});
  document.addEventListener('click',e=>{if(menu.getAttribute('aria-expanded')==='true'&&!e.target.closest('.nav'))setMenu(false)});
  window.addEventListener('resize',()=>{if(window.innerWidth>1180&&menu.getAttribute('aria-expanded')==='true')setMenu(false)});
}const year=document.querySelector('#year');if(year)year.textContent=new Date().getFullYear();
const assessment=document.querySelector('#assessment');if(assessment){assessment.addEventListener('submit',e=>{e.preventDefault();const data=new FormData(assessment);const goals=data.getAll('goals');if(!goals.length){document.querySelector('#assessment-error').textContent='Choose at least one capability.';return}document.querySelector('#assessment-error').textContent='';const track=goals.length>=4?'the full 90-day engagement':goals.includes('Build applications')?'Build':goals.includes('Automate business workflows')?'Business':goals.includes('Create media infrastructure')?'Studio':'Personal';document.querySelector('#track').textContent='Your fit: '+track+'.';const list=document.querySelector('#recommendations');list.replaceChildren();for(const goal of goals){const li=document.createElement('li');li.textContent=goal;list.append(li)}document.querySelector('#guidance').textContent=({beginner:'Guided setup and foundational instruction.',intermediate:'Custom systems and accelerated enablement.',advanced:'Advanced infrastructure and independent expansion.'})[data.get('level')];const investment=document.querySelector('#investment');investment.textContent=data.get('duration')==='30'&&goals.length<4?investment.dataset.install:investment.dataset.engagement;document.querySelector('#assessment-note').textContent=investment.dataset.assessment;const result=document.querySelector('#result');result.hidden=false;result.focus();result.scrollIntoView({block:'start'})})}

const inquiry=document.querySelector('#spry-inquiry');
if(inquiry){let id=crypto.randomUUID(), previous='';inquiry.addEventListener('submit',async e=>{e.preventDefault();const status=document.querySelector('#inquiry-status');const button=inquiry.querySelector('button[type="submit"],button:not([type])');const data=Object.fromEntries(new FormData(inquiry));data.consent=inquiry.elements.consent.checked;data.marketing=inquiry.elements.marketing?.checked===true;const signature=JSON.stringify(data);if(previous&&previous!==signature)id=crypto.randomUUID();previous=signature;data.id=id;data.attribution=await spryAttribution();button.disabled=true;status.textContent='Sending your inquiry…';try{const response=await fetch('/api/inquiry',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const result=await response.json();if(!response.ok||result.ok!==true)throw Error(result.message||'Unable to confirm receipt.');location.assign('/thanks');}catch(err){status.textContent=err.message||'Unable to confirm receipt. Please retry.';button.disabled=false;}});}

// An offer button ("Start with the Assessment", "Ask about the 30-day install") picks that offer in the
// form it scrolls to. It only sets one of the select's existing values; the visitor can still change it.
document.querySelectorAll('a[data-offer]').forEach(link=>link.addEventListener('click',()=>{const select=document.querySelector('#spry-inquiry select[name="budget"]');if(select&&[...select.options].some(o=>o.value===link.dataset.offer))select.value=link.dataset.offer;}));

// Preserve explicit campaign labels on the internal assessment CTA; no tracking cookies.

// P1.5 resources catalogue: filter only the build's actual published page inventory.
const resourceGrid = document.querySelector('#resource-grid');
if (resourceGrid) {
  const input = document.querySelector('#resource-search');
  const count = document.querySelector('#resource-count');
  const empty = document.querySelector('#resource-empty');
  const filters = [...document.querySelectorAll('.library-filters [data-filter]')];
  const cards = [...resourceGrid.querySelectorAll('[data-resource-card]')];
  let currentKind = 'all';
  const update = () => {
    const query = input.value.trim().toLocaleLowerCase();
    let shown = 0;
    for (const card of cards) {
      const match = (currentKind === 'all' || card.dataset.kind === currentKind) && (!query || card.dataset.search.includes(query));
      card.hidden = !match;
      if (match) shown++;
    }
    count.textContent = `Showing ${shown} of ${cards.length} pages`;
    empty.hidden = shown !== 0;
  };
  input.addEventListener('input', update);
  filters.forEach(button => button.addEventListener('click', () => {
    currentKind = button.dataset.filter;
    filters.forEach(x => x.setAttribute('aria-pressed', String(x === button)));
    update();
  }));
  update();
}

// Illustrative Blueprint scenarios hub filter (/scenarios).
const scenarioGrid = document.querySelector('#scenario-grid');
if (scenarioGrid) {
  const buttons = [...document.querySelectorAll('#scenario-filters [data-scenario-filter]')];
  const cards = [...scenarioGrid.querySelectorAll('[data-scenario-card]')];
  const status = document.querySelector('#scenario-filter-status');
  const applyFilter = (role, label) => {
    let shown = 0;
    for (const card of cards) {
      const match = role === 'all' || card.dataset.role === role;
      card.hidden = !match;
      if (match) shown++;
    }
    if (status) status.textContent = role === 'all' ? 'Showing all illustrative walkthroughs' : `Showing ${shown} walkthrough for ${label}`;
  };
  buttons.forEach(btn => btn.addEventListener('click', () => {
    buttons.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    applyFilter(btn.dataset.scenarioFilter, btn.textContent.trim());
  }));
}
