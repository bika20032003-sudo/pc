import{r as p,j as t}from"./vendor-react-0RU1ubfM.js";import{a as Y}from"./vendor-qrcode-BJzWpxwN.js";import{MOI_LOGO_BASE64 as F}from"./moi-logo-b64-BrJI_P2u.js";import{p as Z}from"./printHelper-DWRuegXA.js";import{a as M,n as B}from"./index-DnbsbTsN.js";import{s as tt,ag as P,H as E,X as et,e as it,v as nt}from"./vendor-icons-CLklWD3G.js";function ot({member:e={},penalty:i={},qrCodeUrl:a="",customFields:l={}}){const r=i.MilitaryNumber||e.military_number||i.JobNumber||e.financial_number||e.job_number||e.national_id||"---",d=e.rank||i.EmployeeCategory||e.type||"غير محدد",n=i.FullName||e.name||"---",x=l.workEntity||i.DepartmentName||i.department||e.department||"مديرية أمن أوباري",g=i.PenaltyDate||i.penalty_date||l.incidentDate||new Date().toISOString().slice(0,10),c=l.incidentLocation||"أوباري",s=l.charge||i.Reason||"غياب عن العمل",y=l.verdict||(i.PenaltyType?`${i.PenaltyType}${i.DeductionDays>0?` (${i.DeductionDays} أيام)`:""}`:"خصم مالي"),m=l.trialDate||"..... / ..... / 202 م",v=l.trialLocation||"مديرية أمن أوباري",f=l.approverName||"",C=l.approverRank||"",b=e.photo||localStorage.getItem(`ubari_officer_photo_${e.id}`)||"";return`
    <div class="indictment-sheet-page orientation-landscape" style="width: 100%; max-width: 280mm; margin: 0 auto; background: #ffffff; color: #000000; font-family: 'Cairo', Arial, sans-serif; direction: rtl; padding: 6mm 8mm; box-sizing: border-box;">
      
      <!-- Top Sovereign Header (Strict Fixed Table - Zero Overlap) -->
      <table style="width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 8px; direction: rtl; border: none;">
        <colgroup>
          <col style="width: 31%;" />
          <col style="width: 38%;" />
          <col style="width: 31%;" />
        </colgroup>
        <tr>
          <!-- Right (Col 1 in RTL): Official Ministry & Directorate Heading with Crest -->
          <td style="text-align: right; vertical-align: middle; padding: 0 4px; border: none; overflow: hidden;">
            <table style="border-collapse: collapse; border: none; margin: 0; direction: rtl;">
              <tr>
                <td style="vertical-align: middle; padding-left: 10px; border: none;">
                  <img src="${F}" alt="شعار وزارة الداخلية" style="width: 58px; height: 58px; object-fit: contain; display: block;" />
                </td>
                <td style="vertical-align: middle; border: none; text-align: right; white-space: nowrap;">
                  <div style="font-size: 15.5px; font-weight: 900; color: #1e3a8a; line-height: 1.35; letter-spacing: 0.2px;">وزارة الــداخــلــيــة</div>
                  <div style="font-size: 13.5px; font-weight: 800; color: #0f172a; line-height: 1.35;">مديرية أمن أوباري</div>
                </td>
              </tr>
            </table>
          </td>

          <!-- Center (Col 2 in RTL): Red Bordered Title Box -->
          <td style="text-align: center; vertical-align: middle; padding: 0 4px; border: none;">
            <div style="display: inline-block; border: 2.5px solid #b91c1c; border-radius: 10px; padding: 7px 22px; background: #ffffff; box-shadow: 0 1px 4px rgba(185, 28, 28, 0.08);">
              <h1 style="margin: 0; font-size: 19px; font-weight: 900; color: #b91c1c; letter-spacing: 0.5px; white-space: nowrap; line-height: 1.25;">
                صحـيـفـة اتـهـام لـلـمـحـاكـمـات الـمـوجـزة
              </h1>
            </div>
          </td>

          <!-- Left (Col 3 in RTL): Photo Box & Verification QR Code -->
          <td style="text-align: left; vertical-align: middle; padding: 0 4px; border: none;">
            <table style="border-collapse: collapse; border: none; margin-right: auto; margin-left: 0; direction: ltr;">
              <tr>
                <!-- Photo Box (At outer left edge) -->
                <td style="vertical-align: middle; padding-right: 12px; border: none;">
                  <div style="width: 76px; height: 96px; border: 1.5px solid #d97706; border-radius: 6px; overflow: hidden; background: #fafafa; display: flex; align-items: center; justify-content: center;">
                    ${b?`
                      <img src="${b}" alt="${n}" style="width: 100%; height: 100%; object-fit: cover; display: block;" />
                    `:`
                      <div style="color: #94a3b8; font-size: 13.5px; font-weight: 800; text-align: center;">
                        صورة
                      </div>
                    `}
                  </div>
                </td>

                <!-- QR Code (Placed beside photo towards center) -->
                <td style="vertical-align: middle; border: none;">
                  ${a?`
                    <div style="width: 72px; height: 72px; padding: 2px; border: 1px solid #cbd5e1; border-radius: 6px; background: #ffffff; display: flex; align-items: center; justify-content: center;">
                      <img src="${a}" alt="QR" style="width: 100%; height: 100%; object-fit: contain; display: block;" />
                    </div>
                  `:`
                    <div style="width: 72px; height: 72px; border: 1px dashed #cbd5e1; border-radius: 6px; display: flex; align-items: center; justify-content: center; font-size: 10px; color: #94a3b8; font-weight: 700;">
                      رمز التحقق
                    </div>
                  `}
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>

      <!-- Double Divider Line -->
      <div style="border-top: 3px double #000000; margin: 10px 0 20px 0;"></div>

      <!-- Main Case Summary Table -->
      <table style="width: 100%; border-collapse: collapse; border: 1.5px solid #000000; margin-bottom: 45px; table-layout: fixed;">
        <thead>
          <tr style="background: #cbd5e1; color: #0f172a;">
            <th style="border: 1.5px solid #000000; padding: 10px 4px; font-size: 13px; font-weight: 900; text-align: center; width: 10%;">الرقم</th>
            <th style="border: 1.5px solid #000000; padding: 10px 4px; font-size: 13px; font-weight: 900; text-align: center; width: 12%;">الرتبة / الصفة</th>
            <th style="border: 1.5px solid #000000; padding: 10px 6px; font-size: 13.5px; font-weight: 900; text-align: center; width: 20%;">اسم المتهم</th>
            <th style="border: 1.5px solid #000000; padding: 10px 4px; font-size: 13px; font-weight: 900; text-align: center; width: 14%;">جهة العمل</th>
            <th style="border: 1.5px solid #000000; padding: 10px 4px; font-size: 13px; font-weight: 900; text-align: center; width: 15%;">تاريخ ومكان الواقعة</th>
            <th style="border: 1.5px solid #000000; padding: 10px 6px; font-size: 13px; font-weight: 900; text-align: center; width: 16%;">التهمة والمادة القانونية</th>
            <th style="border: 1.5px solid #000000; padding: 10px 4px; font-size: 13px; font-weight: 900; text-align: center; width: 13%;">الحكم / الإجراء</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style="border: 1.5px solid #000000; padding: 20px 6px; text-align: center; font-size: 14px; font-weight: 900; font-family: monospace, Arial;">
              ${r}
            </td>
            <td style="border: 1.5px solid #000000; padding: 20px 6px; text-align: center; font-size: 13.5px; font-weight: 800; color: #0f172a;">
              ${d}
            </td>
            <td style="border: 1.5px solid #000000; padding: 20px 8px; text-align: center; font-size: 15.5px; font-weight: 900; color: #b91c1c;">
              ${n}
            </td>
            <td style="border: 1.5px solid #000000; padding: 20px 6px; text-align: center; font-size: 12.5px; font-weight: 800; color: #1e3a8a;">
              ${x}
            </td>
            <td style="border: 1.5px solid #000000; padding: 20px 6px; text-align: center; font-size: 13px; font-weight: 800;">
              ${c} - ${g}
            </td>
            <td style="border: 1.5px solid #000000; padding: 20px 8px; text-align: center; font-size: 13px; font-weight: 800; color: #1e293b;">
              ${s}
            </td>
            <td style="border: 1.5px solid #000000; padding: 20px 6px; text-align: center; font-size: 13.5px; font-weight: 900; color: #0f172a;">
              ${y}
            </td>
          </tr>
        </tbody>
      </table>

      <!-- Bottom Signatures & Trial Box Section -->
      <table style="width: 100%; border-collapse: collapse; margin-top: 25px; table-layout: fixed; border: none;">
        <tr>
          <!-- Right (First TD in RTL): اعتماد المحاكمة -->
          <td style="vertical-align: bottom; width: 50%; text-align: right; padding-right: 15px; border: none;">
            <div style="display: inline-block; text-align: right; line-height: 2.1; font-size: 13.5px; font-weight: 800; color: #0f172a;">
              <div style="font-size: 15px; font-weight: 900; color: #000000; text-decoration: underline; margin-bottom: 2px;">
                اعتماد المحاكمة
              </div>
              <div>الاسم : ${f||"........................................"}</div>
              <div>الرتبة : ${C||"........................................"}</div>
              <div>التوقيع : ........................................</div>
            </div>
          </td>

          <!-- Left (Second TD in RTL): Trial Schedule Box -->
          <td style="vertical-align: bottom; width: 50%; text-align: left; padding-left: 15px; border: none;">
            <table style="border-collapse: collapse; border: 1.5px solid #000000; width: 280px; font-size: 12.5px; margin-right: auto; margin-left: 0;">
              <tr>
                <td style="border: 1.5px solid #000000; padding: 7px 10px; background: #f8fafc; font-weight: 800; width: 45%; text-align: center;">
                  تاريخ المحاكمة
                </td>
                <td style="border: 1.5px solid #000000; padding: 7px 10px; text-align: center; font-weight: 700; direction: ltr;">
                  ${m}
                </td>
              </tr>
              <tr>
                <td style="border: 1.5px solid #000000; padding: 7px 10px; background: #f8fafc; font-weight: 800; text-align: center;">
                  مكان المحاكمة
                </td>
                <td style="border: 1.5px solid #000000; padding: 7px 10px; text-align: center; font-weight: 700;">
                  ${v}
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>

      <!-- Strict Print Styling for Single A4 Landscape Page -->
      <style>
        @page {
          size: A4 landscape !important;
          margin: 8mm 12mm !important;
        }
        @media print {
          @page {
            size: A4 landscape !important;
            margin: 8mm 12mm !important;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            width: 100% !important;
            height: 100% !important;
          }
          .indictment-sheet-page {
            max-width: 100% !important;
            width: 100% !important;
            padding: 4mm 6mm !important;
            margin: 0 auto !important;
            page-break-after: avoid !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          table {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          tr {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
      </style>
    </div>
  `}function rt({member:e,penalty:i,qrCodeUrl:a="",customFields:l={}}){const r=ot({member:e,penalty:i,qrCodeUrl:a,customFields:l}),d=i?.FullName||e?.name||"المنتسب";Z(r,`صحيفة اتهام - ${d}`)}function u(e){return String(e||"").replace(/\D/g,"").trim()}function dt(){try{const e=localStorage.getItem("ubari_force_members");if(!e)return[];const i=JSON.parse(e);return Array.isArray(i)?i:[]}catch{return[]}}function lt({member:e=null,penalty:i=null,forceMembers:a=[]}={}){const l=Array.isArray(a)&&a.length>0?a:dt();if(!l.length)return e||null;const r=e?.id?String(e.id):"",d=u(i?.NationalNumber||e?.national_id),n=u(i?.JobNumber||e?.job_number||e?.financial_number),x=u(i?.MilitaryNumber||e?.military_number),g=B(i?.FullName||e?.name||""),c=l.find(s=>{if(!s)return!1;if(r&&String(s.id)===r)return!0;const y=u(s.national_id);if(d&&y&&y===d)return!0;const m=u(s.job_number),v=u(s.financial_number),f=u(s.military_number);return!!(n&&(m&&m===n||v&&v===n||f&&f===n)||x&&(f&&f===x||m&&m===x||v&&v===x)||g&&B(s.name)===g)});return c?{...e||{},...c}:e||null}function O({member:e=null,matchedMember:i=null,penalty:a=null}={}){const l=[i?.photo,e?.photo,a?.photo];for(const d of l)if(d&&String(d).trim())return String(d).trim();const r=[i?.id,e?.id].filter(Boolean);for(const d of r)try{const n=localStorage.getItem(`ubari_officer_photo_${d}`);if(n&&n.trim())return n.trim()}catch{}try{const d=localStorage.getItem("ubari_self_updates_registry");if(d){const n=JSON.parse(d);if(n&&typeof n=="object"){const x=[i?.id&&String(i.id),e?.id&&String(e.id),u(i?.national_id||a?.NationalNumber||e?.national_id),u(i?.financial_number||e?.financial_number),u(i?.job_number||a?.JobNumber||e?.job_number)].filter(Boolean);for(const g of x){const c=n[g];if(c?.updates?.photo&&String(c.updates.photo).trim())return String(c.updates.photo).trim()}}}}catch{}return""}async function at(e){if(!e)return"";try{const i=await M(`/api/force/${e}`);if(!i.ok||!(i.headers?.get("content-type")||"").includes("application/json"))return"";const r=(await i.json())?.data?.photo||"";if(r&&String(r).trim()){try{localStorage.setItem(`ubari_officer_photo_${e}`,r)}catch{}return r}}catch{}return""}async function st({memberId:e,photoDataUrl:i}){if(!e||!i)return!1;try{localStorage.setItem(`ubari_officer_photo_${e}`,i)}catch{}try{window.dispatchEvent(new CustomEvent("moi-force-photo-updated",{detail:{memberId:e,photo:i}}))}catch{}try{return(await M(`/api/force/${e}`,{method:"PUT",body:JSON.stringify({photo:i})})).ok}catch{return!1}}function pt(e,i=360,a=.84){return new Promise((l,r)=>{const d=new FileReader;d.onload=()=>{const n=new Image;n.onload=()=>{const x=Math.min(1,i/Math.max(n.width,n.height)),g=Math.max(1,Math.round(n.width*x)),c=Math.max(1,Math.round(n.height*x)),s=document.createElement("canvas");s.width=g,s.height=c,s.getContext("2d").drawImage(n,0,0,g,c),l(s.toDataURL("image/jpeg",a))},n.onerror=()=>l(String(d.result||"")),n.src=String(d.result||"")},d.onerror=n=>r(n),d.readAsDataURL(e)})}function ut({member:e={},penalty:i=null,forceMembers:a=[],onClose:l}){if(!e&&!i)return null;const r=p.useMemo(()=>lt({member:e,penalty:i,forceMembers:a}),[e,i,a]),d=i?.FullName||r?.name||e?.name||"---",n=i?.MilitaryNumber||r?.military_number||i?.JobNumber||r?.financial_number||r?.job_number||e?.financial_number||e?.job_number||r?.national_id||e?.national_id||"---",x=r?.rank||r?.job_title||e?.rank||i?.EmployeeCategory||r?.type||e?.type||"غير محدد",g=i?.DepartmentName||i?.department||r?.department||e?.department||"مديرية أمن أوباري",c=r?.id||e?.id||null,[s,y]=p.useState(()=>O({member:e,matchedMember:r,penalty:i})),m=p.useRef(null);p.useEffect(()=>{let o=!0;const h=O({member:e,matchedMember:r,penalty:i});return y(h),!h&&c&&at(c).then(j=>{o&&j&&y(j)}),()=>{o=!1}},[e,r,i,c]);const v=async o=>{const h=o.target.files?.[0];if(h)try{const j=await pt(h);j&&(y(j),c&&await st({memberId:c,photoDataUrl:j}))}catch{}},[f,C]=p.useState(i?.PenaltyDate||i?.penalty_date||new Date().toISOString().slice(0,10)),[b,I]=p.useState(g);p.useEffect(()=>{I(g)},[g]);const[_,H]=p.useState("أوباري"),[S,J]=p.useState(i?.Reason||"غياب عن العمل"),[k,Q]=p.useState(i?.PenaltyType?`${i.PenaltyType}${i.DeductionDays>0?` (${i.DeductionDays} أيام)`:""}`:"خصم مالي"),[w,N]=p.useState(""),[W,U]=p.useState("مديرية أمن أوباري"),[A,V]=p.useState(""),[D,q]=p.useState(""),[R,G]=p.useState(!1),[$,K]=p.useState(""),z=p.useRef(null),L=o=>{if(!o||!o.includes("-"))return o||"..... / ..... / 202 م";const[h,j,X]=o.split("-");return`${X} / ${j} / ${h} م`};p.useEffect(()=>{const o=`وزارة الداخلية - مديرية أمن أوباري
صحيفة اتهام للمحاكمات الموجزة
المتهم: ${d}
الرقم: ${n}
جهة العمل: ${b}
التهمة: ${S}
الحكم: ${k}
التاريخ: ${f}`;Y.toDataURL(o,{width:140,margin:1}).then(h=>K(h)).catch(h=>console.error("QR generation error:",h))},[d,n,b,S,k,f]);const T=()=>{rt({member:{...r||e||{},rank:x,department:b,photo:s},penalty:i||{FullName:d,MilitaryNumber:n,DepartmentName:b,Reason:S,PenaltyType:k,PenaltyDate:f},qrCodeUrl:$,customFields:{workEntity:b,incidentDate:f,incidentLocation:_,charge:S,verdict:k,trialDate:w?L(w):"..... / ..... / 202 م",trialLocation:W,approverName:A,approverRank:D}})};return t.jsx("div",{className:"moi-modal-overlay",style:{position:"fixed",inset:0,backgroundColor:"rgba(15, 23, 42, 0.75)",backdropFilter:"blur(5px)",zIndex:99999,display:"flex",alignItems:"center",justifyContent:"center",padding:"16px",direction:"rtl",fontFamily:"'Cairo', sans-serif"},onClick:l,children:t.jsxs("div",{className:"moi-modal-container",style:{background:"#ffffff",borderRadius:"16px",width:"100%",maxWidth:"920px",maxHeight:"94vh",display:"flex",flexDirection:"column",boxShadow:"0 25px 50px -12px rgba(0, 0, 0, 0.25)",border:"1.5px solid #cbd5e1",overflow:"hidden"},onClick:o=>o.stopPropagation(),children:[t.jsxs("div",{style:{background:"linear-gradient(135deg, #1e3a8a 0%, #0a192f 100%)",color:"#ffffff",padding:"14px 22px",display:"flex",alignItems:"center",justifyContent:"space-between",borderBottom:"2px solid #d4af37"},children:[t.jsxs("div",{style:{display:"flex",alignItems:"center",gap:"12px"},children:[t.jsx("div",{style:{width:"38px",height:"38px",borderRadius:"10px",background:"rgba(239, 68, 68, 0.2)",border:"1px solid #ef4444",color:"#f87171",display:"flex",alignItems:"center",justifyContent:"center"},children:t.jsx(tt,{size:20})}),t.jsxs("div",{children:[t.jsx("div",{style:{fontSize:"16px",fontWeight:900},children:"صحيفة اتهام للمحاكمات الموجزة"}),t.jsxs("div",{style:{fontSize:"11.5px",color:"#93c5fd",fontWeight:600},children:["المتهم: ",d," | الرقم: ",n," | مديرية أمن أوباري"]})]})]}),t.jsxs("div",{style:{display:"flex",alignItems:"center",gap:"8px"},children:[t.jsxs("button",{type:"button",onClick:()=>G(!R),style:{background:R?"#f59e0b":"rgba(255, 255, 255, 0.12)",color:"#ffffff",border:"1px solid rgba(255, 255, 255, 0.25)",padding:"6px 14px",borderRadius:"8px",fontSize:"12px",fontWeight:800,cursor:"pointer",display:"flex",alignItems:"center",gap:"6px",transition:"all 0.2s"},children:[t.jsx(P,{size:14}),t.jsx("span",{children:R?"معاينة الصحيفة":"تعديل البيانات"})]}),t.jsxs("button",{type:"button",onClick:T,style:{background:"linear-gradient(135deg, #b91c1c 0%, #dc2626 100%)",color:"#ffffff",border:"none",padding:"6px 16px",borderRadius:"8px",fontSize:"12.5px",fontWeight:800,cursor:"pointer",display:"flex",alignItems:"center",gap:"6px",boxShadow:"0 2px 8px rgba(185, 28, 28, 0.4)"},children:[t.jsx(E,{size:15}),t.jsx("span",{children:"طباعة الصحيفة (A4)"})]}),t.jsx("button",{type:"button",onClick:l,style:{background:"rgba(255, 255, 255, 0.1)",border:"none",color:"#ffffff",width:"32px",height:"32px",borderRadius:"8px",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer"},title:"إغلاق",children:t.jsx(et,{size:18})})]})]}),t.jsxs("div",{style:{overflowY:"auto",padding:"24px",flex:1,background:"#f8fafc"},children:[R&&t.jsxs("div",{style:{background:"#ffffff",border:"1.5px solid #bfdbfe",borderRadius:"12px",padding:"16px 20px",marginBottom:"20px",boxShadow:"0 2px 8px rgba(30, 58, 138, 0.06)"},children:[t.jsxs("div",{style:{fontSize:"13px",fontWeight:800,color:"#1e3a8a",marginBottom:"12px",display:"flex",alignItems:"center",gap:"6px"},children:[t.jsx(P,{size:15}),t.jsx("span",{children:"تخصيص بنود ومحاكمة صحيفة الاتهام:"})]}),t.jsxs("div",{style:{display:"grid",gridTemplateColumns:"repeat(auto-fit, minmax(190px, 1fr))",gap:"12px"},children:[t.jsxs("div",{children:[t.jsx("label",{style:{display:"block",fontSize:"11px",fontWeight:800,color:"#475569",marginBottom:"4px"},children:"جهة العمل"}),t.jsx("input",{type:"text",value:b,onChange:o=>I(o.target.value),style:{width:"100%",padding:"7px 10px",borderRadius:"6px",border:"1px solid #cbd5e1",fontSize:"12.5px",fontWeight:700}})]}),t.jsxs("div",{children:[t.jsx("label",{style:{display:"block",fontSize:"11px",fontWeight:800,color:"#475569",marginBottom:"4px"},children:"مكان الواقعة"}),t.jsx("input",{type:"text",value:_,onChange:o=>H(o.target.value),style:{width:"100%",padding:"7px 10px",borderRadius:"6px",border:"1px solid #cbd5e1",fontSize:"12.5px",fontWeight:700}})]}),t.jsxs("div",{children:[t.jsx("label",{style:{display:"block",fontSize:"11px",fontWeight:800,color:"#475569",marginBottom:"4px"},children:"تاريخ الواقعة"}),t.jsx("input",{type:"date",value:f,onChange:o=>C(o.target.value),style:{width:"100%",padding:"7px 10px",borderRadius:"6px",border:"1px solid #cbd5e1",fontSize:"12.5px",fontWeight:700}})]}),t.jsxs("div",{children:[t.jsx("label",{style:{display:"block",fontSize:"11px",fontWeight:800,color:"#475569",marginBottom:"4px"},children:"التهمة والمادة القانونية"}),t.jsx("input",{type:"text",value:S,onChange:o=>J(o.target.value),style:{width:"100%",padding:"7px 10px",borderRadius:"6px",border:"1px solid #cbd5e1",fontSize:"12.5px",fontWeight:700}})]}),t.jsxs("div",{children:[t.jsx("label",{style:{display:"block",fontSize:"11px",fontWeight:800,color:"#475569",marginBottom:"4px"},children:"الحكم / الإجراء"}),t.jsx("input",{type:"text",value:k,onChange:o=>Q(o.target.value),style:{width:"100%",padding:"7px 10px",borderRadius:"6px",border:"1px solid #cbd5e1",fontSize:"12.5px",fontWeight:700}})]}),t.jsxs("div",{children:[t.jsx("label",{style:{display:"block",fontSize:"11px",fontWeight:800,color:"#475569",marginBottom:"4px"},children:"تاريخ المحاكمة"}),t.jsx("input",{type:"date",value:w,onChange:o=>N(o.target.value),style:{width:"100%",padding:"7px 10px",borderRadius:"6px",border:"1px solid #cbd5e1",fontSize:"12.5px",fontWeight:700}})]}),t.jsxs("div",{children:[t.jsx("label",{style:{display:"block",fontSize:"11px",fontWeight:800,color:"#475569",marginBottom:"4px"},children:"مكان المحاكمة"}),t.jsx("input",{type:"text",value:W,onChange:o=>U(o.target.value),placeholder:"....................",style:{width:"100%",padding:"7px 10px",borderRadius:"6px",border:"1px solid #cbd5e1",fontSize:"12.5px",fontWeight:700}})]}),t.jsxs("div",{children:[t.jsx("label",{style:{display:"block",fontSize:"11px",fontWeight:800,color:"#475569",marginBottom:"4px"},children:"اسم معتمد المحاكمة (اختياري)"}),t.jsx("input",{type:"text",value:A,onChange:o=>V(o.target.value),placeholder:"يترك فارغاً للنقط ...........",style:{width:"100%",padding:"7px 10px",borderRadius:"6px",border:"1px solid #cbd5e1",fontSize:"12.5px",fontWeight:700}})]}),t.jsxs("div",{children:[t.jsx("label",{style:{display:"block",fontSize:"11px",fontWeight:800,color:"#475569",marginBottom:"4px"},children:"رتبة معتمد المحاكمة (اختياري)"}),t.jsx("input",{type:"text",value:D,onChange:o=>q(o.target.value),placeholder:"يترك فارغاً للنقط ...........",style:{width:"100%",padding:"7px 10px",borderRadius:"6px",border:"1px solid #cbd5e1",fontSize:"12.5px",fontWeight:700}})]})]})]}),t.jsxs("div",{className:"indictment-sheet-page orientation-landscape",style:{background:"#ffffff",border:"2px solid #94a3b8",borderRadius:"8px",padding:"24px 30px",boxShadow:"0 4px 15px rgba(0, 0, 0, 0.05)",color:"#0f172a",width:"100%",boxSizing:"border-box"},children:[t.jsxs("table",{style:{width:"100%",borderCollapse:"collapse",tableLayout:"fixed",marginBottom:"8px",direction:"rtl",border:"none"},children:[t.jsxs("colgroup",{children:[t.jsx("col",{style:{width:"31%"}}),t.jsx("col",{style:{width:"38%"}}),t.jsx("col",{style:{width:"31%"}})]}),t.jsx("tbody",{children:t.jsxs("tr",{children:[t.jsx("td",{style:{textAlign:"right",verticalAlign:"middle",padding:"0 4px",border:"none",overflow:"hidden"},children:t.jsx("table",{style:{borderCollapse:"collapse",border:"none",margin:0,direction:"rtl"},children:t.jsx("tbody",{children:t.jsxs("tr",{children:[t.jsx("td",{style:{verticalAlign:"middle",paddingLeft:"10px",border:"none"},children:t.jsx("img",{src:F,alt:"شعار وزارة الداخلية",style:{width:"56px",height:"56px",objectFit:"contain",display:"block"}})}),t.jsxs("td",{style:{verticalAlign:"middle",border:"none",textAlign:"right",whiteSpace:"nowrap"},children:[t.jsx("div",{style:{fontSize:"15px",fontWeight:900,color:"#1e3a8a",lineHeight:1.35,letterSpacing:"0.2px"},children:"وزارة الــداخــلــيــة"}),t.jsx("div",{style:{fontSize:"13.5px",fontWeight:800,color:"#0f172a",lineHeight:1.35},children:"مديرية أمن أوباري"})]})]})})})}),t.jsx("td",{style:{textAlign:"center",verticalAlign:"middle",padding:"0 4px",border:"none"},children:t.jsx("div",{style:{display:"inline-block",border:"2.5px solid #b91c1c",borderRadius:"10px",padding:"7px 22px",background:"#ffffff",boxShadow:"0 1px 4px rgba(185, 28, 28, 0.08)"},children:t.jsx("h2",{style:{margin:0,fontSize:"19px",fontWeight:900,color:"#b91c1c",letterSpacing:"0.5px",whiteSpace:"nowrap",lineHeight:1.25},children:"صحـيـفـة اتـهـام لـلـمـحـاكـمـات الـمـوجـزة"})})}),t.jsx("td",{style:{textAlign:"left",verticalAlign:"middle",padding:"0 4px",border:"none"},children:t.jsx("table",{style:{borderCollapse:"collapse",border:"none",marginRight:"auto",marginLeft:0,direction:"ltr"},children:t.jsx("tbody",{children:t.jsxs("tr",{children:[t.jsxs("td",{style:{verticalAlign:"middle",paddingRight:"12px",border:"none"},children:[t.jsx("input",{ref:m,type:"file",accept:"image/*",style:{display:"none"},onChange:v}),t.jsx("div",{onClick:()=>m.current?.click(),title:s?"تم جلب الصورة تلقائياً من الملف الشخصي — انقر لتغيير الصورة":"لا توجد صورة في الملف الشخصي — انقر لإدراج صورة وحفظها",style:{width:"76px",height:"96px",border:"1.5px solid #d97706",borderRadius:"6px",background:"#fafafa",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",overflow:"hidden",cursor:"pointer",position:"relative"},children:s?t.jsx("img",{src:s,alt:d,style:{width:"100%",height:"100%",objectFit:"cover",display:"block"}}):t.jsxs(t.Fragment,{children:[t.jsx(it,{size:18,color:"#d97706",style:{marginBottom:"4px"}}),t.jsx("span",{style:{color:"#64748b",fontSize:"12px",fontWeight:800},children:"صورة"}),t.jsx("span",{style:{color:"#94a3b8",fontSize:"9.5px",fontWeight:700,marginTop:"2px"},children:"اضغط للإرفاق"})]})})]}),t.jsx("td",{style:{verticalAlign:"middle",border:"none"},children:$?t.jsx("div",{style:{width:"72px",height:"72px",padding:"2px",border:"1px solid #cbd5e1",borderRadius:"6px",background:"#ffffff",display:"flex",alignItems:"center",justifyContent:"center"},children:t.jsx("img",{src:$,alt:"QR Code",style:{width:"100%",height:"100%",objectFit:"contain",display:"block"}})}):t.jsx("div",{style:{width:"72px",height:"72px",border:"1px dashed #cbd5e1",borderRadius:"6px",display:"flex",alignItems:"center",justifyContent:"center",fontSize:"10px",color:"#94a3b8"},children:"QR"})})]})})})})]})})]}),t.jsx("div",{style:{borderTop:"3px double #000000",margin:"10px 0 20px 0"}}),t.jsxs("table",{style:{width:"100%",borderCollapse:"collapse",border:"1.5px solid #000000",marginBottom:"45px",tableLayout:"fixed"},children:[t.jsx("thead",{children:t.jsxs("tr",{style:{background:"#cbd5e1",color:"#0f172a"},children:[t.jsx("th",{style:{border:"1.5px solid #000000",padding:"9px 4px",fontSize:"13px",fontWeight:900,textAlign:"center",width:"10%"},children:"الرقم"}),t.jsx("th",{style:{border:"1.5px solid #000000",padding:"9px 4px",fontSize:"13px",fontWeight:900,textAlign:"center",width:"12%"},children:"الرتبة / الصفة"}),t.jsx("th",{style:{border:"1.5px solid #000000",padding:"9px 6px",fontSize:"14px",fontWeight:900,textAlign:"center",width:"20%"},children:"اسم المتهم"}),t.jsx("th",{style:{border:"1.5px solid #000000",padding:"9px 4px",fontSize:"13px",fontWeight:900,textAlign:"center",width:"14%"},children:"جهة العمل"}),t.jsx("th",{style:{border:"1.5px solid #000000",padding:"9px 4px",fontSize:"13px",fontWeight:900,textAlign:"center",width:"15%"},children:"تاريخ ومكان الواقعة"}),t.jsx("th",{style:{border:"1.5px solid #000000",padding:"9px 6px",fontSize:"13px",fontWeight:900,textAlign:"center",width:"16%"},children:"التهمة والمادة القانونية"}),t.jsx("th",{style:{border:"1.5px solid #000000",padding:"9px 4px",fontSize:"13px",fontWeight:900,textAlign:"center",width:"13%"},children:"الحكم / الإجراء"})]})}),t.jsx("tbody",{children:t.jsxs("tr",{children:[t.jsx("td",{style:{border:"1.5px solid #000000",padding:"20px 6px",textAlign:"center",fontSize:"14px",fontWeight:900,fontFamily:"monospace"},children:n}),t.jsx("td",{style:{border:"1.5px solid #000000",padding:"20px 6px",textAlign:"center",fontSize:"13px",fontWeight:800},children:x}),t.jsx("td",{style:{border:"1.5px solid #000000",padding:"20px 8px",textAlign:"center",fontSize:"15.5px",fontWeight:900,color:"#dc2626"},children:d}),t.jsx("td",{style:{border:"1.5px solid #000000",padding:"20px 6px",textAlign:"center",fontSize:"12.5px",fontWeight:800,color:"#1e3a8a"},children:b}),t.jsxs("td",{style:{border:"1.5px solid #000000",padding:"20px 6px",textAlign:"center",fontSize:"13px",fontWeight:700},children:[_," - ",f]}),t.jsx("td",{style:{border:"1.5px solid #000000",padding:"20px 8px",textAlign:"center",fontSize:"13px",fontWeight:800,color:"#334155"},children:S}),t.jsx("td",{style:{border:"1.5px solid #000000",padding:"20px 6px",textAlign:"center",fontSize:"13.5px",fontWeight:900,color:"#0f172a"},children:k})]})})]}),t.jsx("table",{style:{width:"100%",borderCollapse:"collapse",marginTop:"25px",tableLayout:"fixed",border:"none"},children:t.jsx("tbody",{children:t.jsxs("tr",{children:[t.jsx("td",{style:{verticalAlign:"bottom",width:"50%",textAlign:"right",paddingRight:"15px",border:"none"},children:t.jsxs("div",{style:{display:"inline-block",textAlign:"right",lineHeight:"2.1",fontSize:"13.5px",fontWeight:800,color:"#0f172a"},children:[t.jsx("div",{style:{fontSize:"15px",fontWeight:900,color:"#000000",textDecoration:"underline",marginBottom:"2px"},children:"اعتماد المحاكمة"}),t.jsxs("div",{children:["الاسم : ",A||"........................................"]}),t.jsxs("div",{children:["الرتبة : ",D||"........................................"]}),t.jsx("div",{children:"التوقيع : ........................................"})]})}),t.jsx("td",{style:{verticalAlign:"bottom",width:"50%",textAlign:"left",paddingLeft:"15px",border:"none"},children:t.jsx("table",{style:{borderCollapse:"collapse",border:"1.5px solid #000000",width:"300px",fontSize:"12.5px",marginRight:"auto",marginLeft:0},children:t.jsxs("tbody",{children:[t.jsxs("tr",{children:[t.jsx("td",{style:{border:"1.5px solid #000000",padding:"7px 10px",background:"#f8fafc",fontWeight:800,width:"42%",textAlign:"center"},children:"تاريخ المحاكمة"}),t.jsx("td",{onClick:()=>{if(z.current)try{z.current.showPicker()}catch{z.current.focus(),z.current.click()}},style:{border:"1.5px solid #000000",padding:"7px 10px",textAlign:"center",fontWeight:700,cursor:"pointer",position:"relative"},title:"انقر لاختيار تاريخ المحاكمة من التقويم",children:t.jsxs("div",{style:{display:"flex",alignItems:"center",justifyContent:"center",gap:"6px"},children:[t.jsx("span",{style:{direction:"ltr",fontWeight:800,color:w?"#0f172a":"#64748b"},children:w?L(w):"..... / ..... / 202 م"}),t.jsx(nt,{size:14,color:"#1e3a8a"}),t.jsx("input",{ref:z,type:"date",value:w,onChange:o=>N(o.target.value),style:{position:"absolute",opacity:0,width:"100%",height:"100%",inset:0,cursor:"pointer"}})]})})]}),t.jsxs("tr",{children:[t.jsx("td",{style:{border:"1.5px solid #000000",padding:"7px 10px",background:"#f8fafc",fontWeight:800,textAlign:"center"},children:"مكان المحاكمة"}),t.jsx("td",{style:{border:"1.5px solid #000000",padding:"7px 10px",textAlign:"center",fontWeight:700},children:W})]})]})})})]})})})]})]}),t.jsxs("div",{style:{padding:"12px 24px",background:"#ffffff",borderTop:"1px solid #e2e8f0",display:"flex",justifyContent:"space-between",alignItems:"center"},children:[t.jsx("div",{style:{fontSize:"12px",color:"#64748b",fontWeight:700},children:"معتمدة رسمياً وفق نموذج صحائف الاتهام للمحاكمات الموجزة - وزارة الداخلية دولة ليبيا"}),t.jsxs("div",{style:{display:"flex",gap:"10px"},children:[t.jsxs("button",{type:"button",onClick:T,style:{background:"#b91c1c",color:"#ffffff",border:"none",padding:"8px 18px",borderRadius:"8px",fontSize:"13px",fontWeight:800,cursor:"pointer",display:"flex",alignItems:"center",gap:"6px"},children:[t.jsx(E,{size:15}),t.jsx("span",{children:"طباعة المستند الرسمي"})]}),t.jsx("button",{type:"button",onClick:l,style:{background:"#f1f5f9",color:"#334155",border:"1px solid #cbd5e1",padding:"8px 18px",borderRadius:"8px",fontSize:"13px",fontWeight:800,cursor:"pointer"},children:"إغلاق"})]})]})]})})}export{ut as I,lt as a,at as f,O as r};
