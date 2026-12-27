import{a as $,b}from"../chunks/chunk-266FSY3U.js";import{a as u}from"../chunks/chunk-OL22DWGD.js";import{a as y}from"../chunks/chunk-DWTY5KD2.js";import"../chunks/chunk-NX7UJFMM.js";import{c as f}from"../chunks/chunk-2SKN44BX.js";import{f as h}from"../chunks/chunk-XOQZ457S.js";import"../chunks/chunk-TE4FQXTS.js";import{a as n,c as m,d as o,f as c,h as d,r as g}from"../chunks/chunk-AKYX432G.js";function L(){let v=n("#locations-directory");if(v){let a=h.getAll(),t=new Map;for(let e of a){let s=(e.neighbourhood||e.city||"").trim();if(!s)continue;let l=s.toLowerCase();t.has(l)||t.set(l,{name:s,city:e.city||"Abuja",image:e.images?.[0]?.src||"",count:0,lat:e.lat??null,lng:e.lng??null});let r=t.get(l);r.count++,!r.image&&e.images?.[0]?.src&&(r.image=e.images[0].src)}let i=[...t.values()];v.innerHTML=i.length?i.map(e=>`
      <article class="location-card">
        ${e.image?`<img src="${d(e.image)}" alt="${o(e.name)}, ${o(e.city)}" loading="lazy">`:""}
        <div class="location-card-body">
          <h3>${o(e.name)}</h3>
          <p>${o(e.city)}</p>
          <p>${e.count} apartment${e.count===1?"":"s"} available</p>
          <div class="location-card-actions"><a class="btn btn-white btn-sm" href="${c("apartments.html")}?q=${encodeURIComponent(e.name)}">Explore</a>${e.lat!=null&&e.lng!=null?`<a class="btn btn-outline btn-sm location-map-btn" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.lat+","+e.lng)}" target="_blank" rel="noopener">Google Maps</a>`:""}</div>
        </div>
      </article>`).join(""):'<div class="empty-state"><h3>No locations yet</h3><p>Locations appear here once apartments are available in them.</p></div>'}let p=n("#location-root");if(p){let a=u.getBySlug(m("slug"))||u.getById(m("id"));if(!a)p.innerHTML=`<div class="container section"><div class="empty-state">
        <h3>Location not found</h3><p>Browse our current locations instead.</p>
        <a class="btn btn-primary" href="${c("locations.html")}">All locations</a></div></div>`;else{let i=function(){let e=h.search({...t,locationId:a.id}),s=Math.max(1,Math.ceil(e.length/t.pageSize));t.page>s&&(t.page=s),n("#loc-count").textContent=`${e.length} apartment${e.length===1?"":"s"} in ${a.name}`;let l=b(e,t.page,t.pageSize);n("#loc-grid").innerHTML=l.length?y(l):`<div class="empty-state" style="grid-column:1/-1">
               <h3>No apartments match</h3>
               <p>Try a different search, or browse all apartments.</p>
               <a class="btn btn-primary" href="${c("apartments.html")}">All apartments</a></div>`,$(n("#loc-pagination"),{page:t.page,totalPages:s,total:e.length,pageSize:t.pageSize,onPage:r=>{t.page=r,i()}})};document.title=`Shortlet apartments in ${a.name}, ${a.city} | ${g.businessName}`;let t={query:"",guests:"",sort:"recommended",page:1,pageSize:g.pageSize};p.innerHTML=`
        <section class="hero">
          <div class="hero-media"><img src="${d(a.image)}" alt="${o(a.name)}, ${o(a.city)}"></div>
          <div class="container hero-inner">
            <p class="eyebrow" style="color:var(--color-secondary)">${o(a.city)}, ${o(a.state)}</p>
            <h1>Stay in ${o(a.name)}</h1>
            <p class="lead">${o(a.description)}</p>
            ${a.mapsUrl?`<p style="margin-top:1.2rem"><a class="btn btn-accent" href="${o(a.mapsUrl)}" target="_blank" rel="noopener">Open location in Google Maps</a></p>`:""}
          </div>
        </section>
        <div class="container section">
          <nav class="breadcrumb" style="padding-top:0" aria-label="Breadcrumb">
            <a href="../index.html">Home</a> <span>\u203A</span>
            <a href="${c("locations.html")}">Locations</a> <span>\u203A</span>
            <span aria-current="page">${o(a.name)}</span>
          </nav>
          ${a.landmarks?.length?`<h2 style="font-size:1.5rem;margin-bottom:1rem">Nearby</h2>
            <ul class="amenity-grid" style="margin-bottom:2.5rem">
              ${a.landmarks.map(e=>`<li class="amenity">${o(e)}</li>`).join("")}</ul>`:""}
          <div class="results-toolbar">
            <h2 style="font-size:1.6rem" id="loc-count"></h2>
            <div style="display:flex;gap:.6rem;flex-wrap:wrap">
              <div class="field"><label class="sr-only" for="loc-search">Search in ${o(a.name)}</label>
                <input id="loc-search" type="search" placeholder="Search apartments\u2026"></div>
              <div class="field"><label class="sr-only" for="loc-guests">Guests</label>
                <select id="loc-guests"><option value="">Any guests</option>
                  ${[1,2,3,4,5,6].map(e=>`<option value="${e}">${e}+ guests</option>`).join("")}</select></div>
              <div class="field"><label class="sr-only" for="loc-sort">Sort</label>
                <select id="loc-sort">
                  <option value="recommended">Recommended</option>
                  <option value="price-low">Lowest price</option>
                  <option value="price-high">Highest price</option>
                  <option value="newest">Recently added</option>
                </select></div>
            </div>
          </div>
          <div class="property-grid" id="loc-grid"></div>
          <div id="loc-pagination"></div>
        </div>`,n("#loc-search").addEventListener("input",e=>{t.query=e.target.value,t.page=1,i()}),n("#loc-guests").addEventListener("change",e=>{t.guests=e.target.value,t.page=1,i()}),n("#loc-sort").addEventListener("change",e=>{t.sort=e.target.value,t.page=1,i()}),i()}}}f({targets:[n("#locations-directory"),n("#location-root")],loading:"Loading locations\u2026",errorTitle:"We could not load the locations",render:L});
