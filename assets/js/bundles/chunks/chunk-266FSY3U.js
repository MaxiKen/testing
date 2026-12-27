function c(t,{page:a,totalPages:i,total:e,pageSize:r,onPage:o}){if(!t)return;if(i<=1){t.innerHTML=e?`<p class="pagination-info">Showing all ${e} result${e===1?"":"s"}</p>`:"";return}let s=[];for(let n=1;n<=i;n++)n===1||n===i||Math.abs(n-a)<=1?s.push(n):s[s.length-1]!=="\u2026"&&s.push("\u2026");t.innerHTML=`<nav class="pagination" aria-label="Pagination">
      <button class="page-btn" data-page="${a-1}" ${a===1?"disabled":""}>\u2039 Prev</button>
      ${s.map(n=>n==="\u2026"?'<span aria-hidden="true">\u2026</span>':`<button class="page-btn ${n===a?"active":""}" data-page="${n}" ${n===a?'aria-current="page"':""}>${n}</button>`).join("")}
      <button class="page-btn" data-page="${a+1}" ${a===i?"disabled":""}>Next \u203A</button>
    </nav>
    <p class="pagination-info">Page ${a} of ${i} \xB7 ${e} result${e===1?"":"s"} \xB7 ${r} per page</p>`,t.querySelectorAll("[data-page]").forEach(n=>n.onclick=()=>o(+n.dataset.page))}var u=(t,a,i)=>t.slice((a-1)*i,a*i);export{c as a,u as b};
