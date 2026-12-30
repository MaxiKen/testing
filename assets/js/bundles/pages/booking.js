import{a as ke,b as re,c as ve,d as xe,e as V,f as $e,g as we}from"../chunks/chunk-H6RYNCWK.js";import{a as _,b as ye}from"../chunks/chunk-UDITMIVL.js";import{a as se,j as Z,k as P}from"../chunks/chunk-WYZTH4AF.js";import{a as he}from"../chunks/chunk-NX7UJFMM.js";import{b as le}from"../chunks/chunk-GI7NFEUG.js";import{c as be,e as J,f as q}from"../chunks/chunk-SNSG5X2S.js";import{a as T,b as G,c as oe,d as X}from"../chunks/chunk-6R5CLFUG.js";import{a as $}from"../chunks/chunk-NOFJAAP6.js";import{a as t,b as U,c as M,d as n,f as O,h as pe,j as ie,m as fe,o as me,r as S,s as ge}from"../chunks/chunk-WWOLEYUC.js";var B=t("#booking-form");if(B){let h=document.createElement("p");h.className="small muted",h.setAttribute("role","status"),h.textContent="Loading apartments\u2026";let R=B.querySelector(".steps");R?R.after(h):B.prepend(h);let g=await be;if(h.remove(),!g.ok)le(B,{title:"We could not load the apartments",message:me(g.error),retryLabel:"Try again",onRetry:()=>location.reload()});else if(!q.getAll().length)le(B,{title:"Nothing is bookable right now",message:"Our apartments are being updated. Message us and we will help you find dates."});else{let m=function(){let e=C();if(!e)return;let a=t("#bk-checkin").value,r=t("#bk-checkout").value,u=a&&r?Math.max(fe(a,r),0):0,d=q.quote(e,u),c=+t("#bk-adults").value||0,b=+t("#bk-children").value||0;return t("#booking-summary").innerHTML=`
        ${e.images?.[0]?`<img src="${pe(e.images[0].src)}" alt="${n(e.images[0].alt)}">`:""}
        <div class="summary-body">
          <div><h3 style="font-size:1.15rem">${n(e.name)}</h3>
          <p class="small">${n(e.neighbourhood)}, ${n(e.city)}</p></div>
          <dl class="kv" style="grid-template-columns:110px 1fr">
            <dt>Check-in</dt><dd>${a?`${G(a)} \xB7 from 2:00 PM`:"Select date"}</dd>
            <dt>Check-out</dt><dd>${r?`${G(r)} \xB7 by 12:00 PM`:"Select date"}</dd>
            <dt>Guests</dt><dd>${c} adult${c===1?"":"s"}${b?`, ${b} child${b===1?"":"ren"}`:""}</dd>
          </dl>
          <div class="price-lines">
            ${u?`<div><span>${T(d.nightly)} \xD7 ${oe(u,"night")}</span><span>${T(d.subtotal)}</span></div>
              ${d.discount?`<div><span>Discount</span><span>\u2212${T(d.discount)}</span></div>`:""}
              ${d.cleaning?`<div><span>Cleaning fee</span><span>${T(d.cleaning)}</span></div>`:""}
              ${d.deposit?`<div><span>Refundable deposit (separate)</span><span>${T(d.deposit)}</span></div>`:""}
              <div class="price-total"><span>Total</span><span>${T(d.total)}</span></div>`:'<p class="form-note">Select dates to see pricing.</p>'}
          </div>
        </div>`,{a:e,checkIn:a,checkOut:r,nights:u,q:d,adults:c,children:b}},F=function(){if(k){if(y){let e=t("#guest-email");e&&(e.value=y.email,e.readOnly=!0,e.title="Bookings always use your account email."),k.innerHTML=`<p class="form-note">Paying as <strong>${n(y.email)}</strong>. This booking, its receipt and any refund stay in this account. <a class="text-link" href="${O("login.html")}">Use a different account</a></p>`,m();return}k.dataset.ready!=="true"&&(k.dataset.ready="true",k.innerHTML=`
        <p class="form-note">You need an account to pay \u2014 that is how your booking, receipt and any refund stay yours. It takes about 15 seconds and reuses the details you just entered.</p>
        <div class="form-grid">
          <div class="field"><label>Choose a password</label><input id="acct-password" type="password" autocomplete="new-password"><p class="field-note small muted">At least 8 characters.</p><p class="field-error"></p></div>
          <div class="field"><label>Repeat password</label><input id="acct-confirm" type="password" autocomplete="new-password"><p class="field-error"></p></div>
        </div>
        <p class="small">Already have an account? <a class="text-link" href="${O("login.html")}">Log in first</a>, then come back here \u2014 your dates and details are kept while you do.</p>`)}},v=function(e){A=e,U(".booking-step").forEach((a,r)=>a.classList.toggle("active",r===e-1)),U(".step-pill").forEach((a,r)=>a.classList.toggle("active",r===e-1)),window.scrollTo({top:0,behavior:"smooth"})},o=function(){let e=!0;e=P(t("#guest-first"),Z(t("#guest-first").value)?"":"Enter your first name")&&e,e=P(t("#guest-last"),Z(t("#guest-last").value)?"":"Enter your last name")&&e,e=P(t("#guest-email"),se(t("#guest-email").value)?"":"Enter a valid email address")&&e;let a=p();e=P(t("#guest-phone"),a.valid?"":a.error||"Enter a valid phone number")&&e;let r=V(w,t("#guest-id-number")),u=t("#guest-id-error");return u&&(u.textContent=r.valid?"":r.error),e=r.valid&&e,e},E=q.getAll(),s=t("#bk-apartment");s.innerHTML=E.map(e=>`<option value="${e.slug}">${n(e.name)} \u2014 ${n(e.neighbourhood)}, ${n(e.city)}</option>`).join(""),M("slug")&&(s.value=M("slug")),t("#bk-checkin").value=M("checkIn"),t("#bk-checkout").value=M("checkOut"),t("#bk-checkin").min=ie(),t("#bk-checkout").min=ie();let l=+M("guests")||2;t("#bk-adults").value=Math.max(1,l);let L=t("#guest-phone-country"),D=t("#guest-phone"),i=t("#guest-phone-hint");ke({select:L,input:D,hint:i});let w=t("#guest-id-type");xe({select:w,input:t("#guest-id-number"),hint:t("#guest-id-hint")});let p=()=>{let e=re(L,D);return i&&(i.textContent=e.valid?`Saved as ${e.e164} \u2014 ${e.countryName}.`:"Type the number the way you dial it \u2014 we add the country code for you."),e};D?.addEventListener("input",p),L?.addEventListener("change",p);let I=we({radios:U('input[name="guest-notification"]'),hint:t("#guest-notif-hint")}),N=I.read,f=he.getProfile();f&&(t("#guest-first").value=f.firstName||"",t("#guest-last").value=f.lastName||"",t("#guest-email").value=f.email||"",ve(L,D,{phone:f.phone||"",country:f.country||"Nigeria"}),$e(w,t("#guest-id-number"),{idType:f.idType||"",idNumber:f.idNumber||""}),(f.notificationPreference==="email"||f.notificationPreference==="whatsapp")&&I.setValue(f.notificationPreference),p()),f?.notificationPreference||ge(e=>I.applyDefault(e.defaultNotificationChannel));let C=()=>q.getBySlug(s.value)||E[0];B.addEventListener("change",m),B.addEventListener("input",m),m();let y=null,k=t("#account-slot"),W=async()=>{try{let e=await _.authSession(),a=e?.user||e?.session?.user||null;return a?.email?a:null}catch{return null}};async function te(e,a){if(y)return y;let r=t("#acct-password")?.value||"",u=t("#acct-confirm")?.value||"",d=P(t("#acct-password"),r.length>=8?"":"Use at least 8 characters");if(d=P(t("#acct-confirm"),r&&u===r?"":"Passwords do not match")&&d,!d)throw new Error("Choose a password to create your account.");try{await _.authSignUp(e,a,r)}catch{try{await _.authSignIn(a,r)}catch{throw new Error("That email already has an account. Log in first, then come back \u2014 this page keeps your dates.")}}y={email:a,name:e};let c=p(),b=V(w,t("#guest-id-number"));return ye.setUser({email:a,name:e,phone:c.valid?c.e164:t("#guest-phone").value.trim(),country:c.countryName,notificationPreference:N(),idType:b.type,idNumber:b.normalized||"",role:"guest"}),F(),$("Account created \u2014 you are signed in."),y}(async()=>(y=await W(),F()))();let A=1;async function z(e){return J.hasFreshData(e)?!0:(await J.load(e.id)).ok}async function Y(){let{a:e,checkIn:a,checkOut:r,adults:u,children:d}=m(),c=!0;if(c=P(t("#bk-checkin"),a?"":"Select a check-in date")&&c,c=P(t("#bk-checkout"),r?"":"Select a check-out date")&&c,!c)return!1;let b=await z(e),H=J.check(e,a,r);return H.available?u<1?($("At least one adult is required."),!1):u+d>e.maxGuests?($(`This apartment sleeps a maximum of ${e.maxGuests} guests.`),!1):(b||$("We could not re-check availability just now \u2014 it is confirmed when you submit."),!0):($(H.reason),!1)}U("[data-next]").forEach(e=>e.onclick=async()=>{if(!(A===1&&!await Y())&&!(A===2&&!o())){if(A===2){let{a,checkIn:r,checkOut:u,nights:d,q:c}=m(),b=re(L,D),H=V(w,t("#guest-id-number")),K=N();t("#review-slot").innerHTML=`
          <dl class="kv">
            <dt>Apartment</dt><dd>${n(a.name)}, ${n(a.neighbourhood)}, ${n(a.city)}</dd>
            <dt>Dates</dt><dd>${G(r)} \u2192 ${G(u)} (${oe(d,"night")})</dd>
            <dt>Times</dt><dd>Check-in <strong>from 2:00 PM</strong> \xB7 Check-out <strong>by 12:00 PM</strong></dd>
            <dt>Guest</dt><dd>${n(t("#guest-first").value)} ${n(t("#guest-last").value)} \xB7 ${n(t("#guest-email").value)} \xB7 ${n(b.valid?b.e164:t("#guest-phone").value)}</dd>
            <dt>ID</dt><dd>${n(H.label||"Government ID")} on file</dd>
            <dt>Updates</dt><dd>${K==="email"?"By email":"By WhatsApp"} \u2014 booking, payment, check-in, stay and check-out messages</dd>
            <dt>Total</dt><dd><strong>${T(c.total)}</strong>${c.deposit?` + ${T(c.deposit)} refundable deposit`:""}</dd>
          </dl>`}v(Math.min(A+1,3))}}),U("[data-back]").forEach(e=>e.onclick=()=>v(Math.max(A-1,1))),B.addEventListener("submit",async e=>{if(e.preventDefault(),!await Y()||!o()){v(1);return}if(!t("#agree-terms").checked){$("Please agree to the terms to continue.");return}let{a,checkIn:r,checkOut:u,nights:d,q:c,adults:b,children:H}=m(),K=`${t("#guest-first").value.trim()} ${t("#guest-last").value.trim()}`.trim(),ne=t("#guest-email").value.trim(),Q=p(),Se=Q.valid?Q.e164:t("#guest-phone").value.trim(),de=V(w,t("#guest-id-number")),Te=N(),x=B.querySelector('button[type="submit"]'),Pe=x?.textContent||"Pay with Paystack";x&&(x.disabled=!0,x.textContent="Preparing your booking\u2026");try{let ae=t("#special-requests").value.trim();x&&(x.textContent=y?"Reserving your stay\u2026":"Creating your account\u2026"),await te(K,ne),x&&(x.textContent="Reserving your stay\u2026");let j=(await _.createBooking({apartmentId:a.id,guestName:K,guestEmail:ne,guestPhone:Se,phoneDialCode:Q.dialCode,phoneCountry:Q.countryName,guestIdType:de.type,guestIdNumber:de.normalized,notificationPreference:Te,checkIn:r,checkOut:u,guests:b+H,totalAmount:c.total,notes:ae})).booking?.reference;if(!j)throw new Error("The booking could not be saved. Please try again.");x&&(x.textContent="Opening Paystack\u2026");let ue=await _.paystackInit({email:ne,amount:c.total,reference:j,bookingReference:j,metadata:{bookingReference:j,apartmentId:a.id}});if(ue.authorizationUrl){location.href=ue.authorizationUrl;return}location.href=`${O("booking-success.html")}?ref=${encodeURIComponent(j)}`}catch(ae){$(ae.message||"Could not start payment. Please try again."),x&&(x.disabled=!1,x.textContent=Pe)}})}}var ee=t("#booking-success-root");if(ee){let h=M("reference")||M("trxref"),R=M("ref")||h;(async()=>{let g=null;if(h){ee.innerHTML=`<div class="card info-card" style="text-align:center">
        <h2>Verifying payment\u2026</h2>
        <p class="small">Confirming transaction <strong>${n(h)}</strong> with Paystack.</p>
      </div>`;try{g=await _.paystackVerify(h)}catch(v){g={ok:!1,paid:!1,error:v.message}}}let E=null;if(R)try{E=(await _.lookupBooking({reference:R})).bookings?.[0]||null}catch{}let s=E;if(!s&&!g){ee.innerHTML=`<div class="empty-state"><h3>Booking not found</h3>
        <p>Check your reference, or look the booking up with your email.</p>
        <a class="btn btn-primary" href="${O("booking-lookup.html")}">Find my booking</a></div>`;return}let l=!!g?.paid||["confirmed","checked_in","completed"].includes(s?.status),L=l?"Confirmed \xB7 Paid":g?.error?"Verification failed":s?.status||"pending",D=l?"badge-success":"badge-warning",i=s?.reference||R||"\u2014",w=s?.total_amount??s?.total??g?.amount??0,p=s?.guest_name||"",I=s?.guest_email||"",N=s?.check_in||s?.checkIn?G(String(s.check_in||s.checkIn).slice(0,10)):"",f=s?.check_out||s?.checkOut?G(String(s.check_out||s.checkOut).slice(0,10)):"",C=N&&f?`${N} \u2192 ${f}`:"",m=g?.reference||h||"",y=g?.paidAt||s?.paid_at||s?.paidAt||(l?new Date().toISOString():""),k=y?X(y):"",W=s?.created_at||s?.createdAt?X(s.created_at||s.createdAt):"",F=T(Number(w)),te=l?[`Hello ${S.businessName}, I have completed payment for my booking.`,`Reference: ${i}`,...m?[`Paystack Ref: ${m}`]:[],...p?[`Guest: ${p}`]:[],...I?[`Guest Email: ${I}`]:[],...C?[`Stay Dates: ${C}`]:[],`Amount Paid: ${F}`,`Payment Date & Time: ${k}`,"Status: Paid \xB7 Confirmed"].join(`
`):`Hello ${S.businessName}, I need help with my booking.
Reference: ${i}${p?`
Guest: ${p}`:""}`,A=`https://wa.me/${S.whatsapp}?text=${encodeURIComponent(te)}`;if(ee.innerHTML=`<div class="card info-card" style="text-align:center">
      <div class="success-icon">${l?"\u2713":"!"}</div>
      <h2 style="margin-block:1rem .5rem">${l?"Payment confirmed":"Booking request received"}</h2>
      <p>${l?"Your payment has been confirmed and your reservation is complete.":g?.error?n(g.error):"Complete payment to confirm your reservation."}</p>
      <p style="margin-block:1rem">Reference<br><strong style="font-size:1.4rem">${n(i)}</strong></p>
      <span class="badge ${D}">Status: ${n(L)}</span>
      <dl class="kv" style="text-align:left;margin-top:1.6rem">
        ${p?`<dt>Guest</dt><dd>${n(p)}</dd>`:""}
        ${C?`<dt>Dates</dt><dd>${n(C)}</dd>`:""}
        ${m?`<dt>Payment Ref</dt><dd>${n(m)}</dd>`:""}
        ${l&&k?`<dt>Payment Date &amp; Time</dt><dd>${n(k)}</dd>`:""}
        ${W?`<dt>Booked</dt><dd>${n(W)}</dd>`:""}
        <dt>Total</dt><dd><strong>${F}</strong></dd>
      </dl>
      ${l?`<div style="display:flex;gap:.6rem;justify-content:center;margin-top:1.4rem;flex-wrap:wrap">
        <button class="btn btn-primary" type="button" id="btn-receipt-pdf">View / Save PDF Receipt</button>
        <button class="btn btn-outline" type="button" id="btn-receipt-png">Download Image (PNG)</button>
        <button class="btn btn-outline" type="button" id="btn-receipt-copy">Copy Receipt</button>
      </div>`:""}
      <div style="display:flex;gap:.7rem;justify-content:center;margin-top:1.2rem;flex-wrap:wrap">
        ${l?`<a class="btn btn-outline" id="btn-wa-share" href="${A}" target="_blank" rel="noopener">Send payment details on WhatsApp</a>`:`<a class="btn btn-primary" href="${A}" target="_blank" rel="noopener">Quick notify on WhatsApp</a>`}
        <a class="btn btn-outline" href="${O("my-bookings.html")}">View my bookings</a>
        <a class="btn btn-outline" href="${O("contact.html")}">Contact support</a>
      </div></div>`,l){let Y=function(){let o=document.createElement("canvas");o.width=900,o.height=440+z.length*52+120;let e=o.getContext("2d");e.fillStyle="#f4f1ee",e.fillRect(0,0,o.width,o.height),e.fillStyle="#ffffff",e.fillRect(36,36,o.width-72,o.height-72),e.fillStyle="#2b1710",e.fillRect(36,36,o.width-72,150),e.fillStyle="#ffffff",e.font="bold 32px Georgia, serif",e.fillText(v,76,102),e.fillStyle="#d6c5bc",e.font="16px system-ui, sans-serif",e.fillText(S.address||"Luxury Shortlet Stays \xB7 Abuja",76,134),e.fillStyle="#16a34a",e.fillRect(o.width-246,86,170,42),e.fillStyle="#ffffff",e.font="bold 15px system-ui, sans-serif",e.textAlign="center",e.fillText("\u2713 PAID \xB7 CONFIRMED",o.width-161,113),e.textAlign="left",e.fillStyle="#faf7f5",e.fillRect(76,224,o.width-152,92),e.strokeStyle="#e6ddd7",e.lineWidth=1.5,e.strokeRect(76,224,o.width-152,92),e.fillStyle="#6b7280",e.font="15px system-ui, sans-serif",e.fillText("AMOUNT PAID",104,258),e.fillStyle="#2b1710",e.font="bold 34px system-ui, sans-serif",e.fillText(F,104,298),e.textAlign="right",e.fillStyle="#6b7280",e.font="14px system-ui, sans-serif",e.fillText("BOOKING REF",o.width-104,258),e.fillStyle="#111827",e.font="bold 24px system-ui, sans-serif",e.fillText(i,o.width-104,294),e.textAlign="left";let a=370;for(let[r,u]of z)e.fillStyle="#6b7280",e.font="17px system-ui, sans-serif",e.fillText(r,76,a),e.fillStyle="#111827",e.font="600 17px system-ui, sans-serif",e.textAlign="right",e.fillText(String(u),o.width-76,a),e.textAlign="left",e.strokeStyle="#ede8e4",e.lineWidth=1,e.beginPath(),e.moveTo(76,a+18),e.lineTo(o.width-76,a+18),e.stroke(),a+=52;return e.fillStyle="#6b7280",e.font="15px system-ui, sans-serif",e.textAlign="center",e.fillText(`Thank you for staying with ${v}.`,o.width/2,a+36),e.font="13px system-ui, sans-serif",e.fillStyle="#9ca3af",e.fillText("Official electronic receipt \xB7 Verified via Paystack",o.width/2,a+62),o},v=S.businessName||"Mosphat Luxury Apartment",z=[["Booking Reference",i],...m?[["Paystack Reference",m]]:[],...p?[["Guest Name",p]]:[],...C?[["Stay Dates",C]]:[],["Payment Date & Time",k],...S.phone?[["Contact Phone",S.phone]]:[],...S.email?[["Contact Email",S.email]]:[]];t("#btn-receipt-pdf")?.addEventListener("click",()=>{let o=window.open("","_blank","width=760,height=900");if(!o){$("Allow pop-ups to open your printable receipt.");return}let e=z.map(([a,r])=>`<tr><td>${n(a)}</td><td class="val">${n(r)}</td></tr>`).join("");o.document.write(`<!doctype html><html><head><title>Receipt ${n(i)} \u2014 ${n(v)}</title>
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
              <div><h1>${n(v)}</h1><p>${n(S.address||"Luxury Shortlet Stays \xB7 Abuja")}</p></div>
              <span class="pill">\u2713 PAID \xB7 CONFIRMED</span>
            </div>
            <div class="body">
              <div class="summary">
                <div><div class="lbl">Amount Paid</div><div class="amt">${n(F)}</div></div>
                <div><div class="lbl" style="text-align:right">Booking Ref</div><div class="ref">${n(i)}</div></div>
              </div>
              <table>${e}</table>
              <div class="foot">Thank you for staying with ${n(v)}.<small>Official electronic receipt \xB7 Verified via Paystack</small></div>
              <button class="btn no-print" onclick="window.print()">Print / Save as PDF</button>
            </div>
          </div></body></html>`),o.document.close()}),t("#btn-receipt-png")?.addEventListener("click",()=>{let o=Y(),e=document.createElement("a");e.download=`receipt-${i}.png`,e.href=o.toDataURL("image/png"),e.click(),$("Receipt image downloaded.")}),t("#btn-receipt-copy")?.addEventListener("click",async()=>{let o=[`${v} \u2014 OFFICIAL PAYMENT RECEIPT`,"Status: PAID \xB7 CONFIRMED",`Amount Paid: ${F}`,...z.map(([e,a])=>`${e}: ${a}`)].join(`
`);try{await navigator.clipboard.writeText(o),$("Receipt copied to clipboard.")}catch{$("Could not copy receipt.")}}),t("#btn-wa-share")?.addEventListener("click",o=>{o.preventDefault(),window.open(A,"_blank","noopener"),$("Opening WhatsApp with your payment details.")})}})()}var ce=t("#lookup-form");ce&&ce.addEventListener("submit",h=>{h.preventDefault();let R=t("#lookup-ref").value,g=t("#lookup-email").value,E=P(t("#lookup-ref"),Z(R)?"":"Enter your booking reference");if(E=P(t("#lookup-email"),se(g)?"":"Enter the email used for the booking")&&E,!E)return;let s=t("#lookup-result"),l=ce.querySelector('button[type="submit"]'),L=l?.textContent||"Find booking";l&&(l.disabled=!0,l.textContent="Looking\u2026"),s.innerHTML='<p class="small">Checking that reference\u2026</p>';let D=()=>{l&&(l.disabled=!1,l.textContent=L)};(async()=>{let i=null,w="";try{i=(await _.lookupBooking({reference:R.trim(),email:g.trim()})).bookings?.[0]||null}catch(k){w=k.message||""}if(D(),!i){s.innerHTML=`<div class="empty-state"><h3>No booking found</h3>
          <p>${n(w||"Check the reference and email, then try again.")}</p>
          <a class="btn btn-outline btn-sm" href="${O("contact.html")}">Message us</a></div>`;return}let p=i.apartment_id||i.apartmentId,I=q.getById(p),N=i.guest_name?n(i.guest_name):`${n(i.guest?.firstName||"")} ${n(i.guest?.lastName||"")}`.trim(),f=String(i.check_in||i.checkIn||"").slice(0,10),C=String(i.check_out||i.checkOut||"").slice(0,10),m=i.paid_at||i.paidAt||"",y=Number(i.total_amount??i.total??0);s.innerHTML=`<div class="card info-card">
        <div class="flex-between"><h3>${n(i.reference)}</h3>
        <span class="badge ${i.status==="cancelled"?"":"badge-success"}">${n(i.status)}</span></div>
        <dl class="kv" style="margin-top:1.2rem">
          <dt>Apartment</dt><dd>${I?n(I.name)+", "+n(I.city):"\u2014"}</dd>
          ${N?`<dt>Guest</dt><dd>${N}</dd>`:""}
          <dt>Dates</dt><dd>${G(f)} \u2192 ${G(C)}</dd>
          ${m?`<dt>Payment Date &amp; Time</dt><dd>${n(X(m))}</dd>`:""}
          <dt>Total</dt><dd><strong>${T(y)}</strong></dd>
        </dl>
        <a class="btn btn-outline" style="margin-top:1.2rem" href="${O("booking-success.html")}?ref=${encodeURIComponent(i.reference)}">Open receipt</a>
      </div>`})()});
