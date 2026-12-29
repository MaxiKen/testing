import{a as ye,b as se,c as be,d as ke,e as W,f as ve}from"../chunks/chunk-E7GX2FNW.js";import{a as M,b as ge}from"../chunks/chunk-5V2Y4ZQB.js";import{a as ie,j as Z,k as S}from"../chunks/chunk-WYZTH4AF.js";import{a as me}from"../chunks/chunk-NX7UJFMM.js";import{b as re}from"../chunks/chunk-2SKN44BX.js";import{c as he,e as J,f as U}from"../chunks/chunk-XOQZ457S.js";import{a as w,b as O,c as oe,d as X}from"../chunks/chunk-TE4FQXTS.js";import{a as k}from"../chunks/chunk-5NPXUZTV.js";import{a as n,b as H,c as D,d as a,f as N,h as ue,j as ae,m as pe,o as fe,r as $}from"../chunks/chunk-AKYX432G.js";var T=n("#booking-form");if(T){let h=document.createElement("p");h.className="small muted",h.setAttribute("role","status"),h.textContent="Loading apartments\u2026";let A=T.querySelector(".steps");A?A.after(h):T.prepend(h);let f=await he;if(h.remove(),!f.ok)re(T,{title:"We could not load the apartments",message:fe(f.error),retryLabel:"Try again",onRetry:()=>location.reload()});else if(!U.getAll().length)re(T,{title:"Nothing is bookable right now",message:"Our apartments are being updated. Message us and we will help you find dates."});else{let m=function(){let t=z();if(!t)return;let e=n("#bk-checkin").value,o=n("#bk-checkout").value,c=e&&o?Math.max(pe(e,o),0):0,l=U.quote(t,c),d=+n("#bk-adults").value||0,y=+n("#bk-children").value||0;return n("#booking-summary").innerHTML=`
        ${t.images?.[0]?`<img src="${ue(t.images[0].src)}" alt="${a(t.images[0].alt)}">`:""}
        <div class="summary-body">
          <div><h3 style="font-size:1.15rem">${a(t.name)}</h3>
          <p class="small">${a(t.neighbourhood)}, ${a(t.city)}</p></div>
          <dl class="kv" style="grid-template-columns:110px 1fr">
            <dt>Check-in</dt><dd>${e?`${O(e)} \xB7 from 2:00 PM`:"Select date"}</dd>
            <dt>Check-out</dt><dd>${o?`${O(o)} \xB7 by 12:00 PM`:"Select date"}</dd>
            <dt>Guests</dt><dd>${d} adult${d===1?"":"s"}${y?`, ${y} child${y===1?"":"ren"}`:""}</dd>
          </dl>
          <div class="price-lines">
            ${c?`<div><span>${w(l.nightly)} \xD7 ${oe(c,"night")}</span><span>${w(l.subtotal)}</span></div>
              ${l.discount?`<div><span>Discount</span><span>\u2212${w(l.discount)}</span></div>`:""}
              ${l.cleaning?`<div><span>Cleaning fee</span><span>${w(l.cleaning)}</span></div>`:""}
              ${l.deposit?`<div><span>Refundable deposit (separate)</span><span>${w(l.deposit)}</span></div>`:""}
              <div class="price-total"><span>Total</span><span>${w(l.total)}</span></div>`:'<p class="form-note">Select dates to see pricing.</p>'}
          </div>
        </div>`,{a:t,checkIn:e,checkOut:o,nights:c,q:l,adults:d,children:y}},j=function(){if(I){if(u){let t=n("#guest-email");t&&(t.value=u.email,t.readOnly=!0,t.title="Bookings always use your account email."),I.innerHTML=`<p class="form-note">Paying as <strong>${a(u.email)}</strong>. This booking, its receipt and any refund stay in this account. <a class="text-link" href="${N("login.html")}">Use a different account</a></p>`,m();return}I.dataset.ready!=="true"&&(I.dataset.ready="true",I.innerHTML=`
        <p class="form-note">You need an account to pay \u2014 that is how your booking, receipt and any refund stay yours. It takes about 15 seconds and reuses the details you just entered.</p>
        <div class="form-grid">
          <div class="field"><label>Choose a password</label><input id="acct-password" type="password" autocomplete="new-password"><p class="field-note small muted">At least 8 characters.</p><p class="field-error"></p></div>
          <div class="field"><label>Repeat password</label><input id="acct-confirm" type="password" autocomplete="new-password"><p class="field-error"></p></div>
        </div>
        <p class="small">Already have an account? <a class="text-link" href="${N("login.html")}">Log in first</a>, then come back here \u2014 your dates and details are kept while you do.</p>`)}},B=function(t){_=t,H(".booking-step").forEach((e,o)=>e.classList.toggle("active",o===t-1)),H(".step-pill").forEach((e,o)=>e.classList.toggle("active",o===t-1)),window.scrollTo({top:0,behavior:"smooth"})},Y=function(){let t=!0;t=S(n("#guest-first"),Z(n("#guest-first").value)?"":"Enter your first name")&&t,t=S(n("#guest-last"),Z(n("#guest-last").value)?"":"Enter your last name")&&t,t=S(n("#guest-email"),ie(n("#guest-email").value)?"":"Enter a valid email address")&&t;let e=p();t=S(n("#guest-phone"),e.valid?"":e.error||"Enter a valid phone number")&&t;let o=W(v,n("#guest-id-number")),c=n("#guest-id-error");return c&&(c.textContent=o.valid?"":o.error),t=o.valid&&t,t},C=U.getAll(),s=n("#bk-apartment");s.innerHTML=C.map(t=>`<option value="${t.slug}">${a(t.name)} \u2014 ${a(t.neighbourhood)}, ${a(t.city)}</option>`).join(""),D("slug")&&(s.value=D("slug")),n("#bk-checkin").value=D("checkIn"),n("#bk-checkout").value=D("checkOut"),n("#bk-checkin").min=ae(),n("#bk-checkout").min=ae();let r=+D("guests")||2;n("#bk-adults").value=Math.max(1,r);let R=n("#guest-phone-country"),E=n("#guest-phone"),i=n("#guest-phone-hint");ye({select:R,input:E,hint:i});let v=H('input[name="guest-id-type"]');ke({radios:v,input:n("#guest-id-number"),hint:n("#guest-id-hint")});let p=()=>{let t=se(R,E);return i&&(i.textContent=t.valid?`Saved as ${t.e164} \u2014 ${t.countryName}.`:"Type the number the way you dial it \u2014 we add the country code for you."),t};E?.addEventListener("input",p),R?.addEventListener("change",p);let P=()=>T.querySelector('input[name="guest-notification"]:checked')?.value||"whatsapp",g=me.getProfile();if(g){n("#guest-first").value=g.firstName||"",n("#guest-last").value=g.lastName||"",n("#guest-email").value=g.email||"",be(R,E,{phone:g.phone||"",country:g.country||"Nigeria"}),ve(v,n("#guest-id-number"),{idType:g.idType||"",idNumber:g.idNumber||""});let t=g.notificationPreference==="email"?"email":"whatsapp";T.querySelectorAll('input[name="guest-notification"]').forEach(e=>{e.checked=e.value===t}),p()}let z=()=>U.getBySlug(s.value)||C[0];T.addEventListener("change",m),T.addEventListener("input",m),m();let u=null,I=n("#account-slot"),L=async()=>{try{let t=await M.authSession(),e=t?.user||t?.session?.user||null;return e?.email?e:null}catch{return null}};async function G(t,e){if(u)return u;let o=n("#acct-password")?.value||"",c=n("#acct-confirm")?.value||"",l=S(n("#acct-password"),o.length>=8?"":"Use at least 8 characters");if(l=S(n("#acct-confirm"),o&&c===o?"":"Passwords do not match")&&l,!l)throw new Error("Choose a password to create your account.");try{await M.authSignUp(t,e,o)}catch{try{await M.authSignIn(e,o)}catch{throw new Error("That email already has an account. Log in first, then come back \u2014 this page keeps your dates.")}}u={email:e,name:t};let d=p(),y=W(v,n("#guest-id-number"));return ge.setUser({email:e,name:t,phone:d.valid?d.e164:n("#guest-phone").value.trim(),country:d.countryName,notificationPreference:P(),idType:y.type,idNumber:y.normalized||"",role:"guest"}),j(),k("Account created \u2014 you are signed in."),u}(async()=>(u=await L(),j()))();let _=1;async function x(t){return J.hasFreshData(t)?!0:(await J.load(t.id)).ok}async function F(){let{a:t,checkIn:e,checkOut:o,adults:c,children:l}=m(),d=!0;if(d=S(n("#bk-checkin"),e?"":"Select a check-in date")&&d,d=S(n("#bk-checkout"),o?"":"Select a check-out date")&&d,!d)return!1;let y=await x(t),q=J.check(t,e,o);return q.available?c<1?(k("At least one adult is required."),!1):c+l>t.maxGuests?(k(`This apartment sleeps a maximum of ${t.maxGuests} guests.`),!1):(y||k("We could not re-check availability just now \u2014 it is confirmed when you submit."),!0):(k(q.reason),!1)}H("[data-next]").forEach(t=>t.onclick=async()=>{if(!(_===1&&!await F())&&!(_===2&&!Y())){if(_===2){let{a:e,checkIn:o,checkOut:c,nights:l,q:d}=m(),y=se(R,E),q=W(v,n("#guest-id-number")),K=P();n("#review-slot").innerHTML=`
          <dl class="kv">
            <dt>Apartment</dt><dd>${a(e.name)}, ${a(e.neighbourhood)}, ${a(e.city)}</dd>
            <dt>Dates</dt><dd>${O(o)} \u2192 ${O(c)} (${oe(l,"night")})</dd>
            <dt>Times</dt><dd>Check-in <strong>from 2:00 PM</strong> \xB7 Check-out <strong>by 12:00 PM</strong></dd>
            <dt>Guest</dt><dd>${a(n("#guest-first").value)} ${a(n("#guest-last").value)} \xB7 ${a(n("#guest-email").value)} \xB7 ${a(y.valid?y.e164:n("#guest-phone").value)}</dd>
            <dt>ID</dt><dd>${a(q.label||"Government ID")} on file</dd>
            <dt>Updates</dt><dd>${K==="email"?"By email":"By WhatsApp"} \u2014 booking, payment, check-in, stay and check-out messages</dd>
            <dt>Total</dt><dd><strong>${w(d.total)}</strong>${d.deposit?` + ${w(d.deposit)} refundable deposit`:""}</dd>
          </dl>`}B(Math.min(_+1,3))}}),H("[data-back]").forEach(t=>t.onclick=()=>B(Math.max(_-1,1))),T.addEventListener("submit",async t=>{if(t.preventDefault(),!await F()||!Y()){B(1);return}if(!n("#agree-terms").checked){k("Please agree to the terms to continue.");return}let{a:e,checkIn:o,checkOut:c,nights:l,q:d,adults:y,children:q}=m(),K=`${n("#guest-first").value.trim()} ${n("#guest-last").value.trim()}`.trim(),te=n("#guest-email").value.trim(),Q=p(),xe=Q.valid?Q.e164:n("#guest-phone").value.trim(),ce=W(v,n("#guest-id-number")),$e=P(),b=T.querySelector('button[type="submit"]'),we=b?.textContent||"Pay with Paystack";b&&(b.disabled=!0,b.textContent="Preparing your booking\u2026");try{let ne=n("#special-requests").value.trim();b&&(b.textContent=u?"Reserving your stay\u2026":"Creating your account\u2026"),await G(K,te),b&&(b.textContent="Reserving your stay\u2026");let V=(await M.createBooking({apartmentId:e.id,guestName:K,guestEmail:te,guestPhone:xe,phoneDialCode:Q.dialCode,phoneCountry:Q.countryName,guestIdType:ce.type,guestIdNumber:ce.normalized,notificationPreference:$e,checkIn:o,checkOut:c,guests:y+q,totalAmount:d.total,notes:ne})).booking?.reference;if(!V)throw new Error("The booking could not be saved. Please try again.");b&&(b.textContent="Opening Paystack\u2026");let de=await M.paystackInit({email:te,amount:d.total,reference:V,bookingReference:V,metadata:{bookingReference:V,apartmentId:e.id}});if(de.authorizationUrl){location.href=de.authorizationUrl;return}location.href=`${N("booking-success.html")}?ref=${encodeURIComponent(V)}`}catch(ne){k(ne.message||"Could not start payment. Please try again."),b&&(b.disabled=!1,b.textContent=we)}})}}var ee=n("#booking-success-root");if(ee){let h=D("reference")||D("trxref"),A=D("ref")||h;(async()=>{let f=null;if(h){ee.innerHTML=`<div class="card info-card" style="text-align:center">
        <h2>Verifying payment\u2026</h2>
        <p class="small">Confirming transaction <strong>${a(h)}</strong> with Paystack.</p>
      </div>`;try{f=await M.paystackVerify(h)}catch(x){f={ok:!1,paid:!1,error:x.message}}}let C=null;if(A)try{C=(await M.lookupBooking({reference:A})).bookings?.[0]||null}catch{}let s=C;if(!s&&!f){ee.innerHTML=`<div class="empty-state"><h3>Booking not found</h3>
        <p>Check your reference, or look the booking up with your email.</p>
        <a class="btn btn-primary" href="${N("booking-lookup.html")}">Find my booking</a></div>`;return}let r=!!f?.paid||["confirmed","checked_in","completed"].includes(s?.status),R=r?"Confirmed \xB7 Paid":f?.error?"Verification failed":s?.status||"pending",E=r?"badge-success":"badge-warning",i=s?.reference||A||"\u2014",v=s?.total_amount??s?.total??f?.amount??0,p=s?.guest_name||"",P=s?.guest_email||"",g=s?.check_in||s?.checkIn?O(String(s.check_in||s.checkIn).slice(0,10)):"",z=s?.check_out||s?.checkOut?O(String(s.check_out||s.checkOut).slice(0,10)):"",m=g&&z?`${g} \u2192 ${z}`:"",u=f?.reference||h||"",I=f?.paidAt||s?.paid_at||s?.paidAt||(r?new Date().toISOString():""),L=I?X(I):"",j=s?.created_at||s?.createdAt?X(s.created_at||s.createdAt):"",G=w(Number(v)),_=r?[`Hello ${$.businessName}, I have completed payment for my booking.`,`Reference: ${i}`,...u?[`Paystack Ref: ${u}`]:[],...p?[`Guest: ${p}`]:[],...P?[`Guest Email: ${P}`]:[],...m?[`Stay Dates: ${m}`]:[],`Amount Paid: ${G}`,`Payment Date & Time: ${L}`,"Status: Paid \xB7 Confirmed"].join(`
`):`Hello ${$.businessName}, I need help with my booking.
Reference: ${i}${p?`
Guest: ${p}`:""}`,B=`https://wa.me/${$.whatsapp}?text=${encodeURIComponent(_)}`;if(ee.innerHTML=`<div class="card info-card" style="text-align:center">
      <div class="success-icon">${r?"\u2713":"!"}</div>
      <h2 style="margin-block:1rem .5rem">${r?"Payment confirmed":"Booking request received"}</h2>
      <p>${r?"Your payment has been confirmed and your reservation is complete.":f?.error?a(f.error):"Complete payment to confirm your reservation."}</p>
      <p style="margin-block:1rem">Reference<br><strong style="font-size:1.4rem">${a(i)}</strong></p>
      <span class="badge ${E}">Status: ${a(R)}</span>
      <dl class="kv" style="text-align:left;margin-top:1.6rem">
        ${p?`<dt>Guest</dt><dd>${a(p)}</dd>`:""}
        ${m?`<dt>Dates</dt><dd>${a(m)}</dd>`:""}
        ${u?`<dt>Payment Ref</dt><dd>${a(u)}</dd>`:""}
        ${r&&L?`<dt>Payment Date &amp; Time</dt><dd>${a(L)}</dd>`:""}
        ${j?`<dt>Booked</dt><dd>${a(j)}</dd>`:""}
        <dt>Total</dt><dd><strong>${G}</strong></dd>
      </dl>
      ${r?`<div style="display:flex;gap:.6rem;justify-content:center;margin-top:1.4rem;flex-wrap:wrap">
        <button class="btn btn-primary" type="button" id="btn-receipt-pdf">View / Save PDF Receipt</button>
        <button class="btn btn-outline" type="button" id="btn-receipt-png">Download Image (PNG)</button>
        <button class="btn btn-outline" type="button" id="btn-receipt-copy">Copy Receipt</button>
      </div>`:""}
      <div style="display:flex;gap:.7rem;justify-content:center;margin-top:1.2rem;flex-wrap:wrap">
        ${r?`<a class="btn btn-outline" id="btn-wa-share" href="${B}" target="_blank" rel="noopener">Send payment details on WhatsApp</a>`:`<a class="btn btn-primary" href="${B}" target="_blank" rel="noopener">Quick notify on WhatsApp</a>`}
        <a class="btn btn-outline" href="${N("my-bookings.html")}">View my bookings</a>
        <a class="btn btn-outline" href="${N("contact.html")}">Contact support</a>
      </div></div>`,r){let Y=function(){let t=document.createElement("canvas");t.width=900,t.height=440+F.length*52+120;let e=t.getContext("2d");e.fillStyle="#f4f1ee",e.fillRect(0,0,t.width,t.height),e.fillStyle="#ffffff",e.fillRect(36,36,t.width-72,t.height-72),e.fillStyle="#2b1710",e.fillRect(36,36,t.width-72,150),e.fillStyle="#ffffff",e.font="bold 32px Georgia, serif",e.fillText(x,76,102),e.fillStyle="#d6c5bc",e.font="16px system-ui, sans-serif",e.fillText($.address||"Luxury Shortlet Stays \xB7 Abuja",76,134),e.fillStyle="#16a34a",e.fillRect(t.width-246,86,170,42),e.fillStyle="#ffffff",e.font="bold 15px system-ui, sans-serif",e.textAlign="center",e.fillText("\u2713 PAID \xB7 CONFIRMED",t.width-161,113),e.textAlign="left",e.fillStyle="#faf7f5",e.fillRect(76,224,t.width-152,92),e.strokeStyle="#e6ddd7",e.lineWidth=1.5,e.strokeRect(76,224,t.width-152,92),e.fillStyle="#6b7280",e.font="15px system-ui, sans-serif",e.fillText("AMOUNT PAID",104,258),e.fillStyle="#2b1710",e.font="bold 34px system-ui, sans-serif",e.fillText(G,104,298),e.textAlign="right",e.fillStyle="#6b7280",e.font="14px system-ui, sans-serif",e.fillText("BOOKING REF",t.width-104,258),e.fillStyle="#111827",e.font="bold 24px system-ui, sans-serif",e.fillText(i,t.width-104,294),e.textAlign="left";let o=370;for(let[c,l]of F)e.fillStyle="#6b7280",e.font="17px system-ui, sans-serif",e.fillText(c,76,o),e.fillStyle="#111827",e.font="600 17px system-ui, sans-serif",e.textAlign="right",e.fillText(String(l),t.width-76,o),e.textAlign="left",e.strokeStyle="#ede8e4",e.lineWidth=1,e.beginPath(),e.moveTo(76,o+18),e.lineTo(t.width-76,o+18),e.stroke(),o+=52;return e.fillStyle="#6b7280",e.font="15px system-ui, sans-serif",e.textAlign="center",e.fillText(`Thank you for staying with ${x}.`,t.width/2,o+36),e.font="13px system-ui, sans-serif",e.fillStyle="#9ca3af",e.fillText("Official electronic receipt \xB7 Verified via Paystack",t.width/2,o+62),t},x=$.businessName||"Mosphat Luxury Apartment",F=[["Booking Reference",i],...u?[["Paystack Reference",u]]:[],...p?[["Guest Name",p]]:[],...m?[["Stay Dates",m]]:[],["Payment Date & Time",L],...$.phone?[["Contact Phone",$.phone]]:[],...$.email?[["Contact Email",$.email]]:[]];n("#btn-receipt-pdf")?.addEventListener("click",()=>{let t=window.open("","_blank","width=760,height=900");if(!t){k("Allow pop-ups to open your printable receipt.");return}let e=F.map(([o,c])=>`<tr><td>${a(o)}</td><td class="val">${a(c)}</td></tr>`).join("");t.document.write(`<!doctype html><html><head><title>Receipt ${a(i)} \u2014 ${a(x)}</title>
          <style>
            *{box-sizing:border-box}
            body{font-family:system-ui,-apple-system,sans-serif;background:#f4f1ee;margin:0;padding:36px 20px;color:#111827}
            .sheet{max-width:640px;margin:auto;background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 16px 40px rgba(43,23,16,.12)}
            .top{background:#2b1710;color:#fff;padding:28px 32px;display:flex;justify-content:space-between;align-items:center;gap:16px}
            .top h1{font-family:Georgia,serif;font-size:22px;margin:0}
            .top p{margin:4px 0 0;color:#d6c5bc;font-size:12px}
            .pill{background:#16a34a;color:#fff;font-weight:700;font-size:12px;padding:7px 14px;border-radius:999px;white-space:nowrap}
            .body{padding:28px 32px}
            .summary{background:#faf7f5;border:1px solid #e6ddd7;border-radius:10px;padding:18px 20px;display:flex;justify-content:space-between;align-items:center;margin-bottom:24px}
            .summary .lbl{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#6b7280;margin-bottom:4px}
            .summary .amt{font-size:26px;font-weight:800;color:#2b1710}
            .summary .ref{font-size:18px;font-weight:700;color:#111827;text-align:right}
            table{width:100%;border-collapse:collapse;font-size:14px}
            td{padding:12px 0;color:#6b7280;border-bottom:1px solid #ede8e4}
            td.val{text-align:right;font-weight:600;color:#111827}
            .foot{text-align:center;margin-top:24px;font-size:12px;color:#6b7280}
            .foot small{display:block;margin-top:4px;color:#9ca3af}
            .btn{display:block;margin:22px auto 0;padding:11px 22px;background:#2b1710;color:#fff;border:0;border-radius:10px;cursor:pointer;font-size:14px;font-weight:600}
            @media print{body{background:#fff;padding:0}.sheet{box-shadow:none;border-radius:0}.no-print{display:none}}
          </style></head><body>
          <div class="sheet">
            <div class="top">
              <div><h1>${a(x)}</h1><p>${a($.address||"Luxury Shortlet Stays \xB7 Abuja")}</p></div>
              <span class="pill">\u2713 PAID \xB7 CONFIRMED</span>
            </div>
            <div class="body">
              <div class="summary">
                <div><div class="lbl">Amount Paid</div><div class="amt">${a(G)}</div></div>
                <div><div class="lbl" style="text-align:right">Booking Ref</div><div class="ref">${a(i)}</div></div>
              </div>
              <table>${e}</table>
              <div class="foot">Thank you for staying with ${a(x)}.<small>Official electronic receipt \xB7 Verified via Paystack</small></div>
              <button class="btn no-print" onclick="window.print()">Print / Save as PDF</button>
            </div>
          </div></body></html>`),t.document.close()}),n("#btn-receipt-png")?.addEventListener("click",()=>{let t=Y(),e=document.createElement("a");e.download=`receipt-${i}.png`,e.href=t.toDataURL("image/png"),e.click(),k("Receipt image downloaded.")}),n("#btn-receipt-copy")?.addEventListener("click",async()=>{let t=[`${x} \u2014 OFFICIAL PAYMENT RECEIPT`,"Status: PAID \xB7 CONFIRMED",`Amount Paid: ${G}`,...F.map(([e,o])=>`${e}: ${o}`)].join(`
`);try{await navigator.clipboard.writeText(t),k("Receipt copied to clipboard.")}catch{k("Could not copy receipt.")}}),n("#btn-wa-share")?.addEventListener("click",t=>{t.preventDefault(),window.open(B,"_blank","noopener"),k("Opening WhatsApp with your payment details.")})}})()}var le=n("#lookup-form");le&&le.addEventListener("submit",h=>{h.preventDefault();let A=n("#lookup-ref").value,f=n("#lookup-email").value,C=S(n("#lookup-ref"),Z(A)?"":"Enter your booking reference");if(C=S(n("#lookup-email"),ie(f)?"":"Enter the email used for the booking")&&C,!C)return;let s=n("#lookup-result"),r=le.querySelector('button[type="submit"]'),R=r?.textContent||"Find booking";r&&(r.disabled=!0,r.textContent="Looking\u2026"),s.innerHTML='<p class="small">Checking that reference\u2026</p>';let E=()=>{r&&(r.disabled=!1,r.textContent=R)};(async()=>{let i=null,v="";try{i=(await M.lookupBooking({reference:A.trim(),email:f.trim()})).bookings?.[0]||null}catch(L){v=L.message||""}if(E(),!i){s.innerHTML=`<div class="empty-state"><h3>No booking found</h3>
          <p>${a(v||"Check the reference and email, then try again.")}</p>
          <a class="btn btn-outline btn-sm" href="${N("contact.html")}">Message us</a></div>`;return}let p=i.apartment_id||i.apartmentId,P=U.getById(p),g=i.guest_name?a(i.guest_name):`${a(i.guest?.firstName||"")} ${a(i.guest?.lastName||"")}`.trim(),z=String(i.check_in||i.checkIn||"").slice(0,10),m=String(i.check_out||i.checkOut||"").slice(0,10),u=i.paid_at||i.paidAt||"",I=Number(i.total_amount??i.total??0);s.innerHTML=`<div class="card info-card">
        <div class="flex-between"><h3>${a(i.reference)}</h3>
        <span class="badge ${i.status==="cancelled"?"":"badge-success"}">${a(i.status)}</span></div>
        <dl class="kv" style="margin-top:1.2rem">
          <dt>Apartment</dt><dd>${P?a(P.name)+", "+a(P.city):"\u2014"}</dd>
          ${g?`<dt>Guest</dt><dd>${g}</dd>`:""}
          <dt>Dates</dt><dd>${O(z)} \u2192 ${O(m)}</dd>
          ${u?`<dt>Payment Date &amp; Time</dt><dd>${a(X(u))}</dd>`:""}
          <dt>Total</dt><dd><strong>${w(I)}</strong></dd>
        </dl>
        <a class="btn btn-outline" style="margin-top:1.2rem" href="${N("booking-success.html")}?ref=${encodeURIComponent(i.reference)}">Open receipt</a>
      </div>`})()});
