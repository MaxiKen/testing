import{a as X}from"../chunks/chunk-LS77VCGJ.js";import{a as K}from"../chunks/chunk-KLRACV4D.js";import{d as V,e as U}from"../chunks/chunk-OTPH6PUD.js";import{a as Y}from"../chunks/chunk-NCDZTN4Z.js";import{a as _}from"../chunks/chunk-D2OSALBH.js";import{a as G}from"../chunks/chunk-NX7UJFMM.js";import{a as Q}from"../chunks/chunk-SXJ26JG3.js";import{c as J}from"../chunks/chunk-GI7NFEUG.js";import{e as x,f as C}from"../chunks/chunk-SNSG5X2S.js";import{a as k,b as W,c as R}from"../chunks/chunk-6R5CLFUG.js";import{a as L}from"../chunks/chunk-NOFJAAP6.js";import{a as v,b as z,c as A,d as i,f as I,h as w,j as N,k as B,m as D,r as H}from"../chunks/chunk-WWOLEYUC.js";function j(d,y=0){if(!d?.length)return;let e=y,s=document.createElement("div");s.className="lightbox",s.setAttribute("role","dialog"),s.setAttribute("aria-label","Photo gallery"),s.innerHTML=`<button class="lightbox-btn lightbox-close" aria-label="Close">\u2715</button>
    <button class="lightbox-btn lightbox-prev" aria-label="Previous photo">\u2039</button>
    <img alt="">
    <button class="lightbox-btn lightbox-next" aria-label="Next photo">\u203A</button>
    <div class="lightbox-counter"></div>`,document.body.append(s),document.body.style.overflow="hidden";let g=s.querySelector("img"),f=s.querySelector(".lightbox-counter"),u=(o=0)=>{g.classList.remove("lightbox-photo-enter"),g.offsetWidth,g.dataset.motionDirection=String(o),g.src=w(d[e].src),g.alt=d[e].alt||"",f.textContent=`${e+1} / ${d.length}`,g.classList.add("lightbox-photo-enter")},l=o=>{e=(e+o+d.length)%d.length,u(o)},c=()=>{s.remove(),document.body.style.overflow="",document.removeEventListener("keydown",$)},$=o=>{o.key==="Escape"&&c(),o.key==="ArrowRight"&&l(1),o.key==="ArrowLeft"&&l(-1)};document.addEventListener("keydown",$),U(c),s.querySelector(".lightbox-close").onclick=c,s.querySelector(".lightbox-next").onclick=()=>l(1),s.querySelector(".lightbox-prev").onclick=()=>l(-1),s.addEventListener("click",o=>{o.target===s&&c()});let m=null;s.addEventListener("touchstart",o=>m=o.touches[0].clientX,{passive:!0}),s.addEventListener("touchend",o=>{if(m===null)return;let b=o.changedTouches[0].clientX-m;Math.abs(b)>45&&l(b<0?1:-1),m=null},{passive:!0}),u()}var F=["January","February","March","April","May","June","July","August","September","October","November","December"],Z=["Su","Mo","Tu","We","Th","Fr","Sa"];function ee(d,{apartment:y,checkIn:e="",checkOut:s="",onChange:g}){if(!d)return;let f=new Date,u=new Date(f.getFullYear(),f.getMonth(),1),l=e,c=s;function $(){let o=u.getFullYear(),b=u.getMonth(),M=new Date(o,b,1).getDay(),P=new Date(o,b+1,0).getDate(),S=u>new Date(f.getFullYear(),f.getMonth(),1),T=Z.map(n=>`<div class="calendar-dow">${n}</div>`).join("");for(let n=0;n<M;n++)T+="<div></div>";for(let n=1;n<=P;n++){let h=B(new Date(o,b,n)),t=x.isDateAvailable(y,h),a=h===l||h===c,r=l&&c&&h>l&&h<c;T+=`<button type="button" class="calendar-day ${a?"selected":""} ${r?"in-range":""}"
        data-date="${h}" ${!t&&h!==c?"disabled":""}
        aria-label="${h}${t?"":", unavailable"}">${n}</button>`}d.innerHTML=`<div class="calendar">
      <div class="calendar-head">
        <h3 aria-live="polite">${F[b]} ${o}</h3>
        <div class="calendar-nav">
          <button type="button" data-nav="-1" ${S?"":"disabled"} aria-label="Previous month">\u2039</button>
          <button type="button" data-nav="1" aria-label="Next month">\u203A</button>
        </div>
      </div>
      <div class="calendar-grid" role="grid" aria-label="Available nights, ${F[b]} ${o}">${T}</div>
      <div class="calendar-legend">
        <span>\u25CF Selected</span><span><s>${f.getDate()}</s> Unavailable / past</span>
        <span>Minimum stay: ${y.minStay||1} night(s)</span>
      </div>
      <p class="form-note" style="margin-top:.6rem">Select your check-in and check-out dates.</p>
    </div>`,d.querySelectorAll("[data-nav]").forEach(n=>n.onclick=()=>{u=new Date(u.getFullYear(),u.getMonth()+ +n.dataset.nav,1),$()}),d.querySelectorAll("[data-date]").forEach(n=>n.onclick=()=>m(n.dataset.date));let p=[...d.querySelectorAll("[data-date]")],q=p.find(n=>n.dataset.date===l)||p.find(n=>!n.disabled)||p[0];p.forEach(n=>{n.tabIndex=n===q?0:-1}),d.querySelector(".calendar-grid").addEventListener("keydown",n=>{let h=n.target.closest("[data-date]");if(!h)return;let t=p.indexOf(h),a={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[n.key];if(a!=null){n.preventDefault();let r=t+a;for(;r>=0&&r<p.length&&p[r].disabled;)r+=a>0?1:-1;r>=0&&r<p.length&&(p.forEach(E=>{E.tabIndex=-1}),p[r].tabIndex=0,p[r].focus());return}if(n.key==="Home"||n.key==="End"){n.preventDefault();let r=n.key==="Home"?p.find(E=>!E.disabled):[...p].reverse().find(E=>!E.disabled);p.forEach(E=>{E.tabIndex=-1}),r&&(r.tabIndex=0,r.focus());return}if(n.key==="PageUp"||n.key==="PageDown"){n.preventDefault();let r=n.key==="PageUp"?-1:1;u=new Date(u.getFullYear(),u.getMonth()+r,1),$(),d.querySelector("[data-date]:not([disabled])")?.focus()}})}function m(o){if(!(o<N())){if(!l||l&&c||o<=l)l=o,c="";else{let b=x.check(y,l,o);b.available?c=o:(L(b.reason),l=o,c="")}$(),g?.({checkIn:l,checkOut:c,nights:l&&c?D(l,c):0})}}return $(),{getSelection:()=>({checkIn:l,checkOut:c})}}var ae=/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{6,})/i,ie=/vimeo\.com\/(?:video\/)?(\d+)/i;function oe(d){let y=String(d||"").trim();if(!y)return{kind:"none",id:""};let e=y.match(ae);if(e)return{kind:"youtube",id:e[1]};let s=y.match(ie);return s?{kind:"vimeo",id:s[1]}:{kind:"file",id:y}}function te({src:d,title:y="Video tour",poster:e="",id:s=""}={}){let{kind:g,id:f}=oe(d),u=i(y);return g==="youtube"?`<div class="video-frame"><iframe
      src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(f)}?rel=0"
      title="${u}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>`:g==="vimeo"?`<div class="video-frame"><iframe
      src="https://player.vimeo.com/video/${encodeURIComponent(f)}"
      title="${u}" loading="lazy" allow="autoplay; fullscreen; picture-in-picture"
      referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>`:g==="none"?"":`<div class="video-frame"><video${s?` id="${i(s)}"`:""} controls preload="none"${e?` poster="${i(w(e))}"`:""}>
    <source src="${i(w(f))}" type="video/mp4">
    Your browser does not support video playback.
  </video></div>`}function ne(){let d=v("#details-root"),y=C.getBySlug(A("slug"))||C.getById(A("id"));if(!y)d.innerHTML=`<div class="container section"><div class="empty-state">
    <h3>Apartment not found</h3>
    <p>This apartment may have been removed, or the link is incorrect.</p>
    <a class="btn btn-primary" href="${I("apartments.html")}">Browse all apartments</a>
  </div></div>`;else{let M=function(){let t=m.value&&o.value?D(m.value,o.value):0,a=C.quote(e,Math.max(t,0));return v("#price-lines").innerHTML=t>0?`
      <div><span>${k(a.nightly)} \xD7 ${R(t,"night")}</span><span>${k(a.subtotal)}</span></div>
      ${a.discount?`<div><span>Discount (${e.discountPercent}%)</span><span>\u2212${k(a.discount)}</span></div>`:""}
      ${a.cleaning?`<div><span>Cleaning fee</span><span>${k(a.cleaning)}</span></div>`:""}
      ${a.deposit?`<div><span>Refundable deposit (payable separately)</span><span>${k(a.deposit)}</span></div>`:""}
      <div class="price-total"><span>Estimated total</span><span>${k(a.total)}</span></div>`:'<p class="form-note">Select check-in and check-out dates to see the total price.</p>',O(),t},P=function(){ee(v("#calendar-slot"),{apartment:e,checkIn:m.value,checkOut:o.value,onChange:({checkIn:t,checkOut:a})=>{m.value=t,o.value=a,M()}})},q=function(){let t=new URLSearchParams({slug:e.slug});return b?.value&&t.set("guests",b.value),m?.value&&t.set("checkIn",m.value),o?.value&&t.set("checkOut",o.value),`${I("booking.html")}?${t}`},O=function(){let t=q();["#book-now","#mobile-book"].forEach(a=>{let r=v(a);r&&(r.href=t)})},e=y,s=Y.getById(e.locationId);K.view(e),document.title=`${e.name} \u2014 ${e.neighbourhood}, ${e.city} | ${H.businessName}`,v('meta[name="description"]')?.setAttribute("content",`${e.propertyType} in ${e.neighbourhood}, ${e.city}. Sleeps ${e.maxGuests}. ${k(e.pricePerNight)} per night.`);let g=document.createElement("script");g.type="application/ld+json",g.textContent=JSON.stringify({"@context":"https://schema.org","@type":"Apartment",name:e.name,description:e.description,address:{"@type":"PostalAddress",addressLocality:e.city,addressRegion:e.state,addressCountry:e.country},numberOfBedrooms:e.bedrooms,numberOfBathroomsTotal:e.bathrooms,occupancy:{"@type":"QuantitativeValue",maxValue:e.maxGuests}}),document.head.append(g);let f=G.isWishlisted(e.id),u=e.bedrooms===0?"Studio":R(e.bedrooms,"bedroom"),l={};e.amenities.forEach(t=>{let a=X[t];a&&(l[a.category]||=[]).push(a.label)});let c=Q.filter(t=>t.apartmentId===e.id),$=C.similar(e);d.innerHTML=`<div class="container">
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="../index.html">Home</a> <span>\u203A</span>
      <a href="${I("apartments.html")}">Apartments</a> <span>\u203A</span>
      ${s?`<a href="${I("location-details.html")}?slug=${s.slug}">${i(s.name)}</a> <span>\u203A</span>`:""}
      <span aria-current="page">${i(e.name)}</span>
    </nav>

    <div class="flex-between" style="align-items:start">
      <div>
        <h1 style="font-size:clamp(1.8rem,4vw,2.6rem)">${i(e.name)}</h1>
        <p style="margin-top:.4rem">${i(e.neighbourhood)}, ${i(e.city)}, ${i(e.state)}
          \xB7 ${i(e.propertyType)} \xB7 ${u} \xB7 ${R(e.bathrooms,"bathroom")} \xB7 Sleeps ${e.maxGuests}
          ${e.rating?` \xB7 <span class="rating">${e.rating} (${e.reviewCount} reviews)</span>`:""}</p>
      </div>
      <div style="display:flex;gap:.6rem;flex-wrap:wrap">
        <button class="btn btn-outline btn-sm" data-wishlist="${e.id}" id="save-btn">${f?"\u2665 Saved":"\u2661 Save"}</button>
        <button class="btn btn-outline btn-sm" data-share>Share</button>
      </div>
    </div>

    <div class="apt-gallery" style="margin-top:1.4rem">
      ${e.images?.length?`
        <img class="apt-gallery-main" data-gallery="0" src="${w(e.images[0].src)}" alt="${i(e.images[0].alt)}">
        ${e.images.length>1?`<div class="apt-gallery-thumbs">
          ${e.images.slice(1,5).map((t,a)=>{let r=a===3&&e.images.length>5?e.images.length-5:0;return`<button type="button" class="apt-gallery-thumb" data-gallery="${a+1}" aria-label="View photo ${a+2}">
              <img src="${w(t.src)}" alt="${i(t.alt)}" loading="lazy">
              ${r>0?`<span class="apt-gallery-more">+${r}</span>`:""}
            </button>`}).join("")}
        </div>`:""}`:'<div class="empty-state"><h3>Photos coming soon</h3></div>'}
    </div>

    <div class="details-layout" style="margin-top:2rem">
      <div>
        <section class="details-section" style="padding-top:0">
          <h2>About this apartment</h2>
          <p>${i(e.description)}</p>
          ${e.highlights?.length?`<ul class="amenity-grid" style="margin-top:1.2rem">
            ${e.highlights.map(t=>`<li class="amenity">${i(t)}</li>`).join("")}</ul>`:""}
        </section>

        ${e.videos?.length?`<section class="details-section">
          <h2>Video tour</h2>
          ${e.videos.map(t=>`<div style="margin-bottom:1.2rem">
            ${te({src:t.src,title:t.title||`${e.name} video tour`,poster:t.poster||e.images[0]?.src||""})}
            <p class="small" style="margin-top:.5rem">${i(t.title||"Apartment video")}</p></div>`).join("")}
        </section>`:""}

        <section class="details-section">
          <h2>Sleeping arrangements</h2>
          <div class="sleep-grid">
            ${e.beds.map(t=>`<div class="card info-card"><h3 style="font-size:1.05rem">${i(t.room)}</h3>
              <p>${t.count} \xD7 ${i(t.type)}</p></div>`).join("")}
          </div>
          <p style="margin-top:1rem">Maximum occupancy: <strong>${e.maxGuests} guests</strong>.</p>
        </section>

        <section class="details-section">
          <h2>Amenities</h2>
          ${Object.entries(l).map(([t,a])=>`
            <h3 style="font-size:1.05rem;margin-block:1rem .6rem">${i(t)}</h3>
            <ul class="amenity-grid">${a.map(r=>`<li class="amenity">${i(r)}</li>`).join("")}</ul>`).join("")}
        </section>

        <section class="details-section" id="calendar-section">
          <h2>Availability</h2>
          <p class="form-note" id="availability-note" role="status" aria-live="polite">Checking live availability\u2026</p>
          <div id="calendar-slot"></div>
        </section>

        <section class="details-section">
          <h2>Location</h2>
          <p><strong>${i(e.neighbourhood)}, ${i(e.city)}, ${i(e.state)}, ${i(e.country)}</strong></p>
          ${s?`<p style="margin-top:.6rem">${i(s.description)}</p>
            ${s.landmarks?.length?`<h3 style="font-size:1.05rem;margin-block:1rem .5rem">Nearby</h3>
              <ul class="amenity-grid">${s.landmarks.map(t=>`<li class="amenity">${i(t)}</li>`).join("")}</ul>`:""}`:""}
          <div class="map-placeholder map-link-card" style="margin-top:1.2rem">
            <div><strong>${i(H.address)}</strong><p>Open the location in Google Maps for directions.</p>
            <a class="btn btn-primary" href="${e.lat!=null&&e.lng!=null?`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.lat+","+e.lng)}`:i(H.mapsUrl)}" target="_blank" rel="noopener">Open in Google Maps</a></div>
          </div>
          ${Number.isFinite(Number(e.lat))&&Number.isFinite(Number(e.lng))&&e.lat!==null&&e.lng!==null&&e.lat!==""&&e.lng!==""?`
            <div style="margin-top:1rem;border-radius:12px;overflow:hidden;border:1px solid var(--color-border)">
              <iframe title="Apartment location map" width="100%" height="280" style="border:0;display:block" loading="lazy"
                src="https://maps.google.com/maps?q=${Number(e.lat)},${Number(e.lng)}&z=16&output=embed"></iframe>
            </div>`:""}
        </section>

        <details class="details-collapsible">
          <summary>House rules</summary>
          <dl class="kv">
            <dt>Check-in</dt><dd>From ${i(e.checkInTime)}</dd>
            <dt>Check-out</dt><dd>By ${i(e.checkOutTime)}</dd>
            <dt>Smoking</dt><dd>${i(e.houseRules.smoking)}</dd>
            <dt>Pets</dt><dd>${i(e.houseRules.pets)}</dd>
            <dt>Parties</dt><dd>${i(e.houseRules.parties)}</dd>
            <dt>Noise</dt><dd>${i(e.houseRules.noise)}</dd>
            <dt>Maximum guests</dt><dd>${e.maxGuests}</dd>
            <dt>Identification</dt><dd>${i(e.houseRules.idRequired)}</dd>
            <dt>Cancellation</dt><dd>${i(e.cancellationPolicy)}</dd>
          </dl>
        </details>

        <details class="details-collapsible" ${c.length?"open":""}>
          <summary>Guest reviews (${c.length})</summary>
          ${c.length?c.map(t=>`
            <article class="card review-card" style="margin-bottom:1rem">
              <p class="rating">${t.rating} / 5</p>
              <p style="margin-block:.6rem">\u201C${i(t.comment)}\u201D</p>
              <strong>${i(t.guestName)}</strong> <span class="muted small">${W(t.date)}</span>
            </article>`).join(""):`<div class="empty-state"><h3>No reviews yet</h3>
             <p>Reviews from genuine completed stays will appear here.</p></div>`}
        </details>
      </div>

      <aside class="booking-card" aria-label="Booking panel">
        <div class="flex-between">
          <span class="price" style="font-size:1.3rem">${k(e.pricePerNight)} <span>/ night</span></span>
          ${e.discountPercent?`<span class="badge badge-success">${e.discountPercent}% off</span>`:""}
        </div>
        <div class="form-grid">
          <div class="field"><label for="bk-checkin">Check-in</label>
            <input id="bk-checkin" type="date" min="${N()}"></div>
          <div class="field"><label for="bk-checkout">Check-out</label>
            <input id="bk-checkout" type="date" min="${N()}"></div>
        </div>
        <div class="field"><label for="bk-guests">Guests</label>
          <select id="bk-guests">${Array.from({length:e.maxGuests},(t,a)=>`<option value="${a+1}" ${a+1===Math.min(2,e.maxGuests)?"selected":""}>${a+1} guest${a?"s":""}</option>`).join("")}
          </select></div>
        <div class="price-lines" id="price-lines"></div>
        <button class="btn btn-outline btn-block" id="check-availability">Check availability</button>
        <a class="btn btn-primary btn-block" id="book-now" data-no-spa href="${I("booking.html")}?slug=${encodeURIComponent(e.slug)}">Book now</a>
        <p class="form-note" style="text-align:center">No online payment is charged until your stay is confirmed.</p>
      </aside>
    </div>

    ${$.length?`<section class="section" style="padding-bottom:0">
      <div class="section-head"><div><p class="eyebrow">Keep looking</p><h2>Similar apartments</h2></div></div>
      <div class="property-grid">${_($)}</div>
    </section>`:""}
  </div>`,z("[data-gallery]").forEach(t=>t.onclick=()=>j(e.images,+t.dataset.gallery)),v("#view-photos")?.addEventListener("click",()=>j(e.images,0)),V(document,"wishlist-changed",()=>{let t=v("#save-btn");t&&(t.textContent=G.isWishlisted(e.id)?"\u2665 Saved":"\u2661 Save")});let m=v("#bk-checkin"),o=v("#bk-checkout"),b=v("#bk-guests");m.value=A("checkIn"),o.value=A("checkOut"),A("guests")&&(b.value=Math.min(+A("guests"),e.maxGuests)),[m,o].forEach(t=>t.addEventListener("change",()=>{P(),M()})),b?.addEventListener("change",()=>O()),P(),M();let S=v("#availability-note");x.load(e.id).then(t=>{t.ok?S&&(S.hidden=!0):S&&(S.hidden=!1,S.textContent="Live availability could not be checked just now \u2014 your dates are confirmed again when you book."),P(),M()});async function T(){return x.hasFreshData(e)?!0:(await x.load(e.id)).ok}async function p(){if(!m.value||!o.value)return L("Please select check-in and check-out dates."),v("#calendar-section").scrollIntoView({behavior:"smooth"}),!1;let t=await T(),a=x.check(e,m.value,o.value);return a.available?(t||L("We could not re-check availability \u2014 your dates are confirmed when you book."),!0):(L(a.reason||"Those dates are unavailable."),!1)}v("#check-availability").onclick=async()=>{await p()&&L(`Good news \u2014 ${R(D(m.value,o.value),"night")} available for these dates.`)};async function n(t){if(t.preventDefault(),O(),m.value&&o.value){let a=null;try{a=await Promise.race([p(),new Promise(r=>setTimeout(()=>r(null),3e3))])}catch{a=null}if(a===!1)return}s.href=q()}v("#book-now").onclick=n,document.body.classList.add("has-mobile-bar");let h=document.createElement("div");h.className="mobile-booking-bar",h.innerHTML=`<span class="price">${k(e.pricePerNight)} <span>/ night</span></span>
    <a class="btn btn-primary" id="mobile-book" data-no-spa href="${I("booking.html")}?slug=${encodeURIComponent(e.slug)}">Book now</a>`,document.body.append(h),h.querySelector("#mobile-book").onclick=n,O(),U(()=>{h.remove(),document.body.classList.remove("has-mobile-bar")})}}J({targets:[v("#details-root")],loading:"Loading apartment\u2026",errorTitle:"We could not load this apartment",render:ne});
