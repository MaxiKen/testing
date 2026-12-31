import{a as X}from"../chunks/chunk-LS77VCGJ.js";import{a as K}from"../chunks/chunk-KLRACV4D.js";import{d as V,e as R}from"../chunks/chunk-OTPH6PUD.js";import{a as Y}from"../chunks/chunk-NCDZTN4Z.js";import{a as _}from"../chunks/chunk-D2OSALBH.js";import{a as B}from"../chunks/chunk-NX7UJFMM.js";import{a as Q}from"../chunks/chunk-SXJ26JG3.js";import{c as J}from"../chunks/chunk-GI7NFEUG.js";import{e as x,f as P}from"../chunks/chunk-SNSG5X2S.js";import{a as k,b as W,c as T}from"../chunks/chunk-6R5CLFUG.js";import{a as L}from"../chunks/chunk-NOFJAAP6.js";import{a as v,b as z,c as A,d as a,f as I,h as w,j as N,k as q,m as D,r as C}from"../chunks/chunk-WWOLEYUC.js";function G(c,b=0){if(!c?.length)return;let e=b,s=document.createElement("div");s.className="lightbox",s.setAttribute("role","dialog"),s.setAttribute("aria-label","Photo gallery"),s.innerHTML=`<button class="lightbox-btn lightbox-close" aria-label="Close">\u2715</button>
    <button class="lightbox-btn lightbox-prev" aria-label="Previous photo">\u2039</button>
    <img alt="">
    <button class="lightbox-btn lightbox-next" aria-label="Next photo">\u203A</button>
    <div class="lightbox-counter"></div>`,document.body.append(s),document.body.style.overflow="hidden";let p=s.querySelector("img"),y=s.querySelector(".lightbox-counter"),u=(i=0)=>{p.classList.remove("lightbox-photo-enter"),p.offsetWidth,p.dataset.motionDirection=String(i),p.src=w(c[e].src),p.alt=c[e].alt||"",y.textContent=`${e+1} / ${c.length}`,p.classList.add("lightbox-photo-enter")},r=i=>{e=(e+i+c.length)%c.length,u(i)},l=()=>{s.remove(),document.body.style.overflow="",document.removeEventListener("keydown",$)},$=i=>{i.key==="Escape"&&l(),i.key==="ArrowRight"&&r(1),i.key==="ArrowLeft"&&r(-1)};document.addEventListener("keydown",$),R(l),s.querySelector(".lightbox-close").onclick=l,s.querySelector(".lightbox-next").onclick=()=>r(1),s.querySelector(".lightbox-prev").onclick=()=>r(-1),s.addEventListener("click",i=>{i.target===s&&l()});let m=null;s.addEventListener("touchstart",i=>m=i.touches[0].clientX,{passive:!0}),s.addEventListener("touchend",i=>{if(m===null)return;let h=i.changedTouches[0].clientX-m;Math.abs(h)>45&&r(h<0?1:-1),m=null},{passive:!0}),u()}var j=["January","February","March","April","May","June","July","August","September","October","November","December"],Z=["Su","Mo","Tu","We","Th","Fr","Sa"];function ee(c,{apartment:b,checkIn:e="",checkOut:s="",onChange:p}){if(!c)return;let y=new Date,u=new Date(y.getFullYear(),y.getMonth(),1),r=e,l=s;function $(){let i=u.getFullYear(),h=u.getMonth(),H=new Date(i,h,1).getDay(),O=new Date(i,h+1,0).getDate(),M=u>new Date(y.getFullYear(),y.getMonth(),1),S=Z.map(o=>`<div class="calendar-dow">${o}</div>`).join("");for(let o=0;o<H;o++)S+="<div></div>";for(let o=1;o<=O;o++){let t=q(new Date(i,h,o)),n=x.isDateAvailable(b,t),f=t===r||t===l,g=r&&l&&t>r&&t<l;S+=`<button type="button" class="calendar-day ${f?"selected":""} ${g?"in-range":""}"
        data-date="${t}" ${!n&&t!==l?"disabled":""}
        aria-label="${t}${n?"":", unavailable"}">${o}</button>`}c.innerHTML=`<div class="calendar">
      <div class="calendar-head">
        <h3 aria-live="polite">${j[h]} ${i}</h3>
        <div class="calendar-nav">
          <button type="button" data-nav="-1" ${M?"":"disabled"} aria-label="Previous month">\u2039</button>
          <button type="button" data-nav="1" aria-label="Next month">\u203A</button>
        </div>
      </div>
      <div class="calendar-grid" role="grid" aria-label="Available nights, ${j[h]} ${i}">${S}</div>
      <div class="calendar-legend">
        <span>\u25CF Selected</span><span><s>${y.getDate()}</s> Unavailable / past</span>
        <span>Minimum stay: ${b.minStay||1} night(s)</span>
      </div>
      <p class="form-note" style="margin-top:.6rem">Select your check-in and check-out dates.</p>
    </div>`,c.querySelectorAll("[data-nav]").forEach(o=>o.onclick=()=>{u=new Date(u.getFullYear(),u.getMonth()+ +o.dataset.nav,1),$()}),c.querySelectorAll("[data-date]").forEach(o=>o.onclick=()=>m(o.dataset.date));let d=[...c.querySelectorAll("[data-date]")],U=d.find(o=>o.dataset.date===r)||d.find(o=>!o.disabled)||d[0];d.forEach(o=>{o.tabIndex=o===U?0:-1}),c.querySelector(".calendar-grid").addEventListener("keydown",o=>{let t=o.target.closest("[data-date]");if(!t)return;let n=d.indexOf(t),f={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[o.key];if(f!=null){o.preventDefault();let g=n+f;for(;g>=0&&g<d.length&&d[g].disabled;)g+=f>0?1:-1;g>=0&&g<d.length&&(d.forEach(E=>{E.tabIndex=-1}),d[g].tabIndex=0,d[g].focus());return}if(o.key==="Home"||o.key==="End"){o.preventDefault();let g=o.key==="Home"?d.find(E=>!E.disabled):[...d].reverse().find(E=>!E.disabled);d.forEach(E=>{E.tabIndex=-1}),g&&(g.tabIndex=0,g.focus());return}if(o.key==="PageUp"||o.key==="PageDown"){o.preventDefault();let g=o.key==="PageUp"?-1:1;u=new Date(u.getFullYear(),u.getMonth()+g,1),$(),c.querySelector("[data-date]:not([disabled])")?.focus()}})}function m(i){if(!(i<N())){if(!r||r&&l||i<=r)r=i,l="";else{let h=x.check(b,r,i);h.available?l=i:(L(h.reason),r=i,l="")}$(),p?.({checkIn:r,checkOut:l,nights:r&&l?D(r,l):0})}}return $(),{getSelection:()=>({checkIn:r,checkOut:l})}}var ae=/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{6,})/i,ie=/vimeo\.com\/(?:video\/)?(\d+)/i;function oe(c){let b=String(c||"").trim();if(!b)return{kind:"none",id:""};let e=b.match(ae);if(e)return{kind:"youtube",id:e[1]};let s=b.match(ie);return s?{kind:"vimeo",id:s[1]}:{kind:"file",id:b}}function te({src:c,title:b="Video tour",poster:e="",id:s=""}={}){let{kind:p,id:y}=oe(c),u=a(b);return p==="youtube"?`<div class="video-frame"><iframe
      src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(y)}?rel=0"
      title="${u}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>`:p==="vimeo"?`<div class="video-frame"><iframe
      src="https://player.vimeo.com/video/${encodeURIComponent(y)}"
      title="${u}" loading="lazy" allow="autoplay; fullscreen; picture-in-picture"
      referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>`:p==="none"?"":`<div class="video-frame"><video${s?` id="${a(s)}"`:""} controls preload="none"${e?` poster="${a(w(e))}"`:""}>
    <source src="${a(w(y))}" type="video/mp4">
    Your browser does not support video playback.
  </video></div>`}function ne(){let c=v("#details-root"),b=P.getBySlug(A("slug"))||P.getById(A("id"));if(!b)c.innerHTML=`<div class="container section"><div class="empty-state">
    <h3>Apartment not found</h3>
    <p>This apartment may have been removed, or the link is incorrect.</p>
    <a class="btn btn-primary" href="${I("apartments.html")}">Browse all apartments</a>
  </div></div>`;else{let H=function(){let t=new URLSearchParams({slug:e.slug});return h?.value&&t.set("guests",h.value),m?.value&&t.set("checkIn",m.value),i?.value&&t.set("checkOut",i.value),`${I("booking.html")}?${t}`},O=function(){let t=H();["#book-now","#mobile-book"].forEach(n=>{let f=v(n);f&&(f.href=t)})},M=function(){let t=m.value&&i.value?D(m.value,i.value):0,n=P.quote(e,Math.max(t,0));return v("#price-lines").innerHTML=t>0?`
      <div><span>${k(n.nightly)} \xD7 ${T(t,"night")}</span><span>${k(n.subtotal)}</span></div>
      ${n.discount?`<div><span>Discount (${e.discountPercent}%)</span><span>\u2212${k(n.discount)}</span></div>`:""}
      ${n.cleaning?`<div><span>Cleaning fee</span><span>${k(n.cleaning)}</span></div>`:""}
      ${n.deposit?`<div><span>Refundable deposit (payable separately)</span><span>${k(n.deposit)}</span></div>`:""}
      <div class="price-total"><span>Estimated total</span><span>${k(n.total)}</span></div>`:'<p class="form-note">Select check-in and check-out dates to see the total price.</p>',O(),t},S=function(){ee(v("#calendar-slot"),{apartment:e,checkIn:m.value,checkOut:i.value,onChange:({checkIn:t,checkOut:n})=>{m.value=t,i.value=n,M()}})},e=b,s=Y.getById(e.locationId);K.view(e),document.title=`${e.name} \u2014 ${e.neighbourhood}, ${e.city} | ${C.businessName}`,v('meta[name="description"]')?.setAttribute("content",`${e.propertyType} in ${e.neighbourhood}, ${e.city}. Sleeps ${e.maxGuests}. ${k(e.pricePerNight)} per night.`);let p=document.createElement("script");p.type="application/ld+json",p.textContent=JSON.stringify({"@context":"https://schema.org","@type":"Apartment",name:e.name,description:e.description,address:{"@type":"PostalAddress",addressLocality:e.city,addressRegion:e.state,addressCountry:e.country},numberOfBedrooms:e.bedrooms,numberOfBathroomsTotal:e.bathrooms,occupancy:{"@type":"QuantitativeValue",maxValue:e.maxGuests}}),document.head.append(p);let y=B.isWishlisted(e.id),u=e.bedrooms===0?"Studio":T(e.bedrooms,"bedroom"),r={};e.amenities.forEach(t=>{let n=X[t];n&&(r[n.category]||=[]).push(n.label)});let l=Q.filter(t=>t.apartmentId===e.id),$=P.similar(e);c.innerHTML=`<div class="container">
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="../index.html">Home</a> <span>\u203A</span>
      <a href="${I("apartments.html")}">Apartments</a> <span>\u203A</span>
      ${s?`<a href="${I("location-details.html")}?slug=${s.slug}">${a(s.name)}</a> <span>\u203A</span>`:""}
      <span aria-current="page">${a(e.name)}</span>
    </nav>

    <div class="flex-between" style="align-items:start">
      <div>
        <h1 style="font-size:clamp(1.8rem,4vw,2.6rem)">${a(e.name)}</h1>
        <p style="margin-top:.4rem">${a(e.neighbourhood)}, ${a(e.city)}, ${a(e.state)}
          \xB7 ${a(e.propertyType)} \xB7 ${u} \xB7 ${T(e.bathrooms,"bathroom")} \xB7 Sleeps ${e.maxGuests}
          ${e.rating?` \xB7 <span class="rating">${e.rating} (${e.reviewCount} reviews)</span>`:""}</p>
      </div>
      <div style="display:flex;gap:.6rem;flex-wrap:wrap">
        <button class="btn btn-outline btn-sm" data-wishlist="${e.id}" id="save-btn">${y?"\u2665 Saved":"\u2661 Save"}</button>
        <button class="btn btn-outline btn-sm" data-share>Share</button>
      </div>
    </div>

    <div class="apt-gallery" style="margin-top:1.4rem">
      ${e.images?.length?`
        <img class="apt-gallery-main" data-gallery="0" src="${w(e.images[0].src)}" alt="${a(e.images[0].alt)}">
        ${e.images.length>1?`<div class="apt-gallery-thumbs">
          ${e.images.slice(1,5).map((t,n)=>{let f=n===3&&e.images.length>5?e.images.length-5:0;return`<button type="button" class="apt-gallery-thumb" data-gallery="${n+1}" aria-label="View photo ${n+2}">
              <img src="${w(t.src)}" alt="${a(t.alt)}" loading="lazy">
              ${f>0?`<span class="apt-gallery-more">+${f}</span>`:""}
            </button>`}).join("")}
        </div>`:""}`:'<div class="empty-state"><h3>Photos coming soon</h3></div>'}
    </div>

    <div class="details-layout" style="margin-top:2rem">
      <div>
        <section class="details-section" style="padding-top:0">
          <h2>About this apartment</h2>
          <p>${a(e.description)}</p>
          ${e.highlights?.length?`<ul class="amenity-grid" style="margin-top:1.2rem">
            ${e.highlights.map(t=>`<li class="amenity">${a(t)}</li>`).join("")}</ul>`:""}
        </section>

        ${e.videos?.length?`<section class="details-section">
          <h2>Video tour</h2>
          ${e.videos.map(t=>`<div style="margin-bottom:1.2rem">
            ${te({src:t.src,title:t.title||`${e.name} video tour`,poster:t.poster||e.images[0]?.src||""})}
            <p class="small" style="margin-top:.5rem">${a(t.title||"Apartment video")}</p></div>`).join("")}
        </section>`:""}

        <section class="details-section">
          <h2>Sleeping arrangements</h2>
          <div class="sleep-grid">
            ${e.beds.map(t=>`<div class="card info-card"><h3 style="font-size:1.05rem">${a(t.room)}</h3>
              <p>${t.count} \xD7 ${a(t.type)}</p></div>`).join("")}
          </div>
          <p style="margin-top:1rem">Maximum occupancy: <strong>${e.maxGuests} guests</strong>.</p>
        </section>

        <section class="details-section">
          <h2>Amenities</h2>
          ${Object.entries(r).map(([t,n])=>`
            <h3 style="font-size:1.05rem;margin-block:1rem .6rem">${a(t)}</h3>
            <ul class="amenity-grid">${n.map(f=>`<li class="amenity">${a(f)}</li>`).join("")}</ul>`).join("")}
        </section>

        <section class="details-section" id="calendar-section">
          <h2>Availability</h2>
          <p class="form-note" id="availability-note" role="status" aria-live="polite">Checking live availability\u2026</p>
          <div id="calendar-slot"></div>
        </section>

        <section class="details-section">
          <h2>Location</h2>
          <p><strong>${a(e.neighbourhood)}, ${a(e.city)}, ${a(e.state)}, ${a(e.country)}</strong></p>
          ${s?`<p style="margin-top:.6rem">${a(s.description)}</p>
            ${s.landmarks?.length?`<h3 style="font-size:1.05rem;margin-block:1rem .5rem">Nearby</h3>
              <ul class="amenity-grid">${s.landmarks.map(t=>`<li class="amenity">${a(t)}</li>`).join("")}</ul>`:""}`:""}
          <div class="map-placeholder map-link-card" style="margin-top:1.2rem">
            <div><strong>${a(C.address)}</strong><p>Open the location in Google Maps for directions.</p>
            <a class="btn btn-primary" href="${e.lat!=null&&e.lng!=null?`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.lat+","+e.lng)}`:a(C.mapsUrl)}" target="_blank" rel="noopener">Open in Google Maps</a></div>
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
            <dt>Check-in</dt><dd>From ${a(e.checkInTime)}</dd>
            <dt>Check-out</dt><dd>By ${a(e.checkOutTime)}</dd>
            <dt>Smoking</dt><dd>${a(e.houseRules.smoking)}</dd>
            <dt>Pets</dt><dd>${a(e.houseRules.pets)}</dd>
            <dt>Parties</dt><dd>${a(e.houseRules.parties)}</dd>
            <dt>Noise</dt><dd>${a(e.houseRules.noise)}</dd>
            <dt>Maximum guests</dt><dd>${e.maxGuests}</dd>
            <dt>Identification</dt><dd>${a(e.houseRules.idRequired)}</dd>
            <dt>Cancellation</dt><dd>${a(e.cancellationPolicy)}</dd>
          </dl>
        </details>

        <details class="details-collapsible" ${l.length?"open":""}>
          <summary>Guest reviews (${l.length})</summary>
          ${l.length?l.map(t=>`
            <article class="card review-card" style="margin-bottom:1rem">
              <p class="rating">${t.rating} / 5</p>
              <p style="margin-block:.6rem">\u201C${a(t.comment)}\u201D</p>
              <strong>${a(t.guestName)}</strong> <span class="muted small">${W(t.date)}</span>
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
          <select id="bk-guests">${Array.from({length:e.maxGuests},(t,n)=>`<option value="${n+1}" ${n+1===Math.min(2,e.maxGuests)?"selected":""}>${n+1} guest${n?"s":""}</option>`).join("")}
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
  </div>`,z("[data-gallery]").forEach(t=>t.onclick=()=>G(e.images,+t.dataset.gallery)),v("#view-photos")?.addEventListener("click",()=>G(e.images,0)),V(document,"wishlist-changed",()=>{let t=v("#save-btn");t&&(t.textContent=B.isWishlisted(e.id)?"\u2665 Saved":"\u2661 Save")});let m=v("#bk-checkin"),i=v("#bk-checkout"),h=v("#bk-guests");m.value=A("checkIn"),i.value=A("checkOut"),A("guests")&&(h.value=Math.min(+A("guests"),e.maxGuests)),[m,i].forEach(t=>t.addEventListener("change",()=>{S(),M()})),h?.addEventListener("change",()=>O()),S(),M();let d=v("#availability-note");x.load(e.id).then(t=>{t.ok?d&&(d.hidden=!0):d&&(d.hidden=!1,d.textContent="Live availability could not be checked just now \u2014 your dates are confirmed again when you book."),S(),M()});async function U(){return x.hasFreshData(e)?!0:(await x.load(e.id)).ok}async function F(){if(!m.value||!i.value)return L("Please select check-in and check-out dates."),v("#calendar-section").scrollIntoView({behavior:"smooth"}),!1;let t=await U(),n=x.check(e,m.value,i.value);return n.available?(t||L("We could not re-check availability \u2014 your dates are confirmed when you book."),!0):(L(n.reason||"Those dates are unavailable."),!1)}v("#check-availability").onclick=async()=>{await F()&&L(`Good news \u2014 ${T(D(m.value,i.value),"night")} available for these dates.`)},document.body.classList.add("has-mobile-bar");let o=document.createElement("div");o.className="mobile-booking-bar",o.innerHTML=`<span class="price">${k(e.pricePerNight)} <span>/ night</span></span>
    <a class="btn btn-primary" id="mobile-book" data-no-spa href="${I("booking.html")}?slug=${encodeURIComponent(e.slug)}">Book now</a>`,document.body.append(o),O(),R(()=>{o.remove(),document.body.classList.remove("has-mobile-bar")})}}J({targets:[v("#details-root")],loading:"Loading apartment\u2026",errorTitle:"We could not load this apartment",render:ne});
