var m="mosphat_install_note_hidden_until";var o=null,c=new Set;function w(){return!!(window.matchMedia?.("(display-mode: standalone)")?.matches||window.navigator?.standalone===!0||(document.referrer||"").startsWith("android-app://"))}typeof window<"u"&&(window.addEventListener("beforeinstallprompt",t=>{t.preventDefault(),o=t,c.forEach(e=>{try{e()}catch{}})}),window.addEventListener("appinstalled",()=>{o=null,document.dispatchEvent(new CustomEvent("pwa:installed"))}));var A=()=>!!o;function k(t){o?t():c.add(t)}var p=()=>(navigator.userAgent||"").toLowerCase();function i(){let t=p();return/iphone|ipad|ipod/.test(t)||navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1?"ios":/android/.test(t)?"android":"desktop"}function h(){return/(whatsapp|fbav|fban|instagram|tiktok|linkedin|twitter|snapchat|telegram|brave)/.test(p())}function u(){if(w()||h()||i()==="ios")return!1;let t=p();return/firefox|fxios/.test(t)||/safari/.test(t)&&!/chrome|chromium|crios|edg|edgios|opr|opera|samsungbrowser/.test(t)?!1:/chrome|chromium|crios|edg|edgios|opr|opera|samsungbrowser|android/.test(t)}function v(t=2e3){return o?Promise.resolve(!0):u()?new Promise(e=>{let a=0,n=l=>{clearTimeout(a),c.delete(r),e(!!(l&&o))},r=()=>n(!0);c.add(r),a=setTimeout(()=>n(!1),t)}):Promise.resolve(!1)}async function g({wait:t=2e3}={}){if(!o&&t>0&&await v(t),!o)return"unavailable";let e=o;o=null;try{return e.prompt(),(await e.userChoice.catch(()=>({outcome:"dismissed"}))).outcome==="accepted"?"accepted":"dismissed"}catch{return"unavailable"}}function C(){let t=p();return h()?"tap \u22EE or Share, choose \u201COpen in browser\u201D, then install there":i()==="ios"?"tap Share \u2192 Add to Home Screen":/firefox|fxios/.test(t)?"Firefox cannot add this site as an app \u2014 open it in Chrome or Edge":/safari/.test(t)&&!/chrome|chromium|crios|edg|edgios|opr|opera|samsungbrowser/.test(t)?"use File \u2192 Add to Dock":"open your browser menu (\u22EE) \u2192 Install app"}function S(t=i()){return t==="ios"?"iPhone / iPad":t==="android"?"Android phone":"Computer"}function b(t=i()){return t==="ios"?["Open this page in Safari (on iPhone and iPad, only Safari can add apps to the home screen).","Tap the Share button at the bottom of the screen \u2014 the square with an arrow pointing up.","Scroll down the list and tap \u201CAdd to Home Screen\u201D.","Tap \u201CAdd\u201D in the top corner. The Mosphat icon now sits on your home screen."]:t==="android"?["Open this page in Chrome.","Tap the three dots \u22EE at the top right of Chrome.","Tap \u201CInstall app\u201D (on some phones it says \u201CAdd to Home screen\u201D).","Tap \u201CInstall\u201D. Mosphat opens on its own, like a normal app."]:["Look at the address bar for a small install icon \u2014 a screen with a downward arrow \u2014 and click it.","If you don\u2019t see it, open the \u22EE menu in Chrome or Edge.","Choose \u201CInstall Mosphat\u201D (Edge says \u201CApps \u25B8 Install this site as an app\u201D).","Click \u201CInstall\u201D. Mosphat then opens in its own clean window."]}function y(){try{return Number(localStorage.getItem(m)||0)>Date.now()}catch{return!1}}function I(){try{localStorage.setItem(m,String(Date.now()+90*864e5))}catch{}}var x=`<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
  <rect x="12" y="4" width="24" height="40" rx="5" fill="none" stroke="currentColor" stroke-width="2.4"/>
  <path d="M21 8.5h6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
  <path d="M24 25v9m0 0 4.5-4.5M24 34l-4.5-4.5" stroke="currentColor" stroke-width="2.4"
        stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;function E(){let t=i(),e=b(t),a=h();return`<section class="install-note" id="install-note" aria-labelledby="install-note-title">
    <div class="install-note-intro">
      <span class="install-note-icon">${x}</span>
      <div>
        <p class="install-note-eyebrow">Get the app</p>
        <h3 id="install-note-title">Keep Mosphat one tap away</h3>
        <p class="install-note-lead">Add Mosphat to your home screen and it opens like a normal app \u2014 full screen, no browser bars, and your account stays signed in. Nothing to download, nothing to pay.</p>
        <p class="install-note-meta">Optional \xB7 about 10 seconds \xB7 you can remove it any time</p>
      </div>
    </div>
    <div class="install-note-how">
      <div class="install-note-how-head">
        <p class="install-note-label">How to add it on your device</p>
        <button type="button" class="install-note-hide" data-install-hide aria-label="Hide this tip">Hide tip</button>
      </div>
      ${a?'<p class="install-note-tip">You opened this page inside another app (like WhatsApp or Facebook). Tap \u22EE or Share and choose \u201COpen in browser\u201D first, then follow these steps.</p>':""}
      <div class="install-note-tabs" role="tablist" aria-label="Choose your device">
        ${["ios","android","desktop"].map(n=>`<button type="button" role="tab" class="install-tab${n===t?" is-active":""}" data-install-tab="${n}" aria-selected="${n===t}">${S(n)}</button>`).join("")}
      </div>
      <ol class="install-note-steps" data-install-steps>
        ${e.map(n=>`<li><span>${n}</span></li>`).join("")}
      </ol>
      <div class="install-note-actions">
        ${u()?'<button type="button" class="btn btn-primary btn-sm" data-install-now>Add to home screen</button>':""}
        <span class="install-note-hint" data-install-hint${u()?" hidden":""}>Follow the steps above \u2014 there is no file to download.</span>
      </div>
    </div>
  </section>`}function M(t=document){let e=t.querySelector?.("#install-note")||document.getElementById("install-note");if(!e||w()||y()){e?.remove();return}let a=i(),n=e.querySelector("[data-install-steps]");e.querySelectorAll("[data-install-tab]").forEach(s=>{s.onclick=()=>{a=s.dataset.installTab,e.querySelectorAll("[data-install-tab]").forEach(d=>{let f=d===s;d.classList.toggle("is-active",f),d.setAttribute("aria-selected",String(f))}),n&&(n.innerHTML=b(a).map(d=>`<li><span>${d}</span></li>`).join(""))}}),e.querySelector("[data-install-hide]")?.addEventListener("click",()=>{I(),e.remove()});let r=e.querySelector("[data-install-now]"),l=e.querySelector("[data-install-hint]");r&&(r.onclick=async()=>{let s=await g();if(s==="accepted"){e.remove();return}s==="unavailable"&&l&&(l.textContent="This browser is not offering the install dialog right now \u2014 follow the steps above.",l.hidden=!1)}),document.addEventListener("pwa:installed",()=>e.remove(),{once:!0})}export{w as a,A as b,k as c,u as d,g as e,C as f,E as g,M as h};
