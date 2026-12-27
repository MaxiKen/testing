import{c as f,d as y}from"./chunk-XOQZ457S.js";import{d as s,o as p}from"./chunk-AKYX432G.js";function b(t="Loading\u2026"){return`<div class="data-state" role="status" aria-live="polite">
    <span class="data-spinner" aria-hidden="true"></span>
    <p>${s(t)}</p>
  </div>`}function L({title:t="We could not load this",message:n="",retryLabel:i="Try again",retry:o=!0}={}){let a=`data-error-${Math.random().toString(36).slice(2,8)}`;return`<div class="data-state data-state-error" role="alert" aria-describedby="${a}">
    <h3>${s(t)}</h3>
    <p id="${a}">${s(n||"Please check your connection and try again.")}</p>
    ${o?`<button class="btn btn-primary" type="button" data-retry>${s(i)}</button>`:""}
    <p class="data-state-hint small">Still stuck? <a class="text-link" href="/pages/contact.html">Message us</a> and we will help.</p>
  </div>`}function g(t,n){t&&(t.setAttribute("aria-busy","true"),t.innerHTML=b(n))}function v(t,{title:n,message:i,retryLabel:o,onRetry:a}={}){if(!t)return;t.removeAttribute("aria-busy"),t.innerHTML=L({title:n,message:i,retryLabel:o,retry:!!a});let r=t.querySelector("[data-retry]");r&&a&&r.addEventListener("click",async()=>{r.disabled=!0,r.textContent="Trying\u2026";try{await a()}finally{r.disabled=!1}})}async function w({targets:t=[],loading:n="Loading apartments\u2026",errorTitle:i="We could not load the apartments",errorMessage:o,render:a}={}){let r=(Array.isArray(t)?t:[t]).filter(Boolean),l=()=>r.forEach(e=>g(e,n)),m=async()=>{l();let e=await y();if(!e.ok){c(e.error);return}a?.()};function c(e){r.forEach((u,h)=>{h===0?v(u,{title:i,message:o||p(e),onRetry:m}):u.innerHTML=""})}l();let d=await f;return d.ok?(r.forEach(e=>e.removeAttribute("aria-busy")),a?.(),!0):(c(d.error),!1)}export{g as a,v as b,w as c};
