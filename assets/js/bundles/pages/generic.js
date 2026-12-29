import{a as M,b as W}from"../chunks/chunk-266FSY3U.js";import{j as R,k as v}from"../chunks/chunk-WYZTH4AF.js";import{a,b as E,c as L,d as A}from"../chunks/chunk-HOL7LV7D.js";import{a as h,b as u}from"../chunks/chunk-2SKN44BX.js";import{b,f as $}from"../chunks/chunk-XOQZ457S.js";import{b as x}from"../chunks/chunk-TE4FQXTS.js";import{a as k}from"../chunks/chunk-5NPXUZTV.js";import{a as t,d as m,f as w,o as g,r as y}from"../chunks/chunk-AKYX432G.js";var I=t("#contact-form");I?.addEventListener("submit",n=>{n.preventDefault();let s=!0,l=t("#contact-name").value.trim(),i=t("#contact-subject")?.value.trim()||"General inquiry",r=t("#contact-message").value.trim();if(s=v(t("#contact-name"),R(l)?"":"Enter your name")&&s,s=v(t("#contact-message"),r.length>=10?"":"Please write a little more (10+ characters)")&&s,!s)return;let p=`Hello, my name is ${l}.
Subject: ${i}

${r}`,o=`https://wa.me/${y.whatsapp}?text=${encodeURIComponent(p)}`;window.open(o,"_blank","noopener"),t("#contact-result").innerHTML=`<div class="notice">Opening WhatsApp\u2026 If it didn't open automatically,
     <a class="text-link" href="${o}" target="_blank" rel="noopener">click here to send your message on WhatsApp</a>.</div>`,I.reset(),k("Opening WhatsApp\u2026")});var j=t("#reviews-root");j&&P(j);function P(n){function s(){if(!a.length){n.innerHTML=`<div class="empty-state">
        <h3>No published reviews yet</h3>
        <p>We only publish genuine feedback from completed stays. Once guests have stayed
           with us and shared their experience, their reviews and ratings will appear here.</p>
        <a class="btn btn-primary" href="${w("apartments.html")}">Explore apartments</a></div>`;return}let i=1,r=9,p=(a.reduce((d,e)=>d+e.rating,0)/a.length).toFixed(1);function o(){let d=Math.ceil(a.length/r);n.innerHTML=`
        <div class="card info-card" style="margin-bottom:1.6rem">
          <div class="stat-row">
            <div class="stat"><b>${p} / 5</b>Average rating</div>
            <div class="stat"><b>${a.length}</b>Guest reviews</div>
          </div>
          ${[5,4,3,2,1].map(e=>{let c=a.filter(H=>Math.round(H.rating)===e).length,f=Math.round(c/a.length*100);return`<div style="display:grid;grid-template-columns:52px 1fr 44px;gap:.8rem;align-items:center;margin-top:.6rem">
              <span class="small">${e} \u2605</span>
              <span style="background:var(--color-bg-alt);border-radius:999px;height:10px;overflow:hidden">
                <span style="display:block;height:100%;width:${f}%;background:var(--color-accent)"></span></span>
              <span class="small">${f}%</span></div>`}).join("")}
        </div>
        <div class="grid-3">${W(a,i,r).map(e=>{let c=$.getById(e.apartmentId);return`<article class="card review-card">
            <p class="rating">${e.rating} / 5</p>
            <p style="margin-block:.7rem">\u201C${m(e.comment)}\u201D</p>
            <strong>${m(e.guestName)}</strong>
            <p class="small">${x(e.date)}${c?" \xB7 "+m(c.name):""}</p>
          </article>`}).join("")}</div>
        <div id="reviews-pagination"></div>`,M(t("#reviews-pagination"),{page:i,totalPages:d,total:a.length,pageSize:r,onPage:e=>{i=e,o()}})}o(),b(o),E(o)}async function l(){h(n,"Loading reviews\u2026");let i=await L;if(i.ok){n.removeAttribute("aria-busy"),s();return}u(n,{title:"We could not load the reviews",message:g(i.error),onRetry:async()=>{h(n,"Loading reviews\u2026");let r=await A();r.ok?s():u(n,{title:"We could not load the reviews",message:g(r.error)})}})}l()}
