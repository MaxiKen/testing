import{a as $}from"./chunk-NX7UJFMM.js";import{a as m,c as d}from"./chunk-JIFZGZO2.js";import{d as a,f as c,h}from"./chunk-64C3AGML.js";var l=(t,s)=>t.includes("images.unsplash.com")?t.replace(/([?&]w=)\d+/,"$1"+s):t,b=t=>typeof t=="string"&&t.includes("images.unsplash.com");function g(t,{widths:s=[640,960,1280],sizes:e="100vw"}={}){return b(t)?` srcset="${s.map(n=>`${l(t,n)} ${n}w`).join(", ")}" sizes="${e}"`:""}function v(t){let s=$.isWishlisted(t.id),e=(t.images||[]).map(i=>({src:l(h(i.src),640),alt:i.alt||t.name})),o=e[0],n=encodeURIComponent(JSON.stringify(e)),u=t.bedrooms===0?"Studio":d(t.bedrooms,"bedroom"),r=`${c("apartment-details.html")}?slug=${encodeURIComponent(t.slug)}`;return`<article class="property-card" data-card-gallery="${n}" data-card-index="0">
    <div class="property-media">
      <a href="${r}" aria-label="View ${a(t.name)}">${o?`<img data-card-image src="${a(o.src)}" alt="${a(o.alt)}" loading="lazy" decoding="async"${g(o.src,{sizes:"(max-width: 700px) 100vw, (max-width: 1100px) 50vw, 33vw"})}>`:'<div class="empty-state">No photo yet</div>'}</a>
      ${t.featured?'<span class="badge featured-badge">Featured</span>':""}
      ${t.videos?.length?'<span class="video-badge">\u25B6 Video tour</span>':""}
      <button class="wishlist-btn ${s?"active":""}" data-wishlist="${t.id}" aria-label="${s?"Remove from":"Save to"} wishlist" aria-pressed="${s}">${s?"\u2665":"\u2661"}</button>
      ${e.length>1?`<button class="card-photo-nav prev" type="button" data-card-nav="-1" aria-label="Previous photo of ${a(t.name)}">\u2039</button><button class="card-photo-nav next" type="button" data-card-nav="1" aria-label="Next photo of ${a(t.name)}">\u203A</button><span class="card-photo-count" data-card-count>1 / ${e.length}</span>`:""}
    </div>
    <div class="property-body">
      <div class="flex-between"><span class="property-location muted">\u2316 ${a(t.neighbourhood)}, ${a(t.city)}</span>${t.rating?`<span class="rating">${t.rating} (${t.reviewCount})</span>`:`<span class="property-photo-total">${e.length} photos</span>`}</div>
      <h3><a href="${r}">${a(t.name)}</a></h3>
      ${t.highlights?.[0]?`<p class="property-highlight">${a(t.highlights[0])}</p>`:""}
      <div class="property-meta"><span>${u}</span><span>${d(t.bathrooms,"bathroom")}</span><span>Sleeps ${t.maxGuests}</span></div>
      ${e.length>1?`<div class="property-thumbs" aria-label="More photos of ${a(t.name)}">${e.slice(0,5).map((i,p)=>`<button type="button" class="${p===0?"active":""}" data-card-thumb="${p}" aria-label="Show photo ${p+1} of ${a(t.name)}"><img src="${a(l(i.src,160))}" alt="" loading="lazy" decoding="async"></button>`).join("")}${e.length>5?`<a href="${r}" aria-label="View all ${e.length} photos">+${e.length-5}</a>`:""}</div>`:""}
      <div class="property-foot"><span class="price">${m(t.pricePerNight)} <span>/ night</span></span><a class="btn btn-outline btn-sm" href="${r}">View details</a></div>
    </div>
  </article>`}var S=t=>t.map(v).join("");export{S as a};
