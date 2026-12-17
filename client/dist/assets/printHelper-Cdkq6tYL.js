import{_ as S}from"./index-CxnW8Pgr.js";const j=/^data:image\/(png|jpe?g|webp|gif|bmp);base64,[A-Za-z0-9+/=\s]+$/i,E=/^data:(image\/(png|jpe?g|webp|gif|bmp)|application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document);base64,[A-Za-z0-9+/=\s]+$/i,y=["script","noscript","iframe","object","embed","applet","frame","frameset","meta","base","link","svg","math","form","input","textarea","select","button"];function h(t){return String(t??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function _(t){return t?j.test(String(t).trim()):!1}function C(t){return t?E.test(String(t).trim()):!1}function k(t,r="src"){const a=String(t??"").replace(/[\u0000-\u001f\u007f]+/g,"").trim();if(!a)return"";const i=a.toLowerCase();return i.startsWith("data:")?_(a)?a:"":i.startsWith("./")||i.startsWith("../")||i.startsWith("/")||i.startsWith("#")||i.startsWith("https://")||i.startsWith("http://")||String(r).toLowerCase()==="href"&&(i.startsWith("mailto:")||i.startsWith("tel:"))?a:""}function b(t){return String(t??"").replace(/expression\s*\(/gi,"blocked(").replace(/-moz-binding/gi,"blocked").replace(/behavior\s*:/gi,"blocked:").replace(/url\s*\(\s*['"]?\s*(?:javascript:|vbscript:|data:(?!image\/(?:png|jpe?g|webp|gif|bmp);base64,))[^)]*\)/gi,"url(about:blank)")}function $(t){let r=String(t??"");const a=y.join("|");return r=r.replace(new RegExp(`<\\s*(${a})\\b[^>]*>[\\s\\S]*?<\\s*\\/\\s*\\1\\s*>`,"gi"),""),r=r.replace(new RegExp(`<\\s*(${a})\\b[^>]*\\/?>`,"gi"),""),r=r.replace(/<\s*style\b([^>]*)>([\s\S]*?)<\s*\/\s*style\s*>/gi,(i,n,o)=>`<style${n}>${b(o)}</style>`),r=r.replace(/\s+(?:on[a-z0-9_-]+|srcdoc|formaction|xlink:href)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,""),r=r.replace(/\s+style\s*=\s*(["'])([\s\S]*?)\1/gi,(i,n,o)=>` style=${n}${b(o)}${n}`),r=r.replace(/\s+(src|href|poster|action)\s*=\s*(["'])\s*([\s\S]*?)\2/gi,(i,n,o,e)=>{const l=k(e,n);return l?` ${n}=${o}${h(l)}${o}`:` ${n}=${o}${o}`}),r}function P(t){const r=String(t??"");if(!r.trim())return"";if(typeof DOMParser<"u")try{const i=new DOMParser().parseFromString(r,"text/html");if(i&&i.body){const n=y.join(",");return i.body.querySelectorAll(n).forEach(o=>o.remove()),i.body.querySelectorAll("style").forEach(o=>{o.textContent=b(o.textContent||"")}),i.body.querySelectorAll("*").forEach(o=>{const e=Array.from(o.attributes||[]);for(const l of e){const d=l.name.toLowerCase();if(d.startsWith("on")||d==="srcdoc"||d==="formaction"||d==="xlink:href"){o.removeAttribute(l.name);continue}if(d==="style"){o.setAttribute("style",b(l.value));continue}if(d==="src"||d==="href"||d==="poster"||d==="action"){const p=k(l.value,d);p?o.setAttribute(l.name,p):o.removeAttribute(l.name)}}}),i.body.innerHTML}}catch{}return $(r)}let g="";async function L(){if(g)return g;try{g=(await S(()=>import("./moi-logo-b64-BrJI_P2u.js"),[],import.meta.url))?.MOI_LOGO_BASE64||""}catch{}return g}const M=async(t,r="وثيقة رسمية")=>{try{const a=document.getElementById("moi-print-isolated-iframe");a&&a.remove();let i=P(t);if(i.includes("moi-logo.png")){const m=await L();m&&(i=i.replace(/src=["'][^"']*moi-logo\.png[^"']*["']/gi,`src="${m}"`))}const n=!!(t&&(t.includes("size: A4 landscape")||t.includes("printable-force-roster")||t.includes("orientation-landscape")||t.includes("indictment-sheet-page"))),o=!!(!n&&t&&(t.includes("official-a4-letter-sheet")||t.includes("official-letter-to-print")||t.includes("official-template-to-print"))),e=document.createElement("iframe");e.id="moi-print-isolated-iframe",e.setAttribute("sandbox","allow-same-origin allow-modals"),e.style.position="fixed",e.style.left="-12000px",e.style.top="0",e.style.width=n?"297mm":"210mm",e.style.height=n?"210mm":"297mm",e.style.border="none",e.style.zIndex="-9999",e.style.opacity="0",e.style.pointerEvents="none",document.body.appendChild(e);let l="./";if(typeof window<"u"&&window.location){const m=window.location.href.split("#")[0].split("?")[0];l=m.endsWith("/")?m:m.substring(0,m.lastIndexOf("/")+1)}const d=Array.from(document.querySelectorAll('style, link[rel="stylesheet"]')).map(m=>m.outerHTML).join(`
`),p=e.contentWindow.document;p.open(),p.write(`
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <meta charset="utf-8" />
        <base href="${h(l)}" />
        <title>${h(r)}</title>
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?family=Almarai:wght@400;700;800&family=Amiri:wght@400;700&family=Cairo:wght@400;600;700;800;900&family=Noto+Naskh+Arabic:wght@400;600;700&family=Scheherazade+New:wght@400;700&family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet">
        ${d}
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
            margin: ${n?"8mm 10mm":o?"0":"10mm 14mm"};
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
            width: 210mm !important;
            max-width: 210mm !important;
            min-height: 274mm !important;
            height: auto !important;
            padding: 14mm 18mm !important;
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
            min-height: 274mm !important;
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
            font-size: 9.5px !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .a4-cc-distribution-block + .a4-letter-footer {
            margin-top: 8px !important;
          }
          .footer-solid-divider {
            height: 1px !important;
            background: #cbd5e1 !important;
            margin-bottom: 5px !important;
          }
          .footer-details-row {
            display: flex !important;
            flex-direction: row !important;
            flex-wrap: nowrap !important;
            gap: 6px !important;
            font-size: 9.5px !important;
            justify-content: space-between !important;
            align-items: center !important;
            white-space: nowrap !important;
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
        ${i}
      </body>
      </html>
    `),p.close();let x=!1;const v=()=>{if(!x){x=!0;try{e.contentWindow.focus(),e.contentWindow.print()}catch(m){console.warn("Iframe print error, attempting popup print fallback:",m);try{const c=window.open("","_blank");c?(c.document.write(p.documentElement.outerHTML),c.document.close(),c.focus(),setTimeout(()=>{c.print(),c.close()},300)):window.print()}catch{window.print()}}finally{setTimeout(()=>{e&&e.parentNode&&e.parentNode.removeChild(e)},8e3)}}},u=async()=>{try{const m=Array.from(p.querySelectorAll('link[rel="stylesheet"]')).map(s=>s.sheet?Promise.resolve():new Promise(f=>{s.addEventListener("load",f,{once:!0}),s.addEventListener("error",f,{once:!0})})),c=Array.from(p.querySelectorAll("img")).map(s=>s.complete?Promise.resolve():new Promise(f=>{s.addEventListener("load",f,{once:!0}),s.addEventListener("error",f,{once:!0})})),A=p.fonts&&p.fonts.ready?p.fonts.ready.catch(()=>{}):Promise.resolve();if(await Promise.race([Promise.all([...m,A,...c]),new Promise(s=>setTimeout(s,1500))]),o){const s=p.querySelector("#official-letter-to-print, #official-template-to-print, .official-a4-letter-sheet");if(s){p.body.style.setProperty("width","210mm","important");const f=s.scrollHeight;if(p.body.style.removeProperty("width"),f>1065&&f<=1480){const w=Math.max(.75,Math.floor(1050/f*100)/100),z=Math.round(274/w);s.style.setProperty("zoom",String(w),"important"),s.style.setProperty("min-height",`${z}mm`,"important")}}}}catch{}v()};e.onload=()=>{setTimeout(u,100)},setTimeout(u,2e3)}catch(a){console.error("Iframe creation error:",a)}};export{k as a,C as b,h as e,_ as i,M as p,P as s};
