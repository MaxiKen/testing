import{a as y,b as w}from"../chunks/chunk-T3G3WJTI.js";import{a as $}from"../chunks/chunk-ROI7HWJH.js";import{a as L}from"../chunks/chunk-KKR55Q5R.js";import"../chunks/chunk-NX7UJFMM.js";import{a as g,b as S}from"../chunks/chunk-2Y7JNO2H.js";import{c as b}from"../chunks/chunk-NGJUNKFI.js";import{g as d}from"../chunks/chunk-6DP2I6QE.js";import"../chunks/chunk-JIFZGZO2.js";import"../chunks/chunk-RMOMYZTA.js";import{a as e,d as o,f as v,h as u}from"../chunks/chunk-64C3AGML.js";var H=e("#home-search");H&&(H.innerHTML=w(),y());function M(){let n=e("#home-reviews");if(!n)return;let r=e("#reviews-section"),s=g.length>0;r&&(r.hidden=!s),n.innerHTML=s?`<div class="grid-3">${g.slice(0,3).map(i=>`
        <article class="card review-card">
          <p class="rating">${i.rating} / 5</p>
          <p style="margin-block:.7rem">\u201C${o(i.comment)}\u201D</p>
          <strong>${o(i.guestName)}</strong>
        </article>`).join("")}</div>`:""}M();S(M);function T(){let n=d.getAll(),r=$.getBookable(),s=new Set(n.map(a=>(a.neighbourhood||a.locationId||"").trim().toLowerCase()).filter(Boolean));e("[data-stat-apartments]")&&(e("[data-stat-apartments]").textContent=n.length),e("[data-stat-locations]")&&(e("[data-stat-locations]").textContent=s.size||r.length);let i=d.getFeatured(),p=e("#featured-grid");if(p){let a=(i.length?i:n).slice(0,6);p.innerHTML=a.length?L(a):'<div class="empty-state"><h3>Apartments coming soon</h3><p>We are preparing our first stays.</p></div>'}let h=e("#locations-grid");if(h){let a=new Map;for(let t of n){let c=(t.neighbourhood||t.city||"").trim();if(!c)continue;let m=c.toLowerCase();a.has(m)||a.set(m,{name:c,city:t.city||"Abuja",image:t.images?.[0]?.src||"",count:0});let l=a.get(m);l.count++,!l.image&&t.images?.[0]?.src&&(l.image=t.images[0].src)}let f=[...a.values()];h.innerHTML=f.length?f.map(t=>`
    <article class="location-card">
      ${t.image?`<img src="${u(t.image)}" alt="${o(t.name)}, ${o(t.city)}" loading="lazy">`:""}
      <div class="location-card-body">
        <h3>${o(t.name)}</h3>
        <p>${o(t.city)}</p>
        <p>${t.count} apartment${t.count===1?"":"s"} available</p>
        <div class="location-card-actions"><a class="btn btn-white btn-sm" href="${v("apartments.html")}?q=${encodeURIComponent(t.name)}">Explore ${o(t.name)}</a></div>
      </div>
    </article>`).join(""):'<div class="empty-state"><h3>Locations coming soon</h3></div>'}}b({targets:[e("#featured-grid"),e("#locations-grid")],loading:"Loading apartments\u2026",errorTitle:"We could not load the apartments",render:T});
