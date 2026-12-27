import{a as E,b as oe}from"../chunks/chunk-QLUX7VJA.js";import{a as X,b as le,c as V,d as S}from"../chunks/chunk-BYD2PBAU.js";import{a as se}from"../chunks/chunk-NX7UJFMM.js";import{b as Z}from"../chunks/chunk-2SKN44BX.js";import{c as re,e as q,f as F}from"../chunks/chunk-XOQZ457S.js";import{a as w,b as L,c as J,d as j}from"../chunks/chunk-TE4FQXTS.js";import{a as x}from"../chunks/chunk-5NPXUZTV.js";import{a,b as U,c as C,d as n,f as I,h as ae,j as Q,m as ne,o as ie,r as $}from"../chunks/chunk-AKYX432G.js";var D=a("#booking-form");if(D){let h=document.createElement("p");h.className="small muted",h.setAttribute("role","status"),h.textContent="Loading apartments\u2026";let R=D.querySelector(".steps");R?R.after(h):D.prepend(h);let f=await re;if(h.remove(),!f.ok)Z(D,{title:"We could not load the apartments",message:ie(f.error),retryLabel:"Try again",onRetry:()=>location.reload()});else if(!F.getAll().length)Z(D,{title:"Nothing is bookable right now",message:"Our apartments are being updated. Message us and we will help you find dates."});else{let s=function(){let t=z();if(!t)return;let r=a("#bk-checkin").value,l=a("#bk-checkout").value,d=r&&l?Math.max(ne(r,l),0):0,c=F.quote(t,d),p=+a("#bk-adults").value||0,i=+a("#bk-children").value||0;return a("#booking-summary").innerHTML=`
        ${t.images?.[0]?`<img src="${ae(t.images[0].src)}" alt="${n(t.images[0].alt)}">`:""}
        <div class="summary-body">
          <div><h3 style="font-size:1.15rem">${n(t.name)}</h3>
          <p class="small">${n(t.neighbourhood)}, ${n(t.city)}</p></div>
          <dl class="kv" style="grid-template-columns:110px 1fr">
            <dt>Check-in</dt><dd>${r?L(r):"Select date"}</dd>
            <dt>Check-out</dt><dd>${l?L(l):"Select date"}</dd>
            <dt>Guests</dt><dd>${p} adult${p===1?"":"s"}${i?`, ${i} child${i===1?"":"ren"}`:""}</dd>
          </dl>
          <div class="price-lines">
            ${d?`<div><span>${w(c.nightly)} \xD7 ${J(d,"night")}</span><span>${w(c.subtotal)}</span></div>
              ${c.discount?`<div><span>Discount</span><span>\u2212${w(c.discount)}</span></div>`:""}
              ${c.cleaning?`<div><span>Cleaning fee</span><span>${w(c.cleaning)}</span></div>`:""}
              ${c.deposit?`<div><span>Refundable deposit (separate)</span><span>${w(c.deposit)}</span></div>`:""}
              <div class="price-total"><span>Total</span><span>${w(c.total)}</span></div>`:'<p class="form-note">Select dates to see pricing.</p>'}
          </div>
        </div>`,{a:t,checkIn:r,checkOut:l,nights:d,q:c,adults:p,children:i}},M=function(){if(m){if(y){let t=a("#guest-email");t&&(t.value=y.email,t.readOnly=!0,t.title="Bookings always use your account email."),m.innerHTML=`<p class="form-note">Paying as <strong>${n(y.email)}</strong>. This booking, its receipt and any refund stay in this account. <a class="text-link" href="${I("login.html")}">Use a different account</a></p>`,s();return}m.dataset.ready!=="true"&&(m.dataset.ready="true",m.innerHTML=`
        <p class="form-note">You need an account to pay \u2014 that is how your booking, receipt and any refund stay yours. It takes about 15 seconds and reuses the details you just entered.</p>
        <div class="form-grid">
          <div class="field"><label>Choose a password</label><input id="acct-password" type="password" autocomplete="new-password"><p class="field-note small muted">At least 8 characters.</p><p class="field-error"></p></div>
          <div class="field"><label>Repeat password</label><input id="acct-confirm" type="password" autocomplete="new-password"><p class="field-error"></p></div>
        </div>
        <p class="small">Already have an account? <a class="text-link" href="${I("login.html")}">Log in first</a>, then come back here \u2014 your dates and details are kept while you do.</p>`)}},k=function(t){g=t,U(".booking-step").forEach((r,l)=>r.classList.toggle("active",l===t-1)),U(".step-pill").forEach((r,l)=>r.classList.toggle("active",l===t-1)),window.scrollTo({top:0,behavior:"smooth"})},G=function(){let t=!0;return t=S(a("#guest-first"),V(a("#guest-first").value)?"":"Enter your first name")&&t,t=S(a("#guest-last"),V(a("#guest-last").value)?"":"Enter your last name")&&t,t=S(a("#guest-email"),X(a("#guest-email").value)?"":"Enter a valid email address")&&t,t=S(a("#guest-phone"),le(a("#guest-phone").value)?"":"Enter a valid phone number, e.g. +234 801 234 5678")&&t,t},P=F.getAll(),o=a("#bk-apartment");o.innerHTML=P.map(t=>`<option value="${t.slug}">${n(t.name)} \u2014 ${n(t.neighbourhood)}, ${n(t.city)}</option>`).join(""),C("slug")&&(o.value=C("slug")),a("#bk-checkin").value=C("checkIn"),a("#bk-checkout").value=C("checkOut"),a("#bk-checkin").min=Q(),a("#bk-checkout").min=Q();let u=+C("guests")||2;a("#bk-adults").value=Math.max(1,u);let T=se.getProfile();T&&(a("#guest-first").value=T.firstName||"",a("#guest-last").value=T.lastName||"",a("#guest-email").value=T.email||"",a("#guest-phone").value=T.phone||"",a("#guest-country").value=T.country||"Nigeria");let z=()=>F.getBySlug(o.value)||P[0];D.addEventListener("change",s),D.addEventListener("input",s),s();let y=null,m=a("#account-slot"),O=async()=>{try{let t=await E.authSession(),r=t?.user||t?.session?.user||null;return r?.email?r:null}catch{return null}};async function _(t,r){if(y)return y;let l=a("#acct-password")?.value||"",d=a("#acct-confirm")?.value||"",c=S(a("#acct-password"),l.length>=8?"":"Use at least 8 characters");if(c=S(a("#acct-confirm"),l&&d===l?"":"Passwords do not match")&&c,!c)throw new Error("Choose a password to create your account.");try{await E.authSignUp(t,r,l)}catch{try{await E.authSignIn(r,l)}catch{throw new Error("That email already has an account. Log in first, then come back \u2014 this page keeps your dates.")}}return y={email:r,name:t},oe.setUser({email:r,name:t,phone:a("#guest-phone").value.trim(),country:a("#guest-country").value,role:"guest"}),M(),x("Account created \u2014 you are signed in."),y}(async()=>(y=await O(),M()))();let g=1;async function B(t){return q.hasFreshData(t)?!0:(await q.load(t.id)).ok}async function A(){let{a:t,checkIn:r,checkOut:l,adults:d,children:c}=s(),p=!0;if(p=S(a("#bk-checkin"),r?"":"Select a check-in date")&&p,p=S(a("#bk-checkout"),l?"":"Select a check-out date")&&p,!p)return!1;let i=await B(t),e=q.check(t,r,l);return e.available?d<1?(x("At least one adult is required."),!1):d+c>t.maxGuests?(x(`This apartment sleeps a maximum of ${t.maxGuests} guests.`),!1):(i||x("We could not re-check availability just now \u2014 it is confirmed when you submit."),!0):(x(e.reason),!1)}U("[data-next]").forEach(t=>t.onclick=async()=>{if(!(g===1&&!await A())&&!(g===2&&!G())){if(g===2){let{a:r,checkIn:l,checkOut:d,nights:c,q:p}=s();a("#review-slot").innerHTML=`
          <dl class="kv">
            <dt>Apartment</dt><dd>${n(r.name)}, ${n(r.neighbourhood)}, ${n(r.city)}</dd>
            <dt>Dates</dt><dd>${L(l)} \u2192 ${L(d)} (${J(c,"night")})</dd>
            <dt>Guest</dt><dd>${n(a("#guest-first").value)} ${n(a("#guest-last").value)} \xB7 ${n(a("#guest-email").value)} \xB7 ${n(a("#guest-phone").value)}</dd>
            <dt>Total</dt><dd><strong>${w(p.total)}</strong>${p.deposit?` + ${w(p.deposit)} refundable deposit`:""}</dd>
          </dl>`}k(Math.min(g+1,3))}}),U("[data-back]").forEach(t=>t.onclick=()=>k(Math.max(g-1,1))),D.addEventListener("submit",async t=>{if(t.preventDefault(),!await A()||!G()){k(1);return}if(!a("#agree-terms").checked){x("Please agree to the terms to continue.");return}let{a:r,checkIn:l,checkOut:d,nights:c,q:p,adults:i,children:e}=s(),b=`${a("#guest-first").value.trim()} ${a("#guest-last").value.trim()}`.trim(),N=a("#guest-email").value.trim(),Y=a("#guest-phone").value.trim(),v=D.querySelector('button[type="submit"]'),ce=v?.textContent||"Pay with Paystack";v&&(v.disabled=!0,v.textContent="Preparing your booking\u2026");try{let K=a("#special-requests").value.trim();v&&(v.textContent=y?"Reserving your stay\u2026":"Creating your account\u2026"),await _(b,N),v&&(v.textContent="Reserving your stay\u2026");let H=(await E.createBooking({apartmentId:r.id,guestName:b,guestEmail:N,guestPhone:Y,checkIn:l,checkOut:d,guests:i+e,totalAmount:p.total,notes:K})).booking?.reference;if(!H)throw new Error("The booking could not be saved. Please try again.");v&&(v.textContent="Opening Paystack\u2026");let te=await E.paystackInit({email:N,amount:p.total,reference:H,bookingReference:H,metadata:{bookingReference:H,apartmentId:r.id}});if(te.authorizationUrl){location.href=te.authorizationUrl;return}location.href=`${I("booking-success.html")}?ref=${encodeURIComponent(H)}`}catch(K){x(K.message||"Could not start payment. Please try again."),v&&(v.disabled=!1,v.textContent=ce)}})}}var W=a("#booking-success-root");if(W){let h=C("reference")||C("trxref"),R=C("ref")||h;(async()=>{let f=null;if(h){W.innerHTML=`<div class="card info-card" style="text-align:center">
        <h2>Verifying payment\u2026</h2>
        <p class="small">Confirming transaction <strong>${n(h)}</strong> with Paystack.</p>
      </div>`;try{f=await E.paystackVerify(h)}catch(d){f={ok:!1,paid:!1,error:d.message}}}let P=null;if(R)try{P=(await E.lookupBooking({reference:R})).bookings?.[0]||null}catch{}let o=P;if(!o&&!f){W.innerHTML=`<div class="empty-state"><h3>Booking not found</h3>
        <p>Check your reference, or look the booking up with your email.</p>
        <a class="btn btn-primary" href="${I("booking-lookup.html")}">Find my booking</a></div>`;return}let u=!!f?.paid||["confirmed","checked_in","completed"].includes(o?.status),T=u?"Confirmed \xB7 Paid":f?.error?"Verification failed":o?.status||"pending",z=u?"badge-success":"badge-warning",s=o?.reference||R||"\u2014",y=o?.total_amount??o?.total??f?.amount??0,m=o?.guest_name||"",O=o?.guest_email||"",M=o?.check_in||o?.checkIn?L(String(o.check_in||o.checkIn).slice(0,10)):"",_=o?.check_out||o?.checkOut?L(String(o.check_out||o.checkOut).slice(0,10)):"",g=M&&_?`${M} \u2192 ${_}`:"",k=f?.reference||h||"",B=f?.paidAt||o?.paid_at||o?.paidAt||(u?new Date().toISOString():""),A=B?j(B):"",G=o?.created_at||o?.createdAt?j(o.created_at||o.createdAt):"",t=w(Number(y)),r=u?[`Hello ${$.businessName}, I have completed payment for my booking.`,`Reference: ${s}`,...k?[`Paystack Ref: ${k}`]:[],...m?[`Guest: ${m}`]:[],...O?[`Guest Email: ${O}`]:[],...g?[`Stay Dates: ${g}`]:[],`Amount Paid: ${t}`,`Payment Date & Time: ${A}`,"Status: Paid \xB7 Confirmed"].join(`
`):`Hello ${$.businessName}, I need help with my booking.
Reference: ${s}${m?`
Guest: ${m}`:""}`,l=`https://wa.me/${$.whatsapp}?text=${encodeURIComponent(r)}`;if(W.innerHTML=`<div class="card info-card" style="text-align:center">
      <div class="success-icon">${u?"\u2713":"!"}</div>
      <h2 style="margin-block:1rem .5rem">${u?"Payment confirmed":"Booking request received"}</h2>
      <p>${u?"Your payment has been verified by our server and your reservation is confirmed.":f?.error?n(f.error):"Complete payment to confirm your reservation."}</p>
      <p style="margin-block:1rem">Reference<br><strong style="font-size:1.4rem">${n(s)}</strong></p>
      <span class="badge ${z}">Status: ${n(T)}</span>
      <dl class="kv" style="text-align:left;margin-top:1.6rem">
        ${m?`<dt>Guest</dt><dd>${n(m)}</dd>`:""}
        ${g?`<dt>Dates</dt><dd>${n(g)}</dd>`:""}
        ${k?`<dt>Payment Ref</dt><dd>${n(k)}</dd>`:""}
        ${u&&A?`<dt>Payment Date &amp; Time</dt><dd>${n(A)}</dd>`:""}
        ${G?`<dt>Booked</dt><dd>${n(G)}</dd>`:""}
        <dt>Total</dt><dd><strong>${t}</strong></dd>
      </dl>
      ${u?`<div style="display:flex;gap:.6rem;justify-content:center;margin-top:1.4rem;flex-wrap:wrap">
        <button class="btn btn-primary" type="button" id="btn-receipt-pdf">View / Save PDF Receipt</button>
        <button class="btn btn-outline" type="button" id="btn-receipt-png">Download Image (PNG)</button>
        <button class="btn btn-outline" type="button" id="btn-receipt-copy">Copy Receipt</button>
      </div>`:""}
      <div style="display:flex;gap:.7rem;justify-content:center;margin-top:1.2rem;flex-wrap:wrap">
        ${u?`<a class="btn btn-outline" id="btn-wa-share" href="${l}" target="_blank" rel="noopener">Send payment details on WhatsApp</a>`:`<a class="btn btn-primary" href="${l}" target="_blank" rel="noopener">Quick notify on WhatsApp</a>`}
        <a class="btn btn-outline" href="${I("my-bookings.html")}">View my bookings</a>
        <a class="btn btn-outline" href="${I("contact.html")}">Contact support</a>
      </div></div>`,u){let p=function(){let i=document.createElement("canvas");i.width=900,i.height=440+c.length*52+120;let e=i.getContext("2d");e.fillStyle="#f4f1ee",e.fillRect(0,0,i.width,i.height),e.fillStyle="#ffffff",e.fillRect(36,36,i.width-72,i.height-72),e.fillStyle="#2b1710",e.fillRect(36,36,i.width-72,150),e.fillStyle="#ffffff",e.font="bold 32px Georgia, serif",e.fillText(d,76,102),e.fillStyle="#d6c5bc",e.font="16px system-ui, sans-serif",e.fillText($.address||"Luxury Shortlet Stays \xB7 Abuja",76,134),e.fillStyle="#16a34a",e.fillRect(i.width-246,86,170,42),e.fillStyle="#ffffff",e.font="bold 15px system-ui, sans-serif",e.textAlign="center",e.fillText("\u2713 PAID \xB7 CONFIRMED",i.width-161,113),e.textAlign="left",e.fillStyle="#faf7f5",e.fillRect(76,224,i.width-152,92),e.strokeStyle="#e6ddd7",e.lineWidth=1.5,e.strokeRect(76,224,i.width-152,92),e.fillStyle="#6b7280",e.font="15px system-ui, sans-serif",e.fillText("AMOUNT PAID",104,258),e.fillStyle="#2b1710",e.font="bold 34px system-ui, sans-serif",e.fillText(t,104,298),e.textAlign="right",e.fillStyle="#6b7280",e.font="14px system-ui, sans-serif",e.fillText("BOOKING REF",i.width-104,258),e.fillStyle="#111827",e.font="bold 24px system-ui, sans-serif",e.fillText(s,i.width-104,294),e.textAlign="left";let b=370;for(let[N,Y]of c)e.fillStyle="#6b7280",e.font="17px system-ui, sans-serif",e.fillText(N,76,b),e.fillStyle="#111827",e.font="600 17px system-ui, sans-serif",e.textAlign="right",e.fillText(String(Y),i.width-76,b),e.textAlign="left",e.strokeStyle="#ede8e4",e.lineWidth=1,e.beginPath(),e.moveTo(76,b+18),e.lineTo(i.width-76,b+18),e.stroke(),b+=52;return e.fillStyle="#6b7280",e.font="15px system-ui, sans-serif",e.textAlign="center",e.fillText(`Thank you for staying with ${d}.`,i.width/2,b+36),e.font="13px system-ui, sans-serif",e.fillStyle="#9ca3af",e.fillText("Official electronic receipt \xB7 Verified via Paystack",i.width/2,b+62),i},d=$.businessName||"Mosphat Luxury Apartment",c=[["Booking Reference",s],...k?[["Paystack Reference",k]]:[],...m?[["Guest Name",m]]:[],...g?[["Stay Dates",g]]:[],["Payment Date & Time",A],...$.phone?[["Contact Phone",$.phone]]:[],...$.email?[["Contact Email",$.email]]:[]];a("#btn-receipt-pdf")?.addEventListener("click",()=>{let i=window.open("","_blank","width=760,height=900");if(!i){x("Allow pop-ups to open your printable receipt.");return}let e=c.map(([b,N])=>`<tr><td>${n(b)}</td><td class="val">${n(N)}</td></tr>`).join("");i.document.write(`<!doctype html><html><head><title>Receipt ${n(s)} \u2014 ${n(d)}</title>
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
              <div><h1>${n(d)}</h1><p>${n($.address||"Luxury Shortlet Stays \xB7 Abuja")}</p></div>
              <span class="pill">\u2713 PAID \xB7 CONFIRMED</span>
            </div>
            <div class="body">
              <div class="summary">
                <div><div class="lbl">Amount Paid</div><div class="amt">${n(t)}</div></div>
                <div><div class="lbl" style="text-align:right">Booking Ref</div><div class="ref">${n(s)}</div></div>
              </div>
              <table>${e}</table>
              <div class="foot">Thank you for staying with ${n(d)}.<small>Official electronic receipt \xB7 Verified via Paystack</small></div>
              <button class="btn no-print" onclick="window.print()">Print / Save as PDF</button>
            </div>
          </div></body></html>`),i.document.close()}),a("#btn-receipt-png")?.addEventListener("click",()=>{let i=p(),e=document.createElement("a");e.download=`receipt-${s}.png`,e.href=i.toDataURL("image/png"),e.click(),x("Receipt image downloaded.")}),a("#btn-receipt-copy")?.addEventListener("click",async()=>{let i=[`${d} \u2014 OFFICIAL PAYMENT RECEIPT`,"Status: PAID \xB7 CONFIRMED",`Amount Paid: ${t}`,...c.map(([e,b])=>`${e}: ${b}`)].join(`
`);try{await navigator.clipboard.writeText(i),x("Receipt copied to clipboard.")}catch{x("Could not copy receipt.")}}),a("#btn-wa-share")?.addEventListener("click",i=>{i.preventDefault(),window.open(l,"_blank","noopener"),x("Opening WhatsApp with your payment details.")})}})()}var ee=a("#lookup-form");ee&&ee.addEventListener("submit",h=>{h.preventDefault();let R=a("#lookup-ref").value,f=a("#lookup-email").value,P=S(a("#lookup-ref"),V(R)?"":"Enter your booking reference");if(P=S(a("#lookup-email"),X(f)?"":"Enter the email used for the booking")&&P,!P)return;let o=a("#lookup-result"),u=ee.querySelector('button[type="submit"]'),T=u?.textContent||"Find booking";u&&(u.disabled=!0,u.textContent="Looking\u2026"),o.innerHTML='<p class="small">Checking that reference\u2026</p>';let z=()=>{u&&(u.disabled=!1,u.textContent=T)};(async()=>{let s=null,y="";try{s=(await E.lookupBooking({reference:R.trim(),email:f.trim()})).bookings?.[0]||null}catch(A){y=A.message||""}if(z(),!s){o.innerHTML=`<div class="empty-state"><h3>No booking found</h3>
          <p>${n(y||"Check the reference and email, then try again.")}</p>
          <a class="btn btn-outline btn-sm" href="${I("contact.html")}">Message us</a></div>`;return}let m=s.apartment_id||s.apartmentId,O=F.getById(m),M=s.guest_name?n(s.guest_name):`${n(s.guest?.firstName||"")} ${n(s.guest?.lastName||"")}`.trim(),_=String(s.check_in||s.checkIn||"").slice(0,10),g=String(s.check_out||s.checkOut||"").slice(0,10),k=s.paid_at||s.paidAt||"",B=Number(s.total_amount??s.total??0);o.innerHTML=`<div class="card info-card">
        <div class="flex-between"><h3>${n(s.reference)}</h3>
        <span class="badge ${s.status==="cancelled"?"":"badge-success"}">${n(s.status)}</span></div>
        <dl class="kv" style="margin-top:1.2rem">
          <dt>Apartment</dt><dd>${O?n(O.name)+", "+n(O.city):"\u2014"}</dd>
          ${M?`<dt>Guest</dt><dd>${M}</dd>`:""}
          <dt>Dates</dt><dd>${L(_)} \u2192 ${L(g)}</dd>
          ${k?`<dt>Payment Date &amp; Time</dt><dd>${n(j(k))}</dd>`:""}
          <dt>Total</dt><dd><strong>${w(B)}</strong></dd>
        </dl>
        <a class="btn btn-outline" style="margin-top:1.2rem" href="${I("booking-success.html")}?ref=${encodeURIComponent(s.reference)}">Open receipt</a>
      </div>`})()});
