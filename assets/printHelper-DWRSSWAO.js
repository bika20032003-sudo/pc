import{_ as v}from"./index-DAhc2fYU.js";const z=/^data:image\/(png|jpe?g|webp|gif|bmp);base64,[A-Za-z0-9+/=\s]+$/i,A=/^data:(image\/(png|jpe?g|webp|gif|bmp)|application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document);base64,[A-Za-z0-9+/=\s]+$/i,u=["script","noscript","iframe","object","embed","applet","frame","frameset","meta","base","link","svg","math","form","input","textarea","select","button"];function h(i){return String(i??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function S(i){return i?z.test(String(i).trim()):!1}function P(i){return i?A.test(String(i).trim()):!1}function w(i,r="src"){const a=String(i??"").replace(/[\u0000-\u001f\u007f]+/g,"").trim();if(!a)return"";const e=a.toLowerCase();return e.startsWith("data:")?S(a)?a:"":e.startsWith("./")||e.startsWith("../")||e.startsWith("/")||e.startsWith("#")||e.startsWith("https://")||e.startsWith("http://")||String(r).toLowerCase()==="href"&&(e.startsWith("mailto:")||e.startsWith("tel:"))?a:""}function b(i){return String(i??"").replace(/expression\s*\(/gi,"blocked(").replace(/-moz-binding/gi,"blocked").replace(/behavior\s*:/gi,"blocked:").replace(/url\s*\(\s*['"]?\s*(?:javascript:|vbscript:|data:(?!image\/(?:png|jpe?g|webp|gif|bmp);base64,))[^)]*\)/gi,"url(about:blank)")}function j(i){let r=String(i??"");const a=u.join("|");return r=r.replace(new RegExp(`<\\s*(${a})\\b[^>]*>[\\s\\S]*?<\\s*\\/\\s*\\1\\s*>`,"gi"),""),r=r.replace(new RegExp(`<\\s*(${a})\\b[^>]*\\/?>`,"gi"),""),r=r.replace(/<\s*style\b([^>]*)>([\s\S]*?)<\s*\/\s*style\s*>/gi,(e,n,t)=>`<style${n}>${b(t)}</style>`),r=r.replace(/\s+(?:on[a-z0-9_-]+|srcdoc|formaction|xlink:href)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,""),r=r.replace(/\s+style\s*=\s*(["'])([\s\S]*?)\1/gi,(e,n,t)=>` style=${n}${b(t)}${n}`),r=r.replace(/\s+(src|href|poster|action)\s*=\s*(["'])\s*([\s\S]*?)\2/gi,(e,n,t,d)=>{const m=w(d,n);return m?` ${n}=${t}${h(m)}${t}`:` ${n}=${t}${t}`}),r}function _(i){const r=String(i??"");if(!r.trim())return"";if(typeof DOMParser<"u")try{const e=new DOMParser().parseFromString(r,"text/html");if(e&&e.body){const n=u.join(",");return e.body.querySelectorAll(n).forEach(t=>t.remove()),e.body.querySelectorAll("style").forEach(t=>{t.textContent=b(t.textContent||"")}),e.body.querySelectorAll("*").forEach(t=>{const d=Array.from(t.attributes||[]);for(const m of d){const o=m.name.toLowerCase();if(o.startsWith("on")||o==="srcdoc"||o==="formaction"||o==="xlink:href"){t.removeAttribute(m.name);continue}if(o==="style"){t.setAttribute("style",b(m.value));continue}if(o==="src"||o==="href"||o==="poster"||o==="action"){const f=w(m.value,o);f?t.setAttribute(m.name,f):t.removeAttribute(m.name)}}}),e.body.innerHTML}}catch{}return j(r)}let g="";async function E(){if(g)return g;try{g=(await v(()=>import("./moi-logo-b64-BrJI_P2u.js"),[],import.meta.url))?.MOI_LOGO_BASE64||""}catch{}return g}const T=async(i,r="وثيقة رسمية")=>{try{const a=document.getElementById("moi-print-isolated-iframe");a&&a.remove();let e=_(i);if(e.includes("moi-logo.png")){const p=await E();p&&(e=e.replace(/src=["'][^"']*moi-logo\.png[^"']*["']/gi,`src="${p}"`))}const n=!!(i&&(i.includes("size: A4 landscape")||i.includes("printable-force-roster")||i.includes("orientation-landscape")||i.includes("indictment-sheet-page"))),t=document.createElement("iframe");t.id="moi-print-isolated-iframe",t.setAttribute("sandbox","allow-same-origin allow-modals"),t.style.position="fixed",t.style.left="-12000px",t.style.top="0",t.style.width=n?"297mm":"210mm",t.style.height=n?"210mm":"297mm",t.style.border="none",t.style.zIndex="-9999",t.style.opacity="0",t.style.pointerEvents="none",document.body.appendChild(t);let d="./";if(typeof window<"u"&&window.location){const p=window.location.href.split("#")[0].split("?")[0];d=p.endsWith("/")?p:p.substring(0,p.lastIndexOf("/")+1)}const m=Array.from(document.querySelectorAll('style, link[rel="stylesheet"]')).map(p=>p.outerHTML).join(`
`),o=t.contentWindow.document;o.open(),o.write(`
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <meta charset="utf-8" />
        <base href="${h(d)}" />
        <title>${h(r)}</title>
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?family=Almarai:wght@400;700;800&family=Amiri:wght@400;700&family=Cairo:wght@400;600;700;800;900&family=Noto+Naskh+Arabic:wght@400;600;700&family=Scheherazade+New:wght@400;700&family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet">
        ${m}
        <style>
          * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          html, body, body * {
            visibility: visible !important;
          }
          table, tbody, #printable-force-roster, .printable-force-roster-sheet, .printable-roster-container {
            page-break-inside: auto !important;
            break-inside: auto !important;
          }
          tr {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          thead {
            display: table-header-group !important;
          }
          tfoot {
            display: table-footer-group !important;
          }
          .printable-force-roster,
          .printable-roster-container {
            display: block !important;
            width: 100% !important;
            height: auto !important;
            page-break-inside: auto !important;
            break-inside: auto !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .roster-sovereign-header {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
          .roster-data-table {
            page-break-before: avoid !important;
            break-before: avoid !important;
            page-break-inside: auto !important;
            break-inside: auto !important;
          }
          .roster-data-table tbody {
            page-break-inside: auto !important;
            break-inside: auto !important;
          }
          .roster-data-table tr {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .roster-data-table thead {
            display: table-header-group !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .roster-data-table tfoot {
            display: table-footer-group !important;
          }
          @page {
            size: ${n?"A4 landscape":"A4 portrait"};
            margin: ${n?"8mm 10mm":"8mm 14mm"};
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            background: #ffffff !important;
            color: #000000 !important;
            font-family: 'Cairo', 'Amiri', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
            direction: rtl !important;
            overflow: visible !important;
            height: auto !important;
            min-height: 0 !important;
          }
          .sheet-container {
            width: 100%;
            max-width: 520px;
            margin: 0 auto;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .official-a4-letter-sheet {
            position: relative !important;
            box-shadow: none !important;
            border: none !important;
            margin: 0 auto !important;
            width: 100% !important;
            max-width: 100% !important;
            min-height: 0 !important;
            height: auto !important;
            padding: 3mm 10mm !important;
            box-sizing: border-box !important;
            background: #ffffff !important;
            color: #000000 !important;
            display: flex !important;
            flex-direction: column !important;
            direction: rtl !important;
            overflow: visible !important;
          }
          #official-letter-to-print,
          #official-template-to-print {
            min-height: 205mm !important;
          }
          .a4-letter-header-wrap {
            margin-bottom: 6px !important;
          }
          /* Leaves Section Forms: Form ن ش 1/99 & Exit Permit (Clean 1-page A4 within margins) */
          #official-leave-form-99,
          .official-leave-form-sheet {
            display: block !important;
            width: 100% !important;
            max-width: 178mm !important;
            min-height: 0 !important;
            max-height: none !important;
            height: auto !important;
            margin: 0 auto !important;
            padding: 2mm 3mm !important;
            box-sizing: border-box !important;
            background: #ffffff !important;
            color: #000000 !important;
            position: relative !important;
            direction: rtl !important;
            font-family: 'Cairo', Arial, sans-serif !important;
            font-size: 12px !important;
            line-height: 1.55 !important;
            box-shadow: none !important;
            border: none !important;
            overflow: visible !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          #official-leave-form-99 table,
          .official-leave-form-sheet table {
            width: 100% !important;
            max-width: 100% !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          #moi-exit-permit-to-print,
          .official-exit-permit-sheet {
            display: block !important;
            width: 100% !important;
            max-width: 178mm !important;
            min-height: 0 !important;
            max-height: none !important;
            height: auto !important;
            margin: 0 auto !important;
            padding: 2mm 3mm !important;
            box-sizing: border-box !important;
            background: #ffffff !important;
            color: #000000 !important;
            position: relative !important;
            direction: rtl !important;
            font-family: 'Cairo', Arial, sans-serif !important;
            box-shadow: none !important;
            border: none !important;
            overflow: visible !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          #moi-exit-permit-to-print table,
          .official-exit-permit-sheet table {
            width: 100% !important;
            max-width: 100% !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            border-collapse: collapse !important;
          }
          #moi-exit-permit-to-print td,
          .official-exit-permit-sheet td {
            font-family: 'Cairo', Arial, sans-serif !important;
          }
          /* Indictment Sheet (Strict 1-Page A4 Landscape) */
          .indictment-sheet-page {
            display: block !important;
            width: 100% !important;
            max-width: 280mm !important;
            margin: 0 auto !important;
            padding: 6mm 10mm !important;
            box-sizing: border-box !important;
            background: #ffffff !important;
            color: #000000 !important;
            position: relative !important;
            direction: rtl !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
          .indictment-sheet-page table {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          /* 3-Column Sovereign Official Header (Right Arabic, Center Logo, Left English) */
          .a4-letter-header {
            display: flex !important;
            flex-direction: row !important;
            align-items: center !important;
            justify-content: space-between !important;
            width: 100% !important;
            margin-bottom: 4px !important;
            box-sizing: border-box !important;
          }
          .header-lang-right {
            text-align: right !important;
            flex: 1 1 0% !important;
          }
          .title-moi-ar {
            font-size: 19px !important;
            font-weight: 800 !important;
            color: #000000 !important;
            margin: 0 !important;
            letter-spacing: 0 !important;
            line-height: 1.3 !important;
          }
          .title-dir-ar {
            font-size: 15.5px !important;
            font-weight: 700 !important;
            color: #000000 !important;
            margin: 3px 0 0 0 !important;
            letter-spacing: 0 !important;
            line-height: 1.3 !important;
          }
          .header-emblem-center {
            width: 88px !important;
            text-align: center !important;
            flex-shrink: 0 !important;
            margin: 0 10px !important;
          }
          .emblem-img {
            width: 64px !important;
            height: 64px !important;
            object-fit: contain !important;
            display: block !important;
            margin: 0 auto !important;
          }
          .header-lang-left {
            text-align: left !important;
            direction: ltr !important;
            flex: 1 1 0% !important;
            font-family: Arial, Helvetica, sans-serif !important;
          }
          .title-moi-en {
            font-size: 14px !important;
            font-weight: 800 !important;
            color: #000000 !important;
            margin: 0 !important;
            line-height: 1.25 !important;
          }
          .title-dir-en {
            font-size: 12px !important;
            font-weight: 700 !important;
            color: #000000 !important;
            margin: 2px 0 0 0 !important;
            line-height: 1.25 !important;
          }
          /* Metadata Table & QR Code Row */
          .a4-metadata-qr-row {
            display: flex !important;
            flex-direction: row !important;
            align-items: center !important;
            justify-content: space-between !important;
            width: 100% !important;
            margin-bottom: 14px !important;
            box-sizing: border-box !important;
          }
          .official-meta-table-box {
            border: 1px solid #94a3b8 !important;
            border-radius: 6px !important;
            background: #f8fafc !important;
            overflow: hidden !important;
            min-width: 320px !important;
            flex: 0 0 auto !important;
          }
          .meta-row {
            display: flex !important;
            flex-direction: row !important;
            border-bottom: 1px solid #cbd5e1 !important;
          }
          .meta-row:last-child {
            border-bottom: none !important;
          }
          .meta-cell {
            flex: 1 1 0% !important;
            display: flex !important;
            flex-direction: row !important;
            align-items: center !important;
            justify-content: space-between !important;
            padding: 5px 12px !important;
            font-size: 13px !important;
            border-left: 1px solid #cbd5e1 !important;
            white-space: nowrap !important;
          }
          .meta-cell:last-child {
            border-left: none !important;
          }
          .meta-lbl {
            font-weight: 700 !important;
            color: #334155 !important;
            margin-left: 6px !important;
          }
          .meta-val {
            font-weight: 800 !important;
            color: #000000 !important;
            font-family: Arial, sans-serif !important;
            direction: ltr !important;
          }
          .qr-code-box {
            width: 64px !important;
            height: 64px !important;
            border: 1px solid #cbd5e1 !important;
            border-radius: 4px !important;
            padding: 2px !important;
            background: #ffffff !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            flex-shrink: 0 !important;
          }
          .qr-img {
            width: 58px !important;
            height: 58px !important;
            display: block !important;
          }
          /* Subject Box */
          .a4-subject-bordered-box {
            border: 1.5px solid #d4af37 !important;
            border-radius: 6px !important;
            padding: 7px 16px !important;
            background: #fffdfa !important;
            margin-bottom: 12px !important;
            display: flex !important;
            flex-direction: row !important;
            align-items: center !important;
            gap: 10px !important;
          }
          .subject-title-lbl {
            font-size: 15px !important;
            font-weight: 800 !important;
            color: #000000 !important;
            white-space: nowrap !important;
          }
          .subject-title-content {
            font-size: 15px !important;
            font-weight: 700 !important;
            color: #000000 !important;
            flex: 1 1 0% !important;
          }
          .a4-reference-subline {
            font-size: 14px !important;
            font-weight: 700 !important;
            color: #000000 !important;
            margin-bottom: 14px !important;
          }
          .a4-recipient-headline {
            text-align: center !important;
            margin-bottom: 6px !important;
          }
          .a4-recipient-headline h3 {
            font-size: 16.5px !important;
            font-weight: 800 !important;
            color: #000000 !important;
            margin: 0 !important;
          }
          .a4-greetings-section {
            margin-bottom: 6px !important;
          }
          .greeting-line-1 {
            font-size: 14.5px !important;
            font-weight: 700 !important;
            margin: 0 0 2px 0 !important;
          }
          .greeting-line-2 {
            font-size: 13.5px !important;
            font-weight: 700 !important;
            margin: 0 !important;
            line-height: 1.35 !important;
          }
          .a4-body-content {
            margin-bottom: 8px !important;
            line-height: 1.62 !important;
            font-size: 14px !important;
            flex: 0 0 auto !important;
          }
          .body-main-clause {
            white-space: pre-line !important;
            font-size: 14px !important;
            line-height: 1.62 !important;
          }
          .moi-letter-table-block,
          .moi-letter-table-block *,
          .moi-letter-table,
          .moi-letter-table * {
            white-space: normal !important;
          }
          .moi-letter-table {
            width: 100% !important;
            border-collapse: collapse !important;
            direction: rtl !important;
            background: #ffffff !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .moi-letter-table tr {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .moi-letter-table th,
          .moi-letter-table td {
            border: 1.25px solid #1e293b !important;
            padding: 5px 8px !important;
            vertical-align: middle !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .body-prayer-line {
            font-size: 14px !important;
            font-weight: 700 !important;
            margin-top: 6px !important;
            margin-bottom: 6px !important;
          }
          /* Signature Block: Anchored cleanly below body closing, aligned per sig_position */
          .a4-signature-block {
            display: flex !important;
            flex-direction: row !important;
            justify-content: flex-end !important;
            width: 100% !important;
            margin-top: 8px !important;
            margin-bottom: 6px !important;
            box-sizing: border-box !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .a4-signature-block.pos-center {
            justify-content: center !important;
          }
          .a4-signature-block.pos-right {
            justify-content: flex-start !important;
          }
          .sig-inner {
            text-align: center !important;
            min-width: 220px !important;
            max-width: 340px !important;
            margin-right: auto !important;
            margin-left: 14px !important;
            display: flex !important;
            flex-direction: column !important;
            align-items: center !important;
            gap: 8px !important;
          }
          .a4-signature-block.pos-center .sig-inner {
            margin-right: auto !important;
            margin-left: auto !important;
          }
          .a4-signature-block.pos-right .sig-inner {
            margin-right: 14px !important;
            margin-left: auto !important;
          }
          .sig-inner.layout-side {
            flex-direction: row !important;
            gap: 16px !important;
          }
          .sig-officer-name {
            font-size: 16px !important;
            font-weight: 800 !important;
            margin: 0 0 2px 0 !important;
            color: #000000 !important;
            white-space: nowrap !important;
          }
          .sig-officer-rank {
            font-size: 14px !important;
            font-weight: 700 !important;
            margin: 0 0 5px 0 !important;
            color: #000000 !important;
            white-space: nowrap !important;
          }
          .official-stamp-seal-circle {
            width: 62px !important;
            height: 62px !important;
            border: 1.5px dashed #1e3a8a !important;
            border-radius: 50% !important;
            margin: 2px auto 0 auto !important;
            display: flex !important;
            flex-direction: column !important;
            align-items: center !important;
            justify-content: center !important;
            flex-shrink: 0 !important;
            text-align: center !important;
          }
          .stamp-inner-text,
          .stamp-top-arc,
          .stamp-center-title,
          .stamp-sub-title {
            font-size: 8.5px !important;
            font-weight: 800 !important;
            color: #1e3a8a !important;
            line-height: 1.25 !important;
            text-align: center !important;
          }
          .stamp-inner-text {
            display: flex !important;
            flex-direction: column !important;
            align-items: center !important;
          }
          .stamp-sub-title {
            color: #b91c1c !important;
            font-size: 7.5px !important;
          }
          .a4-cc-distribution-block {
            margin-top: auto !important;
            margin-bottom: 4px !important;
            border-right: 3px solid #d4af37 !important;
            padding-right: 10px !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .cc-header {
            font-size: 11px !important;
            font-weight: 800 !important;
            color: #000000 !important;
            margin-bottom: 2px !important;
            text-decoration: underline !important;
          }
          .cc-grid-2cols {
            display: flex !important;
            flex-direction: row !important;
            gap: 20px !important;
          }
          .cc-col {
            list-style: none !important;
            padding: 0 !important;
            margin: 0 !important;
            font-size: 10.5px !important;
            line-height: 1.35 !important;
            color: #334155 !important;
          }
          .cc-col li {
            margin-bottom: 1px !important;
          }
          .a4-letter-footer {
            margin-top: auto !important;
            width: 100% !important;
            font-size: 9px !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .a4-cc-distribution-block + .a4-letter-footer {
            margin-top: 4px !important;
          }
          .footer-solid-divider {
            height: 1px !important;
            background: #cbd5e1 !important;
            margin-bottom: 3px !important;
          }
          .footer-details-row {
            display: flex !important;
            flex-direction: row !important;
            flex-wrap: wrap !important;
            gap: 2px 8px !important;
            font-size: 9px !important;
            justify-content: space-between !important;
            color: #64748b !important;
          }
          /* Ensure emblems and stamps render at top quality */
          img {
            max-width: 100%;
            image-rendering: -webkit-optimize-contrast;
          }
          /* Force all print elements to be 100% visible inside isolated print iframe */
          body, body * {
            visibility: visible !important;
          }
        </style>
      </head>
      <body>
        ${e}
      </body>
      </html>
    `),o.close();let f=!1;const y=()=>{if(!f){f=!0;try{t.contentWindow.focus(),t.contentWindow.print()}catch(p){console.warn("Iframe print error, attempting popup print fallback:",p);try{const l=window.open("","_blank");l?(l.document.write(o.documentElement.outerHTML),l.document.close(),l.focus(),setTimeout(()=>{l.print(),l.close()},300)):window.print()}catch{window.print()}}finally{setTimeout(()=>{t&&t.parentNode&&t.parentNode.removeChild(t)},8e3)}}},x=async()=>{try{const p=Array.from(o.querySelectorAll("img")).map(s=>s.complete?Promise.resolve():new Promise(c=>{s.addEventListener("load",c,{once:!0}),s.addEventListener("error",c,{once:!0})})),l=o.fonts&&o.fonts.ready?o.fonts.ready.catch(()=>{}):Promise.resolve();if(await Promise.race([Promise.all([l,...p]),new Promise(s=>setTimeout(s,650))]),!n){const s=o.querySelector("#official-letter-to-print, #official-template-to-print, .official-a4-letter-sheet");if(s){o.body.style.setProperty("width","182mm","important");const c=s.scrollHeight;if(o.body.style.removeProperty("width"),c>910&&c<=1280){const k=Math.max(.76,Math.floor(900/c*100)/100);s.style.setProperty("zoom",String(k),"important"),s.style.setProperty("min-height","0","important")}}}}catch{}y()};t.onload=()=>{setTimeout(x,80)},setTimeout(x,500)}catch(a){console.error("Iframe creation error:",a)}};export{w as a,P as b,h as e,S as i,T as p,_ as s};
