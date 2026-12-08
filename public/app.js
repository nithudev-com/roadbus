'use strict';
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const cities = [
 ['Colombo','கொழும்பு','කොළඹ'],['Jaffna','யாழ்ப்பாணம்','යාපනය'],['Kandy','கண்டி','මහනුවර'],['Galle','காலி','ගාල්ල'],['Matara','மாத்தறை','මාතර'],['Trincomalee','திருகோணமலை','ත්‍රිකුණාමලය'],['Batticaloa','மட்டக்களப்பு','මඩකලපුව'],['Anuradhapura','அனுராதபுரம்','අනුරාධපුරය'],['Vavuniya','வவுனியா','වවුනියාව'],['Kurunegala','குருநாகல்','කුරුණෑගල'],['Negombo','நீர்கொழும்பு','මීගමුව'],['Badulla','பதுளை','බදුල්ල'],['Mannar','மன்னார்','මන්නාරම'],['Hambantota','அம்பாந்தோட்டை','හම්බන්තොට'],['Nuwara Eliya','நுவரெலியா','නුවරඑළිය'],['Ratnapura','இரத்தினபுரி','රත්නපුර'],['Kilinochchi','கிளிநொச்சி','කිලිනොච්චිය'],['Dambulla','தம்புள்ளை','දඹුල්ල'],['Polonnaruwa','பொலன்னறுவை','පොළොන්නරුව'],['Ampara','அம்பாறை','අම්පාර']
];
const copy = {
 en:{explore:'Explore routes',tickets:'My tickets',help:'Help',tag:'Explore Sri Lanka',headline:'Your next journey starts here.',subhead:'Book bus tickets across Sri Lanka.',chooseSeat:'Choose your seat',ready:'Ready to travel',from:'From',to:'To',date:'Journey date',originPlaceholder:'Select origin',destinationPlaceholder:'Select destination',find:'Find buses',popular:'Popular journeys',viewAll:'View all',viewLess:'Show less',quick:'Book in minutes',quickDesc:'Find routes, pick your trip and book quickly.',seatDesc:'See the seating layout and pick your preferred seat.',digital:'Digital tickets',digitalDesc:'Keep your journey details on your phone.',home:'Home',results:'Available buses',close:'Close',loading:'Finding buses…',empty:'No scheduled buses found for this journey. Try another date.',unavailable:'Live schedules are not connected yet. Please check back soon.',failed:'Could not load schedules. Please try again.',different:'Choose two different cities.',past:'Choose today or a future date.',missing:'Select an origin, destination and date.',ticketText:'Online ticket retrieval will be available when the booking service is connected. No account will be required.',helpText:'Select your departure city, destination and journey date, then tap Find buses. Choose a scheduled service when live schedules are available.',seats:'seats available',bookingPending:'Seat reservations are not enabled yet.',retry:'Try again'},
 ta:{explore:'வழித்தடங்கள்',tickets:'என் பயணச்சீட்டுகள்',help:'உதவி',tag:'இலங்கையைச் சுற்றுவோம்',headline:'உங்கள் அடுத்த பயணம் இங்கே தொடங்குகிறது.',subhead:'இலங்கை முழுவதும் பேருந்துப் பயணச்சீட்டுகளை முன்பதிவு செய்யுங்கள்.',chooseSeat:'ஆசனத்தைத் தேர்ந்தெடுங்கள்',ready:'பயணத்திற்குத் தயார்',from:'புறப்படும் இடம்',to:'செல்லும் இடம்',date:'பயணத் தேதி',originPlaceholder:'புறப்படும் நகரம்',destinationPlaceholder:'செல்லும் நகரம்',find:'பேருந்துகளைத் தேடு',popular:'பிரபலமான பயணங்கள்',viewAll:'அனைத்தும்',viewLess:'குறைவாக',quick:'விரைவான முன்பதிவு',quickDesc:'உங்கள் பயணத்தை எளிதாகத் தேர்ந்தெடுங்கள்.',seatDesc:'விருப்பமான ஆசனத்தைத் தேர்வு செய்யுங்கள்.',digital:'டிஜிட்டல் பயணச்சீட்டு',digitalDesc:'பயண விவரங்களை தொலைபேசியில் வைத்திருங்கள்.',home:'முகப்பு',results:'கிடைக்கும் பேருந்துகள்',close:'மூடு',loading:'தேடுகிறது…',empty:'இந்தப் பயணத்திற்கு பேருந்துகள் இல்லை. வேறு தேதியைத் தேர்வு செய்யுங்கள்.',unavailable:'நேரடி பயண அட்டவணை இன்னும் இணைக்கப்படவில்லை.',failed:'பயண அட்டவணையைப் பெற முடியவில்லை. மீண்டும் முயலுங்கள்.',different:'இரண்டு வெவ்வேறு நகரங்களைத் தேர்ந்தெடுங்கள்.',past:'இன்று அல்லது எதிர்வரும் தேதியைத் தேர்ந்தெடுங்கள்.',missing:'நகரங்களையும் தேதியையும் தேர்ந்தெடுங்கள்.',ticketText:'முன்பதிவு சேவை இணைக்கப்பட்டதும் பயணச்சீட்டுகளைப் பெறலாம். கணக்கு தேவையில்லை.',helpText:'புறப்படும் இடம், செல்லும் இடம், பயணத் தேதி ஆகியவற்றைத் தேர்ந்தெடுத்து பேருந்துகளைத் தேடுங்கள்.',seats:'ஆசனங்கள் உள்ளன',bookingPending:'ஆசன முன்பதிவு இன்னும் செயல்படுத்தப்படவில்லை.',retry:'மீண்டும் முயற்சி'},
 si:{explore:'මාර්ග බලන්න',tickets:'මගේ ටිකට්පත්',help:'උදව්',tag:'ශ්‍රී ලංකාව ගවේෂණය කරන්න',headline:'ඔබේ මීළඟ ගමන මෙතැනින් ඇරඹේ.',subhead:'ශ්‍රී ලංකාව පුරා බස් ටිකට්පත් වෙන්කරවා ගන්න.',chooseSeat:'ඔබේ ආසනය තෝරන්න',ready:'ගමනට සූදානම්',from:'පිටත්වන ස්ථානය',to:'ගමනාන්තය',date:'ගමන් දිනය',originPlaceholder:'නගරය තෝරන්න',destinationPlaceholder:'ගමනාන්තය තෝරන්න',find:'බස් සොයන්න',popular:'ජනප්‍රිය ගමන්',viewAll:'සියල්ල බලන්න',viewLess:'අඩුවෙන් බලන්න',quick:'ඉක්මන් වෙන්කිරීම',quickDesc:'ඔබේ ගමන පහසුවෙන් තෝරන්න.',seatDesc:'ඔබ කැමති ආසනය තෝරන්න.',digital:'ඩිජිටල් ටිකට්පත්',digitalDesc:'ගමන් තොරතුරු දුරකථනයේ තබාගන්න.',home:'මුල් පිටුව',results:'ලබාගත හැකි බස්',close:'වසන්න',loading:'සොයමින්…',empty:'මෙම ගමන සඳහා බස් හමු නොවීය. වෙනත් දිනයක් තෝරන්න.',unavailable:'සජීවී කාලසටහන් තවම සම්බන්ධ කර නැත.',failed:'කාලසටහන් ලබා ගැනීමට නොහැකි විය. නැවත උත්සාහ කරන්න.',different:'වෙනස් නගර දෙකක් තෝරන්න.',past:'අද හෝ ඉදිරි දිනයක් තෝරන්න.',missing:'නගර දෙක සහ දිනය තෝරන්න.',ticketText:'වෙන්කිරීමේ සේවාව සම්බන්ධ කළ පසු ටිකට්පත් ලබාගත හැක. ගිණුමක් අවශ්‍ය නොවේ.',helpText:'පිටත්වන නගරය, ගමනාන්තය සහ ගමන් දිනය තෝරා බස් සොයන්න.',seats:'ආසන ඇත',bookingPending:'ආසන වෙන්කිරීම තවම සක්‍රීය කර නැත.',retry:'නැවත උත්සාහ කරන්න'}
};
let lang = 'en', expanded = false, pending = null, resultState = null, errorKey = null;
const tr = key => copy[lang][key] || copy.en[key] || key;
const cityLabel = name => cities.find(c=>c[0]===name)?.[lang==='ta'?1:lang==='si'?2:0] || name;
const origin = $('#origin'), dest = $('#destination'), date = $('#date'), form = $('#booking-form');
function today() { return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Colombo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()); }
function setLanguage(value) {
 lang = copy[value] ? value:'en'; document.documentElement.lang=lang;
 $('#language').value=lang;
 $$('[data-i18n]').forEach(el=>el.textContent=tr(el.dataset.i18n));
 $$('[data-city]').forEach(el=>el.textContent=cityLabel(el.dataset.city));
 for(const [select,placeholder] of [[origin,'originPlaceholder'],[dest,'destinationPlaceholder']]){
  const selected=select.value; select.replaceChildren(new Option(tr(placeholder),''));
  for(const name of cities.map(c=>c[0]).sort((a,b)=>cityLabel(a).localeCompare(cityLabel(b),lang))) select.add(new Option(cityLabel(name),name));
  select.value=selected; select.setAttribute('aria-label',tr(select===origin?'from':'to'));
 }
 date.setAttribute('aria-label',tr('date'));
 $('.route-toggle span').textContent=tr(expanded?'viewLess':'viewAll');
 if(errorKey) setError(errorKey);
 if(resultState) renderResult(resultState);
 if($('#info-dialog').open) renderDialog($('#info-dialog').dataset.kind);
 try {localStorage.setItem('roadbus-language',lang)}catch{}
}
function setError(key){errorKey=key;const e=$('#form-error');e.hidden=!key;e.textContent=key?tr(key):'';}
function renderResult(state){
 const target=$('#results-content');target.replaceChildren();
 const message=(key)=>{const p=document.createElement('p');p.className='result-message';p.textContent=tr(key);target.append(p);};
 if(state.key){message(state.key);if(state.key==='failed'){const btn=document.createElement('button');btn.className='plain';btn.textContent=tr('retry');btn.addEventListener('click',()=>form.requestSubmit());target.append(btn);}return;}
 if(!state.trips.length){message('empty');return;}
 if(state.demo){const notice=document.createElement('p');notice.className='demo-notice';notice.textContent='Demo schedules only — explore the booking experience. No real tickets will be issued.';target.append(notice);}
 for(const t of state.trips){
  const card=document.createElement('article');card.className='trip';
  const info=document.createElement('div');const name=document.createElement('strong');name.textContent=t.operator_name;const schedule=document.createElement('small');schedule.textContent=t.departure_time.slice(0,5)+' → '+t.arrival_time.slice(0,5)+' · '+t.bus_type;
  const seats=document.createElement('small');seats.textContent=t.available_seats+' '+tr('seats');info.append(name,schedule,seats);
  const fare=document.createElement('span');fare.className='fare';fare.textContent='LKR '+Number(t.fare_lkr).toLocaleString('en-LK',{maximumFractionDigits:2});const action=document.createElement('div');action.className='trip-action';action.append(fare);const link=document.createElement('a');link.className='trip-select layers';link.textContent=tr('chooseSeat')+' →';link.href='/seats.html?'+new URLSearchParams({id:t.id,origin:t.origin||state.journey.origin,destination:t.destination||state.journey.destination,date:t.journey_date||state.journey.date});if(t.available_seats>0)action.append(link);else{const full=document.createElement('small');full.textContent='Sold out';action.append(full);}card.append(info,action);target.append(card);
 }
}
function showResult(state){resultState=state;$('#results').hidden=false;renderResult(state);}
form.addEventListener('submit',async e=>{
 e.preventDefault(); setError(null);
 if(!origin.value||!dest.value||!date.value){setError('missing');return;}
 if(origin.value===dest.value){setError('different');return;}
 if(date.value<today()){setError('past');return;}
 if(pending) pending.abort();const controller=new AbortController();pending=controller;
 const button=$('.find-button');button.disabled=true;form.setAttribute('aria-busy','true');
 showResult({key:'loading'});$('#results').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
 try{
  const q=new URLSearchParams({origin:origin.value,destination:dest.value,date:date.value});
  const response=await fetch('/api/search?'+q,{signal:controller.signal});
  if(controller!==pending)return;
  const data=await response.json();
  if(!response.ok){showResult({key:response.status===503?'unavailable':'failed'});return;}
  showResult({trips:Array.isArray(data.trips)?data.trips:[],demo:data.demo,journey:{origin:origin.value,destination:dest.value,date:date.value}});
 }catch(err){if(err.name!=='AbortError'&&controller===pending)showResult({key:'failed'});}
 finally{if(controller===pending){pending=null;button.disabled=false;form.removeAttribute('aria-busy');}}
});
$('.swap').addEventListener('click',()=>{[origin.value,dest.value]=[dest.value,origin.value];setError(null);});
form.addEventListener('change',()=>setError(null));
$$('.route-card').forEach(card=>card.addEventListener('click',()=>{origin.value=card.dataset.origin;dest.value=card.dataset.destination;setError(null);form.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'});date.focus({preventScroll:true});}));
$('.route-toggle').addEventListener('click',()=>{expanded=!expanded;$('.route-toggle').setAttribute('aria-expanded',String(expanded));$('.route-toggle span').textContent=tr(expanded?'viewLess':'viewAll');$$('.more').forEach(c=>c.hidden=!expanded);});
$('#clear-results').addEventListener('click',()=>{if(pending){pending.abort();pending=null;$('.find-button').disabled=false;form.removeAttribute('aria-busy');}$('#results').hidden=true;resultState=null;});
const menu=$('#mobile-menu'), menuButton=$('.menu-button');function closeMenu(){menu.hidden=true;menuButton.setAttribute('aria-expanded','false');}
menuButton.addEventListener('click',()=>{menu.hidden=!menu.hidden;menuButton.setAttribute('aria-expanded',String(!menu.hidden));});
menu.addEventListener('click',closeMenu);document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenu();});
const dialog=$('#info-dialog');function renderDialog(kind){$('#dialog-title').textContent=tr(kind);$('#dialog-text').textContent=tr(kind==='tickets'?'ticketText':'helpText');}
$$('[data-open]').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.open==='tickets'){location.href='/tickets.html';return;}dialog.dataset.kind=b.dataset.open;renderDialog(b.dataset.open);dialog.showModal();closeMenu();}));
$('#dialog-close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
$('#language').addEventListener('change',e=>setLanguage(e.target.value));
date.min=today();date.value=today();$('#year').textContent=new Date().getFullYear();
let saved='en';try{saved=localStorage.getItem('roadbus-language')||'en'}catch{}setLanguage(saved);
