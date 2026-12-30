import{a as X}from"../chunks/chunk-LS77VCGJ.js";import{a as K}from"../chunks/chunk-KLRACV4D.js";import{d as V,e as U}from"../chunks/chunk-OTPH6PUD.js";import{a as Y}from"../chunks/chunk-NCDZTN4Z.js";import{a as _}from"../chunks/chunk-D2OSALBH.js";import{a as B}from"../chunks/chunk-NX7UJFMM.js";import{a as Q}from"../chunks/chunk-SXJ26JG3.js";import{c as J}from"../chunks/chunk-GI7NFEUG.js";import{e as w,f as C}from"../chunks/chunk-SNSG5X2S.js";import{a as $,b as W,c as R}from"../chunks/chunk-6R5CLFUG.js";import{a as I}from"../chunks/chunk-NOFJAAP6.js";import{a as b,b as z,c as A,d as i,f as E,h as k,j as N,k as G,m as D,r as q}from"../chunks/chunk-WWOLEYUC.js";function j(l,g=0){if(!l?.length)return;let e=g,n=document.createElement("div");n.className="lightbox",n.setAttribute("role","dialog"),n.setAttribute("aria-label","Photo gallery"),n.innerHTML=`<button class="lightbox-btn lightbox-close" aria-label="Close">\u2715</button>
    <button class="lightbox-btn lightbox-prev" aria-label="Previous photo">\u2039</button>
    <img alt="">
    <button class="lightbox-btn lightbox-next" aria-label="Next photo">\u203A</button>
    <div class="lightbox-counter"></div>`,document.body.append(n),document.body.style.overflow="hidden";let p=n.querySelector("img"),y=n.querySelector(".lightbox-counter"),d=(o=0)=>{p.classList.remove("lightbox-photo-enter"),p.offsetWidth,p.dataset.motionDirection=String(o),p.src=k(l[e].src),p.alt=l[e].alt||"",y.textContent=`${e+1} / ${l.length}`,p.classList.add("lightbox-photo-enter")},s=o=>{e=(e+o+l.length)%l.length,d(o)},r=()=>{n.remove(),document.body.style.overflow="",document.removeEventListener("keydown",f)},f=o=>{o.key==="Escape"&&r(),o.key==="ArrowRight"&&s(1),o.key==="ArrowLeft"&&s(-1)};document.addEventListener("keydown",f),U(r),n.querySelector(".lightbox-close").onclick=r,n.querySelector(".lightbox-next").onclick=()=>s(1),n.querySelector(".lightbox-prev").onclick=()=>s(-1),n.addEventListener("click",o=>{o.target===n&&r()});let c=null;n.addEventListener("touchstart",o=>c=o.touches[0].clientX,{passive:!0}),n.addEventListener("touchend",o=>{if(c===null)return;let v=o.changedTouches[0].clientX-c;Math.abs(v)>45&&s(v<0?1:-1),c=null},{passive:!0}),d()}var F=["January","February","March","April","May","June","July","August","September","October","November","December"],Z=["Su","Mo","Tu","We","Th","Fr","Sa"];function ee(l,{apartment:g,checkIn:e="",checkOut:n="",onChange:p}){if(!l)return;let y=new Date,d=new Date(y.getFullYear(),y.getMonth(),1),s=e,r=n;function f(){let o=d.getFullYear(),v=d.getMonth(),M=new Date(o,v,1).getDay(),O=new Date(o,v+1,0).getDate(),x=d>new Date(y.getFullYear(),y.getMonth(),1),P=Z.map(t=>`<div class="calendar-dow">${t}</div>`).join("");for(let t=0;t<M;t++)P+="<div></div>";for(let t=1;t<=O;t++){let u=G(new Date(o,v,t)),H=w.isDateAvailable(g,u),T=u===s||u===r,h=s&&r&&u>s&&u<r;P+=`<button type="button" class="calendar-day ${T?"selected":""} ${h?"in-range":""}"
        data-date="${u}" ${!H&&u!==r?"disabled":""}
        aria-label="${u}${H?"":", unavailable"}">${t}</button>`}l.innerHTML=`<div class="calendar">
      <div class="calendar-head">
        <h3 aria-live="polite">${F[v]} ${o}</h3>
        <div class="calendar-nav">
          <button type="button" data-nav="-1" ${x?"":"disabled"} aria-label="Previous month">\u2039</button>
          <button type="button" data-nav="1" aria-label="Next month">\u203A</button>
        </div>
      </div>
      <div class="calendar-grid" role="grid" aria-label="Available nights, ${F[v]} ${o}">${P}</div>
      <div class="calendar-legend">
        <span>\u25CF Selected</span><span><s>${y.getDate()}</s> Unavailable / past</span>
        <span>Minimum stay: ${g.minStay||1} night(s)</span>
      </div>
      <p class="form-note" style="margin-top:.6rem">Select your check-in and check-out dates.</p>
    </div>`,l.querySelectorAll("[data-nav]").forEach(t=>t.onclick=()=>{d=new Date(d.getFullYear(),d.getMonth()+ +t.dataset.nav,1),f()}),l.querySelectorAll("[data-date]").forEach(t=>t.onclick=()=>c(t.dataset.date));let m=[...l.querySelectorAll("[data-date]")],L=m.find(t=>t.dataset.date===s)||m.find(t=>!t.disabled)||m[0];m.forEach(t=>{t.tabIndex=t===L?0:-1}),l.querySelector(".calendar-grid").addEventListener("keydown",t=>{let u=t.target.closest("[data-date]");if(!u)return;let H=m.indexOf(u),T={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[t.key];if(T!=null){t.preventDefault();let h=H+T;for(;h>=0&&h<m.length&&m[h].disabled;)h+=T>0?1:-1;h>=0&&h<m.length&&(m.forEach(S=>{S.tabIndex=-1}),m[h].tabIndex=0,m[h].focus());return}if(t.key==="Home"||t.key==="End"){t.preventDefault();let h=t.key==="Home"?m.find(S=>!S.disabled):[...m].reverse().find(S=>!S.disabled);m.forEach(S=>{S.tabIndex=-1}),h&&(h.tabIndex=0,h.focus());return}if(t.key==="PageUp"||t.key==="PageDown"){t.preventDefault();let h=t.key==="PageUp"?-1:1;d=new Date(d.getFullYear(),d.getMonth()+h,1),f(),l.querySelector("[data-date]:not([disabled])")?.focus()}})}function c(o){if(!(o<N())){if(!s||s&&r||o<=s)s=o,r="";else{let v=w.check(g,s,o);v.available?r=o:(I(v.reason),s=o,r="")}f(),p?.({checkIn:s,checkOut:r,nights:s&&r?D(s,r):0})}}return f(),{getSelection:()=>({checkIn:s,checkOut:r})}}var ae=/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{6,})/i,ie=/vimeo\.com\/(?:video\/)?(\d+)/i;function oe(l){let g=String(l||"").trim();if(!g)return{kind:"none",id:""};let e=g.match(ae);if(e)return{kind:"youtube",id:e[1]};let n=g.match(ie);return n?{kind:"vimeo",id:n[1]}:{kind:"file",id:g}}function te({src:l,title:g="Video tour",poster:e="",id:n=""}={}){let{kind:p,id:y}=oe(l),d=i(g);return p==="youtube"?`<div class="video-frame"><iframe
      src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(y)}?rel=0"
      title="${d}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>`:p==="vimeo"?`<div class="video-frame"><iframe
      src="https://player.vimeo.com/video/${encodeURIComponent(y)}"
      title="${d}" loading="lazy" allow="autoplay; fullscreen; picture-in-picture"
      referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>`:p==="none"?"":`<div class="video-frame"><video${n?` id="${i(n)}"`:""} controls preload="none"${e?` poster="${i(k(e))}"`:""}>
    <source src="${i(k(y))}" type="video/mp4">
    Your browser does not support video playback.
  </video></div>`}function ne(){let l=b("#details-root"),g=C.getBySlug(A("slug"))||C.getById(A("id"));if(!g)l.innerHTML=`<div class="container section"><div class="empty-state">
    <h3>Apartment not found</h3>
    <p>This apartment may have been removed, or the link is incorrect.</p>
    <a class="btn btn-primary" href="${E("apartments.html")}">Browse all apartments</a>
  </div></div>`;else{let M=function(){let a=c.value&&o.value?D(c.value,o.value):0,t=C.quote(e,Math.max(a,0));return b("#price-lines").innerHTML=a>0?`
      <div><span>${$(t.nightly)} \xD7 ${R(a,"night")}</span><span>${$(t.subtotal)}</span></div>
      ${t.discount?`<div><span>Discount (${e.discountPercent}%)</span><span>\u2212${$(t.discount)}</span></div>`:""}
      ${t.cleaning?`<div><span>Cleaning fee</span><span>${$(t.cleaning)}</span></div>`:""}
      ${t.deposit?`<div><span>Refundable deposit (payable separately)</span><span>${$(t.deposit)}</span></div>`:""}
      <div class="price-total"><span>Estimated total</span><span>${$(t.total)}</span></div>`:'<p class="form-note">Select check-in and check-out dates to see the total price.</p>',a},O=function(){ee(b("#calendar-slot"),{apartment:e,checkIn:c.value,checkOut:o.value,onChange:({checkIn:a,checkOut:t})=>{c.value=a,o.value=t,M()}})},e=g,n=Y.getById(e.locationId);K.view(e),document.title=`${e.name} \u2014 ${e.neighbourhood}, ${e.city} | ${q.businessName}`,b('meta[name="description"]')?.setAttribute("content",`${e.propertyType} in ${e.neighbourhood}, ${e.city}. Sleeps ${e.maxGuests}. ${$(e.pricePerNight)} per night.`);let p=document.createElement("script");p.type="application/ld+json",p.textContent=JSON.stringify({"@context":"https://schema.org","@type":"Apartment",name:e.name,description:e.description,address:{"@type":"PostalAddress",addressLocality:e.city,addressRegion:e.state,addressCountry:e.country},numberOfBedrooms:e.bedrooms,numberOfBathroomsTotal:e.bathrooms,occupancy:{"@type":"QuantitativeValue",maxValue:e.maxGuests}}),document.head.append(p);let y=B.isWishlisted(e.id),d=e.bedrooms===0?"Studio":R(e.bedrooms,"bedroom"),s={};e.amenities.forEach(a=>{let t=X[a];t&&(s[t.category]||=[]).push(t.label)});let r=Q.filter(a=>a.apartmentId===e.id),f=C.similar(e);l.innerHTML=`<div class="container">
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="../index.html">Home</a> <span>\u203A</span>
      <a href="${E("apartments.html")}">Apartments</a> <span>\u203A</span>
      ${n?`<a href="${E("location-details.html")}?slug=${n.slug}">${i(n.name)}</a> <span>\u203A</span>`:""}
      <span aria-current="page">${i(e.name)}</span>
    </nav>

    <div class="flex-between" style="align-items:start">
      <div>
        <h1 style="font-size:clamp(1.8rem,4vw,2.6rem)">${i(e.name)}</h1>
        <p style="margin-top:.4rem">${i(e.neighbourhood)}, ${i(e.city)}, ${i(e.state)}
          \xB7 ${i(e.propertyType)} \xB7 ${d} \xB7 ${R(e.bathrooms,"bathroom")} \xB7 Sleeps ${e.maxGuests}
          ${e.rating?` \xB7 <span class="rating">${e.rating} (${e.reviewCount} reviews)</span>`:""}</p>
      </div>
      <div style="display:flex;gap:.6rem;flex-wrap:wrap">
        <button class="btn btn-outline btn-sm" data-wishlist="${e.id}" id="save-btn">${y?"\u2665 Saved":"\u2661 Save"}</button>
        <button class="btn btn-outline btn-sm" data-share>Share</button>
      </div>
    </div>

    <div class="apt-gallery" style="margin-top:1.4rem">
      ${e.images?.length?`
        <img class="apt-gallery-main" data-gallery="0" src="${k(e.images[0].src)}" alt="${i(e.images[0].alt)}">
        ${e.images.length>1?`<div class="apt-gallery-thumbs">
          ${e.images.slice(1,5).map((a,t)=>{let u=t===3&&e.images.length>5?e.images.length-5:0;return`<button type="button" class="apt-gallery-thumb" data-gallery="${t+1}" aria-label="View photo ${t+2}">
              <img src="${k(a.src)}" alt="${i(a.alt)}" loading="lazy">
              ${u>0?`<span class="apt-gallery-more">+${u}</span>`:""}
            </button>`}).join("")}
        </div>`:""}`:'<div class="empty-state"><h3>Photos coming soon</h3></div>'}
    </div>

    <div class="details-layout" style="margin-top:2rem">
      <div>
        <section class="details-section" style="padding-top:0">
          <h2>About this apartment</h2>
          <p>${i(e.description)}</p>
          ${e.highlights?.length?`<ul class="amenity-grid" style="margin-top:1.2rem">
            ${e.highlights.map(a=>`<li class="amenity">${i(a)}</li>`).join("")}</ul>`:""}
        </section>

        ${e.videos?.length?`<section class="details-section">
          <h2>Video tour</h2>
          ${e.videos.map(a=>`<div style="margin-bottom:1.2rem">
            ${te({src:a.src,title:a.title||`${e.name} video tour`,poster:a.poster||e.images[0]?.src||""})}
            <p class="small" style="margin-top:.5rem">${i(a.title||"Apartment video")}</p></div>`).join("")}
        </section>`:""}

        <section class="details-section">
          <h2>Sleeping arrangements</h2>
          <div class="sleep-grid">
            ${e.beds.map(a=>`<div class="card info-card"><h3 style="font-size:1.05rem">${i(a.room)}</h3>
              <p>${a.count} \xD7 ${i(a.type)}</p></div>`).join("")}
          </div>
          <p style="margin-top:1rem">Maximum occupancy: <strong>${e.maxGuests} guests</strong>.</p>
        </section>

        <section class="details-section">
          <h2>Amenities</h2>
          ${Object.entries(s).map(([a,t])=>`
            <h3 style="font-size:1.05rem;margin-block:1rem .6rem">${i(a)}</h3>
            <ul class="amenity-grid">${t.map(u=>`<li class="amenity">${i(u)}</li>`).join("")}</ul>`).join("")}
        </section>

        <section class="details-section" id="calendar-section">
          <h2>Availability</h2>
          <p class="form-note" id="availability-note" role="status" aria-live="polite">Checking live availability\u2026</p>
          <div id="calendar-slot"></div>
        </section>

        <section class="details-section">
          <h2>Location</h2>
          <p><strong>${i(e.neighbourhood)}, ${i(e.city)}, ${i(e.state)}, ${i(e.country)}</strong></p>
          ${n?`<p style="margin-top:.6rem">${i(n.description)}</p>
            ${n.landmarks?.length?`<h3 style="font-size:1.05rem;margin-block:1rem .5rem">Nearby</h3>
              <ul class="amenity-grid">${n.landmarks.map(a=>`<li class="amenity">${i(a)}</li>`).join("")}</ul>`:""}`:""}
          <div class="map-placeholder map-link-card" style="margin-top:1.2rem">
            <div><strong>${i(q.address)}</strong><p>Open the location in Google Maps for directions.</p>
            <a class="btn btn-primary" href="${e.lat!=null&&e.lng!=null?`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.lat+","+e.lng)}`:i(q.mapsUrl)}" target="_blank" rel="noopener">Open in Google Maps</a></div>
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

        <details class="details-collapsible" ${r.length?"open":""}>
          <summary>Guest reviews (${r.length})</summary>
          ${r.length?r.map(a=>`
            <article class="card review-card" style="margin-bottom:1rem">
              <p class="rating">${a.rating} / 5</p>
              <p style="margin-block:.6rem">\u201C${i(a.comment)}\u201D</p>
              <strong>${i(a.guestName)}</strong> <span class="muted small">${W(a.date)}</span>
            </article>`).join(""):`<div class="empty-state"><h3>No reviews yet</h3>
             <p>Reviews from genuine completed stays will appear here.</p></div>`}
        </details>
      </div>

      <aside class="booking-card" aria-label="Booking panel">
        <div class="flex-between">
          <span class="price" style="font-size:1.3rem">${$(e.pricePerNight)} <span>/ night</span></span>
          ${e.discountPercent?`<span class="badge badge-success">${e.discountPercent}% off</span>`:""}
        </div>
        <div class="form-grid">
          <div class="field"><label for="bk-checkin">Check-in</label>
            <input id="bk-checkin" type="date" min="${N()}"></div>
          <div class="field"><label for="bk-checkout">Check-out</label>
            <input id="bk-checkout" type="date" min="${N()}"></div>
        </div>
        <div class="field"><label for="bk-guests">Guests</label>
          <select id="bk-guests">${Array.from({length:e.maxGuests},(a,t)=>`<option value="${t+1}" ${t+1===Math.min(2,e.maxGuests)?"selected":""}>${t+1} guest${t?"s":""}</option>`).join("")}
          </select></div>
        <div class="price-lines" id="price-lines"></div>
        <button class="btn btn-outline btn-block" id="check-availability">Check availability</button>
        <a class="btn btn-primary btn-block" id="book-now" data-no-spa href="${E("booking.html")}?slug=${encodeURIComponent(e.slug)}">Book now</a>
        <p class="form-note" style="text-align:center">No online payment is charged until your stay is confirmed.</p>
      </aside>
    </div>

    ${f.length?`<section class="section" style="padding-bottom:0">
      <div class="section-head"><div><p class="eyebrow">Keep looking</p><h2>Similar apartments</h2></div></div>
      <div class="property-grid">${_(f)}</div>
    </section>`:""}
  </div>`,z("[data-gallery]").forEach(a=>a.onclick=()=>j(e.images,+a.dataset.gallery)),b("#view-photos")?.addEventListener("click",()=>j(e.images,0)),V(document,"wishlist-changed",()=>{let a=b("#save-btn");a&&(a.textContent=B.isWishlisted(e.id)?"\u2665 Saved":"\u2661 Save")});let c=b("#bk-checkin"),o=b("#bk-checkout"),v=b("#bk-guests");c.value=A("checkIn"),o.value=A("checkOut"),A("guests")&&(v.value=Math.min(+A("guests"),e.maxGuests)),[c,o].forEach(a=>a.addEventListener("change",()=>{O(),M()})),O(),M();let x=b("#availability-note");w.load(e.id).then(a=>{a.ok?x&&(x.hidden=!0):x&&(x.hidden=!1,x.textContent="Live availability could not be checked just now \u2014 your dates are confirmed again when you book."),O(),M()});async function P(){return w.hasFreshData(e)?!0:(await w.load(e.id)).ok}async function m(){if(!c.value||!o.value)return I("Please select check-in and check-out dates."),b("#calendar-section").scrollIntoView({behavior:"smooth"}),!1;let a=await P(),t=w.check(e,c.value,o.value);return t.available?(a||I("We could not re-check availability \u2014 your dates are confirmed when you book."),!0):(I(t.reason||"Those dates are unavailable."),!1)}b("#check-availability").onclick=async()=>{await m()&&I(`Good news \u2014 ${R(D(c.value,o.value),"night")} available for these dates.`)},b("#book-now").onclick=async a=>{a.preventDefault();let t=new URLSearchParams({slug:e.slug,guests:v?.value||"2"});if(c?.value&&o?.value){if(!await m())return;t.set("checkIn",c.value),t.set("checkOut",o.value)}n.href=`${E("booking.html")}?${t}`},document.body.classList.add("has-mobile-bar");let L=document.createElement("div");L.className="mobile-booking-bar",L.innerHTML=`<span class="price">${$(e.pricePerNight)} <span>/ night</span></span>
    <a class="btn btn-primary" id="mobile-book" data-no-spa href="${E("booking.html")}?slug=${encodeURIComponent(e.slug)}">Book now</a>`,document.body.append(L),U(()=>{L.remove(),document.body.classList.remove("has-mobile-bar")})}}J({targets:[b("#details-root")],loading:"Loading apartment\u2026",errorTitle:"We could not load this apartment",render:ne});
