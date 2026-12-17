import{r as x,j as e}from"./vendor-react-0RU1ubfM.js";import{n as m,a as se,e as le}from"./index-CNNkKPHC.js";import{w as be,T as pe,$ as _e,b as je,s as Se,a7 as re,U as ae,ao as ve,ap as we,D as ke,z as Ce,N as Y,am as ze,al as Ae,c as Ie,G as oe}from"./vendor-icons-9DX9XTp-.js";import{F as We}from"./ForceNameAutocomplete-D-y9zM94.js";import{p as de}from"./printHelper-B2PFfjyF.js";import{u as Re}from"./useResumeSync-DWWB_MaF.js";import{MOI_LOGO_BASE64 as $e}from"./moi-logo-b64-BrJI_P2u.js";function v(i){return String(i??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}const A=10;function te(i=0){return{row_order:i+1,force_member_id:null,patient_number:"",rank_title:"",full_name:"",is_at_work:"",is_guilty:"",illness:"",doctor_notes:""}}function I(i=[],f=A){const o=Array.isArray(i)?i.map((p,b)=>({row_order:b+1,force_member_id:p?.force_member_id?Number(p.force_member_id):null,patient_number:String(p?.patient_number??""),rank_title:String(p?.rank_title??""),full_name:String(p?.full_name??""),is_at_work:String(p?.is_at_work??""),is_guilty:String(p?.is_guilty??""),illness:String(p?.illness??""),doctor_notes:String(p?.doctor_notes??"")})):[];for(;o.length<f;)o.push(te(o.length));return o}function Ne(i={}){const f=I(i.patients,A),o=v(i.unit_name||""),p=v(i.date_day||""),b=v(i.date_month||""),_=v(i.date_year||""),h=v(i.duty_officer_signature||""),k=v(i.certificate_receive_hour||""),j=v(i.doctor_signature||""),W=f.map(s=>`
        <tr>
          <td class="c-num">${v(s.patient_number)}</td>
          <td class="c-rank">${v(s.rank_title)}</td>
          <td class="c-name">${v(s.full_name)}</td>
          <td class="c-work">${v(s.is_at_work)}</td>
          <td class="c-guilty">${v(s.is_guilty)}</td>
          <td class="c-illness">${v(s.illness)}</td>
          <td class="c-notes">${v(s.doctor_notes)}</td>
        </tr>`).join("");return`
    <div class="orientation-landscape clinic-128-print-sheet" dir="rtl">
      <style>
        @page {
          size: A4 landscape;
          margin: 8mm 10mm;
        }
        .clinic-128-print-sheet {
          width: 100%;
          max-width: 277mm;
          margin: 0 auto;
          background: #ffffff;
          color: #000000;
          font-family: 'Amiri', 'Noto Naskh Arabic', 'Cairo', serif;
          direction: rtl;
          box-sizing: border-box;
          padding: 4mm 5mm;
        }
        .clinic-top-row {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 2px;
        }
        .clinic-form-code {
          font-family: 'Cairo', Arial, sans-serif;
          font-size: 13px;
          font-weight: 800;
          color: #000000;
          min-width: 90px;
          text-align: right;
        }
        .clinic-ministry-center {
          text-align: center;
          flex: 1;
        }
        .clinic-ministry-title {
          font-family: 'Scheherazade New', 'Amiri', serif;
          font-size: 32px;
          font-weight: 700;
          line-height: 1.15;
          color: #000000;
          margin: 0;
        }
        .clinic-sheet-subtitle {
          font-family: 'Cairo', 'Amiri', serif;
          font-size: 23px;
          font-weight: 900;
          color: #000000;
          margin: 4px 0 8px;
          letter-spacing: 0.4px;
        }
        .clinic-meta-line {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 18px;
          margin-bottom: 10px;
          font-family: 'Cairo', 'Amiri', sans-serif;
          font-size: 14px;
          font-weight: 700;
        }
        .clinic-unit-dotted {
          flex: 1;
          border-bottom: 1.5px dotted #000000;
          min-height: 22px;
          padding: 0 8px 2px;
          font-size: 14px;
          font-weight: 700;
          color: #000000;
        }
        .clinic-date-block {
          display: inline-flex;
          align-items: baseline;
          gap: 6px;
          white-space: nowrap;
          font-size: 14px;
          font-weight: 800;
        }
        .clinic-date-slot {
          display: inline-block;
          min-width: 24px;
          text-align: center;
          font-weight: 700;
        }
        .clinic-year-ltr {
          direction: ltr;
          unicode-bidi: isolate;
          display: inline-flex;
          align-items: baseline;
          font-weight: 800;
        }
        .clinic-128-table {
          width: 100%;
          border-collapse: collapse;
          border: 1.8px solid #000000;
          table-layout: fixed;
          font-family: 'Cairo', Arial, sans-serif;
        }
        .clinic-128-table th,
        .clinic-128-table td {
          border: 1.25px solid #000000;
          padding: 5px 7px;
          color: #000000;
          vertical-align: middle;
          word-break: break-word;
        }
        .clinic-128-table thead th {
          font-size: 13.5px;
          font-weight: 800;
          text-align: center;
          height: 36px;
          background: #ffffff;
        }
        .clinic-128-table tbody td {
          font-size: 12.5px;
          font-weight: 600;
          height: 34px;
          text-align: center;
        }
        .clinic-128-table tbody td.c-name,
        .clinic-128-table tbody td.c-illness,
        .clinic-128-table tbody td.c-notes {
          text-align: right;
        }
        .clinic-footer-line {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 14px;
          margin-top: 16px;
          font-family: 'Cairo', 'Amiri', sans-serif;
          font-size: 12.5px;
          font-weight: 800;
          color: #000000;
        }
        .clinic-footer-item {
          display: flex;
          align-items: baseline;
          gap: 6px;
          flex: 1;
          white-space: nowrap;
        }
        .clinic-footer-fill {
          flex: 1;
          border-bottom: 1.5px dotted #000000;
          min-height: 18px;
          padding: 0 4px 1px;
          font-weight: 700;
          text-align: center;
        }
      </style>

      <div class="clinic-top-row">
        <div class="clinic-form-code">ن ش / 128</div>
        <div class="clinic-ministry-center">
          <div class="clinic-ministry-title">وِزَارَةُ الدَّاخِلِيَّة</div>
          <div class="clinic-sheet-subtitle">ورقـــــة عيـــــــادة</div>
        </div>
        <div style="min-width: 90px;"></div>
      </div>

      <div class="clinic-meta-line">
        <div class="clinic-unit-dotted">${o}</div>
        <div class="clinic-date-block">
          <span>التاريخ:</span>
          <span class="clinic-date-slot">${p}</span>
          <span>/</span>
          <span class="clinic-date-slot">${b}</span>
          <span>/</span>
          <span class="clinic-year-ltr">20${_}</span>
        </div>
      </div>

      <table class="clinic-128-table">
        <thead>
          <tr>
            <th style="width: 6.5%;">الرقم</th>
            <th style="width: 9.5%;">الرتبة</th>
            <th style="width: 21%;">الإسم بالكامل</th>
            <th style="width: 11%;">إذا كان بالعمل</th>
            <th style="width: 11%;">إذا كان مذنباً</th>
            <th style="width: 16%;">المرض</th>
            <th style="width: 25%;">ملاحظات الطبيب وإختصاصاته</th>
          </tr>
        </thead>
        <tbody>
          ${W}
        </tbody>
      </table>

      <div class="clinic-footer-line">
        <div class="clinic-footer-item" style="flex: 1.1;">
          <span>توقيع المسؤول أو ضابط الخفر /</span>
          <span class="clinic-footer-fill">${h}</span>
        </div>
        <div class="clinic-footer-item" style="flex: 1.1;">
          <span>ساعة استلام الشهادة من المركز /</span>
          <span class="clinic-footer-fill">${k}</span>
        </div>
        <div class="clinic-footer-item" style="flex: 0.85;">
          <span>توقيع الطبيب /</span>
          <span class="clinic-footer-fill">${j}</span>
        </div>
      </div>
    </div>
  `}const Te=["نعم (بالعمل)","لا (خارج الدوام)","مناوب","خفر"],Be=["لا","نعم (مذنب)","موقوف انضباطياً"];function De({value:i,rowIndex:f,forceMembers:o=[],forceMemberId:p,onChangeText:b,onPickMember:_}){const[h,k]=x.useState(!1),j=x.useRef(null);x.useEffect(()=>{const s=n=>{j.current&&!j.current.contains(n.target)&&k(!1)};return document.addEventListener("mousedown",s),()=>document.removeEventListener("mousedown",s)},[]);const W=x.useMemo(()=>{if(!Array.isArray(o)||o.length===0)return[];const s=m(i||"");return s?o.filter(n=>{const a=m(n.name||""),d=String(n.financial_number||n.job_number||""),u=String(n.national_id||"");return a.includes(s)||d.includes(s)||u.includes(s)}).slice(0,15):o.slice(0,12)},[o,i]);return e.jsxs("div",{ref:j,style:{position:"relative",width:"100%",height:"100%"},children:[e.jsxs("div",{style:{display:"flex",alignItems:"center",width:"100%",height:"100%"},children:[e.jsx("input",{type:"text",value:i,onFocus:()=>k(!0),onChange:s=>{b(s.target.value),k(!0)},placeholder:f===0?"اكتب اسم الشرطي المريض أو اختر من القوة...":"","aria-label":`الإسم بالكامل صف ${f+1}`,style:{width:"100%",border:"none",background:"transparent",outline:"none",fontFamily:"'Cairo', Arial, sans-serif",fontSize:"12.5px",fontWeight:700,color:"#0f172a",padding:"4px 6px",textAlign:"right"}}),p?e.jsx("span",{title:"مربوط بسجل القوة العمومية",style:{color:"#047857",flexShrink:0,display:"inline-flex",paddingLeft:"4px"},children:e.jsx(je,{size:13})}):null]}),h&&W.length>0&&e.jsxs("div",{style:{position:"absolute",top:"100%",right:0,minWidth:"290px",maxHeight:"220px",overflowY:"auto",background:"#ffffff",border:"1.5px solid #1e3a8a",borderRadius:"8px",boxShadow:"0 12px 28px rgba(15, 23, 42, 0.22)",zIndex:80},children:[e.jsx("div",{style:{padding:"5px 8px",background:"#f8fafc",borderBottom:"1px solid #e2e8f0",fontSize:"10.5px",fontWeight:800,color:"#1e3a8a"},children:"اختيار من سجل القوة العمومية (تعبئة الرتبة والرقم تلقائياً)"}),W.map(s=>e.jsxs("button",{type:"button",onMouseDown:n=>{n.preventDefault(),_(s),k(!1)},style:{width:"100%",border:"none",borderBottom:"1px solid #f1f5f9",background:"#ffffff",padding:"6px 9px",textAlign:"right",cursor:"pointer",display:"flex",flexDirection:"column",gap:"2px",fontFamily:"'Cairo', Arial, sans-serif"},onMouseEnter:n=>{n.currentTarget.style.background="#eff6ff"},onMouseLeave:n=>{n.currentTarget.style.background="#ffffff"},children:[e.jsx("span",{style:{fontSize:"12px",fontWeight:800,color:"#0f172a"},children:s.name}),e.jsxs("span",{style:{fontSize:"10.5px",color:"#475569"},children:[s.job_title||s.type||"شرطي"," | الرقم:"," ",s.financial_number||s.job_number||s.id," |"," ",s.department||"المديرية"]})]},s.id))]})]})}function Fe({sheet:i,onChangeSheet:f,forceMembers:o=[],departments:p=[]}){const b=x.useMemo(()=>I(i?.patients,A),[i?.patients]),_=(n,a)=>{f(d=>{const u={...d,[n]:a};if(n==="sheet_date"&&/^\d{4}-\d{2}-\d{2}$/.test(a)){const[w,R,S]=a.split("-");u.date_year=w.slice(-2),u.date_month=R,u.date_day=S}return u})},h=(n,a,d)=>{f(u=>{const R=I(u?.patients,A).map((S,$)=>{if($!==n)return S;const E={...S,[a]:d};return a==="full_name"&&!String(d||"").trim()&&(E.force_member_id=null),E});return{...u,patients:R}})},k=(n,a)=>{f(d=>{const w=I(d?.patients,A).map((S,$)=>$!==n?S:{...S,force_member_id:a.id||null,patient_number:S.patient_number||String(a.financial_number||a.job_number||n+1),rank_title:a.job_title||a.type||S.rank_title||"شرطي",full_name:a.name||"",is_at_work:S.is_at_work||(a.job_status==="على رأس العمل"?"نعم":"")}),R=!String(d?.unit_name||"").trim()&&a.department;return{...d,...R?{unit_name:a.department}:{},patients:w}})},j=()=>{f(n=>{const a=I(n?.patients,A);return{...n,patients:[...a,te(a.length)]}})},W=n=>{f(a=>{const d=I(a?.patients,A);return d.length>A?{...a,patients:d.filter((u,w)=>w!==n).map((u,w)=>({...u,row_order:w+1}))}:{...a,patients:d.map((u,w)=>w===n?te(w):u)}})},s={width:"100%",border:"none",background:"transparent",outline:"none",fontFamily:"'Cairo', Arial, sans-serif",fontSize:"12.5px",fontWeight:600,color:"#0f172a",padding:"4px 6px"};return e.jsxs("div",{style:{background:"#ffffff",border:"1.5px solid #cbd5e1",borderRadius:"10px",boxShadow:"0 10px 30px rgba(15, 23, 42, 0.08)",padding:"22px 26px 18px",width:"100%",overflowX:"auto",direction:"rtl"},children:[e.jsx("datalist",{id:"clinic-units-datalist",children:p.map((n,a)=>e.jsx("option",{value:n},a))}),e.jsx("datalist",{id:"clinic-atwork-datalist",children:Te.map(n=>e.jsx("option",{value:n},n))}),e.jsx("datalist",{id:"clinic-guilty-datalist",children:Be.map(n=>e.jsx("option",{value:n},n))}),e.jsxs("div",{style:{minWidth:"880px",maxWidth:"1120px",margin:"0 auto",color:"#000000"},children:[e.jsxs("div",{style:{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:"4px"},children:[e.jsx("div",{style:{fontFamily:"'Cairo', Arial, sans-serif",fontSize:"14px",fontWeight:800,color:"#000000",minWidth:"110px"},children:"ن ش / 128"}),e.jsxs("div",{style:{textAlign:"center",flex:1},children:[e.jsx("div",{style:{fontFamily:"'Scheherazade New', 'Amiri', serif",fontSize:"34px",fontWeight:700,lineHeight:1.15,color:"#000000"},children:"وِزَارَةُ الدَّاخِلِيَّة"}),e.jsx("div",{style:{fontFamily:"'Cairo', 'Amiri', serif",fontSize:"24px",fontWeight:900,color:"#000000",marginTop:"4px",marginBottom:"8px"},children:"ورقـــــة عيـــــــادة"})]}),e.jsx("div",{style:{minWidth:"110px",display:"flex",justifyContent:"flex-end",alignItems:"center"},children:e.jsxs("label",{title:"اختيار التاريخ من التقويم",style:{display:"inline-flex",alignItems:"center",gap:"4px",fontSize:"11px",color:"#475569",cursor:"pointer",background:"#f8fafc",border:"1px solid #cbd5e1",borderRadius:"6px",padding:"3px 7px"},children:[e.jsx(be,{size:13}),e.jsx("input",{type:"date",value:i?.sheet_date||"",onChange:n=>_("sheet_date",n.target.value),style:{border:"none",background:"transparent",fontSize:"11px",color:"#1e293b",cursor:"pointer",outline:"none"}})]})})]}),e.jsxs("div",{style:{display:"flex",alignItems:"baseline",justifyContent:"space-between",gap:"20px",marginBottom:"12px",fontFamily:"'Cairo', Arial, sans-serif"},children:[e.jsx("input",{type:"text",list:"clinic-units-datalist",value:i?.unit_name||"",onChange:n=>_("unit_name",n.target.value),placeholder:"المركز / القسم / الإدارة (اختياري أو انقر للكتابة على السطر المنقوط...)","aria-label":"الجهة أو المركز",style:{flex:1,border:"none",borderBottom:"1.8px dotted #111827",background:"transparent",outline:"none",fontSize:"14px",fontWeight:700,color:"#0f172a",padding:"2px 8px 3px"}}),e.jsxs("div",{style:{display:"inline-flex",alignItems:"baseline",gap:"5px",fontSize:"14px",fontWeight:800,color:"#000000",whiteSpace:"nowrap"},children:[e.jsx("span",{children:"التاريخ:"}),e.jsx("input",{type:"text",maxLength:2,value:i?.date_day||"",onChange:n=>_("date_day",n.target.value),placeholder:"يوم","aria-label":"اليوم",style:{width:"32px",border:"none",borderBottom:"1px dotted #64748b",textAlign:"center",fontWeight:700,fontSize:"14px",background:"transparent",outline:"none"}}),e.jsx("span",{children:"/"}),e.jsx("input",{type:"text",maxLength:2,value:i?.date_month||"",onChange:n=>_("date_month",n.target.value),placeholder:"شهر","aria-label":"الشهر",style:{width:"32px",border:"none",borderBottom:"1px dotted #64748b",textAlign:"center",fontWeight:700,fontSize:"14px",background:"transparent",outline:"none"}}),e.jsx("span",{children:"/"}),e.jsxs("span",{style:{direction:"ltr",unicodeBidi:"isolate",display:"inline-flex",alignItems:"baseline",fontWeight:800},children:[e.jsx("span",{children:"20"}),e.jsx("input",{type:"text",maxLength:2,value:i?.date_year||"",onChange:n=>_("date_year",n.target.value),placeholder:"..","aria-label":"السنة",style:{width:"26px",border:"none",borderBottom:"1px dotted #64748b",textAlign:"center",fontWeight:800,fontSize:"14px",background:"transparent",outline:"none",padding:0}})]})]})]}),e.jsxs("table",{style:{width:"100%",borderCollapse:"collapse",border:"2px solid #000000",tableLayout:"fixed",fontFamily:"'Cairo', Arial, sans-serif"},children:[e.jsx("thead",{children:e.jsxs("tr",{children:[e.jsx("th",{style:{...L,width:"6.5%"},children:"الرقم"}),e.jsx("th",{style:{...L,width:"9.5%"},children:"الرتبة"}),e.jsx("th",{style:{...L,width:"21%"},children:"الإسم بالكامل"}),e.jsx("th",{style:{...L,width:"11%"},children:"إذا كان بالعمل"}),e.jsx("th",{style:{...L,width:"11%"},children:"إذا كان مذنباً"}),e.jsx("th",{style:{...L,width:"16%"},children:"المرض"}),e.jsx("th",{style:{...L,width:"25%"},children:"ملاحظات الطبيب وإختصاصاته"})]})}),e.jsx("tbody",{children:b.map((n,a)=>e.jsxs("tr",{children:[e.jsx("td",{style:P,children:e.jsx("input",{type:"text",value:n.patient_number,onChange:d=>h(a,"patient_number",d.target.value),placeholder:String(a+1),"aria-label":`الرقم صف ${a+1}`,style:{...s,textAlign:"center",direction:"ltr"}})}),e.jsx("td",{style:P,children:e.jsx("input",{type:"text",value:n.rank_title,onChange:d=>h(a,"rank_title",d.target.value),"aria-label":`الرتبة صف ${a+1}`,style:{...s,textAlign:"center"}})}),e.jsx("td",{style:{...P,overflow:"visible"},children:e.jsx(De,{value:n.full_name,rowIndex:a,forceMembers:o,forceMemberId:n.force_member_id,onChangeText:d=>h(a,"full_name",d),onPickMember:d=>k(a,d)})}),e.jsx("td",{style:P,children:e.jsx("input",{type:"text",list:"clinic-atwork-datalist",value:n.is_at_work,onChange:d=>h(a,"is_at_work",d.target.value),"aria-label":`إذا كان بالعمل صف ${a+1}`,style:{...s,textAlign:"center"}})}),e.jsx("td",{style:P,children:e.jsx("input",{type:"text",list:"clinic-guilty-datalist",value:n.is_guilty,onChange:d=>h(a,"is_guilty",d.target.value),"aria-label":`إذا كان مذنبا صف ${a+1}`,style:{...s,textAlign:"center"}})}),e.jsx("td",{style:P,children:e.jsx("input",{type:"text",value:n.illness,onChange:d=>h(a,"illness",d.target.value),"aria-label":`المرض صف ${a+1}`,style:{...s,textAlign:"right"}})}),e.jsx("td",{style:P,children:e.jsxs("div",{style:{display:"flex",alignItems:"center"},children:[e.jsx("input",{type:"text",value:n.doctor_notes,onChange:d=>h(a,"doctor_notes",d.target.value),"aria-label":`ملاحظات الطبيب صف ${a+1}`,style:{...s,textAlign:"right",flex:1}}),(n.full_name||n.illness||n.doctor_notes||b.length>A)&&e.jsx("button",{type:"button",onClick:()=>W(a),title:b.length>A?"حذف هذا الصف":"مسح محتوى الصف",style:{border:"none",background:"transparent",color:"#94a3b8",cursor:"pointer",padding:"2px 4px",display:"inline-flex"},children:e.jsx(pe,{size:12})})]})})]},a))})]}),e.jsxs("div",{style:{display:"flex",alignItems:"baseline",justifyContent:"space-between",gap:"16px",marginTop:"16px",fontFamily:"'Cairo', Arial, sans-serif",fontSize:"12.5px",fontWeight:800,color:"#000000"},children:[e.jsxs("div",{style:{display:"flex",alignItems:"baseline",gap:"6px",flex:1.1},children:[e.jsx("span",{style:{whiteSpace:"nowrap"},children:"توقيع المسؤول أو ضابط الخفر /"}),e.jsx("input",{type:"text",value:i?.duty_officer_signature||"",onChange:n=>_("duty_officer_signature",n.target.value),"aria-label":"توقيع المسؤول أو ضابط الخفر",style:Z})]}),e.jsxs("div",{style:{display:"flex",alignItems:"baseline",gap:"6px",flex:1.1},children:[e.jsx("span",{style:{whiteSpace:"nowrap"},children:"ساعة استلام الشهادة من المركز /"}),e.jsx("input",{type:"text",value:i?.certificate_receive_hour||"",onChange:n=>_("certificate_receive_hour",n.target.value),placeholder:"مثال: 10:30 ص","aria-label":"ساعة استلام الشهادة من المركز",style:Z})]}),e.jsxs("div",{style:{display:"flex",alignItems:"baseline",gap:"6px",flex:.85},children:[e.jsx("span",{style:{whiteSpace:"nowrap"},children:"توقيع الطبيب /"}),e.jsx("input",{type:"text",value:i?.doctor_signature||"",onChange:n=>_("doctor_signature",n.target.value),"aria-label":"توقيع الطبيب",style:Z})]})]}),e.jsx("div",{style:{display:"flex",justifyContent:"flex-end",marginTop:"10px"},children:e.jsxs("button",{type:"button",onClick:j,style:{display:"inline-flex",alignItems:"center",gap:"5px",padding:"5px 12px",borderRadius:"6px",border:"1px dashed #1e3a8a",background:"#f8fafc",color:"#1e3a8a",fontSize:"11.5px",fontWeight:700,cursor:"pointer"},children:[e.jsx(_e,{size:14}),e.jsx("span",{children:"إضافة صف مريض إضافي (أكثر من 10 حالات)"})]})})]})]})}const L={border:"1.25px solid #000000",padding:"6px 6px",fontSize:"13.5px",fontWeight:800,textAlign:"center",color:"#000000",background:"#ffffff",height:"38px"},P={border:"1.25px solid #000000",padding:"0",height:"35px",verticalAlign:"middle",background:"#ffffff"},Z={flex:1,minWidth:"80px",border:"none",borderBottom:"1.6px dotted #111827",background:"transparent",outline:"none",fontFamily:"'Cairo', Arial, sans-serif",fontSize:"12.5px",fontWeight:700,color:"#0f172a",textAlign:"center",padding:"1px 4px"},ce="ubari_clinic_sheets";function ee(){const i=new Date().toISOString().slice(0,10),[f,o,p]=i.split("-");return{id:null,form_code:"ن ش / 128",sheet_number:"",unit_name:"",sheet_date:i,date_day:p,date_month:o,date_year:f.slice(-2),duty_officer_signature:"",certificate_receive_hour:"",doctor_signature:"",notes:"",patients:I([])}}function U(i){if(!i)return null;const f=String(i.sheet_date||new Date().toISOString().slice(0,10)).slice(0,10),[o="",p="",b=""]=f.split("-");return{id:i.id,form_code:i.form_code||"ن ش / 128",sheet_number:String(i.sheet_number||`CLN-${String(i.id||"").padStart(4,"0")}`),unit_name:String(i.unit_name||""),sheet_date:f,date_day:String(i.date_day??b),date_month:String(i.date_month??p),date_year:String(i.date_year??o.slice(-2)),duty_officer_signature:String(i.duty_officer_signature||""),certificate_receive_hour:String(i.certificate_receive_hour||""),doctor_signature:String(i.doctor_signature||""),notes:String(i.notes||""),created_by:String(i.created_by||""),created_at:String(i.created_at||""),patients:Array.isArray(i.patients)?i.patients:[]}}function B(i){return String(i??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function Ge({forceMembers:i=[],user:f={}}){const[o,p]=x.useState(()=>{try{const t=localStorage.getItem(ce);if(t){const l=JSON.parse(t);if(Array.isArray(l))return l.map(U).filter(Boolean)}}catch{}return[]}),[b,_]=x.useState(()=>["مديرية أمن أوباري","غرفة العمليات والسيطرة","مركز شرطة أوباري المدينة"]),[h,k]=x.useState("form"),[j,W]=x.useState("patients"),[s,n]=x.useState(ee),[a,d]=x.useState(""),[u,w]=x.useState(""),[R,S]=x.useState(!1),[$,E]=x.useState(null),[fe,ne]=x.useState(null),N=x.useCallback((t,l)=>{E({type:t,text:l}),setTimeout(()=>E(r=>r?.text===l?null:r),4500)},[]),O=x.useCallback(t=>{try{localStorage.setItem(ce,JSON.stringify(t))}catch{}},[]),K=x.useCallback(async()=>{try{const[t,l]=await Promise.all([se("/api/clinic"),se("/api/departments").catch(()=>null)]);if(t&&t.ok){const r=await t.json().catch(()=>null);if(r&&r.success&&Array.isArray(r.data)){const c=r.data.map(U).filter(Boolean);p(c),O(c)}}if(l&&l.ok){const r=await l.json().catch(()=>null);if(r&&Array.isArray(r.data)){const c=r.data.map(C=>C.department_name||C.DepartmentName).filter(Boolean);c.length>0&&_(C=>Array.from(new Set([...C,...c])))}}}catch{}},[O]);x.useEffect(()=>{K()},[K]),Re(K,3e4);const D=x.useMemo(()=>{const t=[];for(const l of o)for(const r of l.patients||[])String(r.full_name||"").trim()&&t.push({...r,sheet_id:l.id,sheet_number:l.sheet_number,unit_name:l.unit_name,sheet_date:l.sheet_date,duty_officer_signature:l.duty_officer_signature,certificate_receive_hour:l.certificate_receive_hour,doctor_signature:l.doctor_signature});return t},[o]),G=x.useMemo(()=>{const t=new Date().toISOString().slice(0,10),l=o.filter(c=>c.sheet_date===t).length,r=D.filter(c=>m(c.is_at_work).includes("نعم")||m(c.is_at_work).includes("بالعمل")).length;return{totalSheets:o.length,totalPatients:D.length,onDutyCount:r,todaySheets:l}},[o,D]),M=x.useMemo(()=>{const t=m(u.trim());return t?D.filter(l=>m(l.full_name).includes(t)||m(l.rank_title).includes(t)||m(l.illness).includes(t)||m(l.doctor_notes).includes(t)||m(l.unit_name).includes(t)||String(l.patient_number||"").toLowerCase().includes(t)||String(l.sheet_date||"").includes(t)):D},[D,u]),X=x.useMemo(()=>{const t=m(u.trim());return t?o.filter(l=>m(l.unit_name).includes(t)||m(l.sheet_number).includes(t)||m(l.duty_officer_signature).includes(t)||m(l.doctor_signature).includes(t)||String(l.sheet_date||"").includes(t)?!0:(l.patients||[]).some(r=>m(r.full_name).includes(t)||m(r.illness).includes(t)||String(r.patient_number||"").toLowerCase().includes(t))):o},[o,u]),xe=t=>{t&&(n(l=>{const r=I(l.patients),c=r.findIndex(z=>!String(z.full_name||"").trim()),C=c!==-1?c:r.length,V={row_order:C+1,force_member_id:t.id||null,patient_number:String(t.financial_number||t.job_number||C+1),rank_title:t.job_title||t.type||"شرطي",full_name:t.name||"",is_at_work:t.job_status==="على رأس العمل"?"نعم":"",is_guilty:"لا",illness:"",doctor_notes:""},T=c!==-1?r.map((z,q)=>q===c?V:z):[...r,V];return{...l,unit_name:l.unit_name||t.department||"",patients:T}}),d(""),N("success",`تم إدراج الشرطي المريض (${t.name}) في نموذج ورقة العيادة.`))},ue=async()=>{const t=(s.patients||[]).filter(r=>String(r.full_name||"").trim()||String(r.patient_number||"").trim()||String(r.illness||"").trim()||String(r.doctor_notes||"").trim());if(!t.some(r=>String(r.full_name||"").trim())){N("error","يرجى تعبئة اسم شرطي مريض واحد على الأقل داخل نموذج ورقة العيادة.");return}S(!0);try{const r={unit_name:s.unit_name||"",sheet_date:s.sheet_date||new Date().toISOString().slice(0,10),date_day:s.date_day||"",date_month:s.date_month||"",date_year:s.date_year||"",duty_officer_signature:s.duty_officer_signature||"",certificate_receive_hour:s.certificate_receive_hour||"",doctor_signature:s.doctor_signature||"",notes:s.notes||"",patients:t.map((F,me)=>({...F,row_order:me+1}))},c=!!s.id,C=c?`/api/clinic/${s.id}`:"/api/clinic",T=await le(C,{method:c?"PUT":"POST",body:JSON.stringify(r)});if(!T.offline&&!T.ok){N("error",T.message||"تعذر حفظ ورقة العيادة على الخادم"),S(!1);return}let z;if(!T.offline&&T.json?.data)z=U(T.json.data);else{const F=c?s.id:Date.now();z=U({...r,id:F,sheet_number:s.sheet_number||`CLN-${String(F).slice(-4)}`,created_by:f?.full_name||f?.username||"admin"})}const q=c?o.map(F=>Number(F.id)===Number(z.id)?z:F):[z,...o];p(q),O(q),n({...z,patients:I(z.patients)}),N("success",c?"تم تحديث وحفظ ورقة العيادة (ن ش / 128) في قاعدة البيانات بنجاح.":"تم تسجيل ورقة العيادة (ن ش / 128) والشرطة المرضى في قاعدة البيانات بنجاح.")}finally{S(!1)}},ie=t=>{const l=U(t);l&&(n({...l,patients:I(l.patients)}),k("form"),N("success",`تم فتح ورقة العيادة رقم (${l.sheet_number}) للتحرير أو الطباعة.`))},he=()=>{n(ee()),N("success","تم تجهيز ورقة عيادة جديدة فارغة (ن ش / 128).")},Q=(t=s)=>{const l=Ne(t);de(l,`ورقة عيادة ن ش 128 - ${t?.sheet_number||t?.sheet_date||"جديدة"}`)},ge=async t=>{const l=o,r=o.filter(C=>Number(C.id)!==Number(t));p(r),O(r),ne(null),Number(s.id)===Number(t)&&n(ee());const c=await le(`/api/clinic/${t}`,{method:"DELETE"});if(!c.offline&&!c.ok){p(l),O(l),N("error",c.message||"تعذر حذف ورقة العيادة من الخادم");return}N("success","تم حذف ورقة العيادة نهائياً من قاعدة البيانات.")},ye=()=>{const t=M.map((r,c)=>`
          <tr>
            <td style="text-align:center;">${c+1}</td>
            <td style="text-align:center;">${B(r.patient_number||"---")}</td>
            <td style="text-align:center;">${B(r.rank_title||"---")}</td>
            <td style="font-weight:700;">${B(r.full_name)}</td>
            <td style="text-align:center;">${B(r.sheet_date||"---")}</td>
            <td>${B(r.unit_name||"---")}</td>
            <td style="text-align:center;">${B(r.is_at_work||"---")}</td>
            <td>${B(r.illness||"---")}</td>
            <td>${B(r.doctor_notes||"---")}</td>
          </tr>
        `).join(""),l=`
      <div class="orientation-landscape printable-force-roster" dir="rtl" style="font-family:'Cairo',sans-serif;padding:8mm;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #1e3a8a;padding-bottom:10px;margin-bottom:12px;">
          <div style="text-align:right;">
            <div style="font-size:15px;font-weight:900;color:#1e3a8a;">وزارة الداخلية - دولة ليبيا</div>
            <div style="font-size:13px;font-weight:800;color:#b45309;">مديرية أمن أوباري | قسم العيادة والشؤون الصحية</div>
          </div>
          <img src="${$e}" style="width:52px;height:52px;object-fit:contain;" />
          <div style="text-align:left;font-size:11.5px;color:#334155;">
            <div><strong>عنوان الكشف:</strong> سجل الشرطة المرضى (ن ش / 128)</div>
            <div><strong>إجمالي الحالات:</strong> ${M.length} حالة</div>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
          <thead>
            <tr style="background:#1e3a8a;color:#ffffff;">
              <th style="border:1px solid #0f172a;padding:6px;">ت</th>
              <th style="border:1px solid #0f172a;padding:6px;">الرقم</th>
              <th style="border:1px solid #0f172a;padding:6px;">الرتبة</th>
              <th style="border:1px solid #0f172a;padding:6px;">الإسم بالكامل</th>
              <th style="border:1px solid #0f172a;padding:6px;">التاريخ</th>
              <th style="border:1px solid #0f172a;padding:6px;">الجهة / المركز</th>
              <th style="border:1px solid #0f172a;padding:6px;">بالعمل</th>
              <th style="border:1px solid #0f172a;padding:6px;">المرض</th>
              <th style="border:1px solid #0f172a;padding:6px;">ملاحظات الطبيب وإختصاصاته</th>
            </tr>
          </thead>
          <tbody>${t}</tbody>
        </table>
      </div>
    `;de(l,"كشف الشرطة المرضى - قسم العيادة")};return e.jsxs("div",{style:{paddingBottom:"36px",direction:"rtl"},children:[e.jsxs("div",{className:"module-view-header",style:{marginBottom:"18px"},children:[e.jsxs("div",{className:"module-title-box",children:[e.jsx("div",{className:"title-gold-bar"}),e.jsxs("div",{children:[e.jsxs("h1",{style:{display:"flex",alignItems:"center",gap:"8px"},children:[e.jsx(Se,{size:22,color:"#1e3a8a"}),e.jsx("span",{children:"قسم العيادة (ورقة عيادة ن ش / 128)"})]}),e.jsx("span",{children:"مديرية أمن أوباري | إصدار وتوثيق أوراق العيادة للشرطة المرضى ومتابعة الكشوف الطبية"})]})]}),e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:"8px",flexWrap:"wrap"},children:[e.jsxs("button",{type:"button",onClick:()=>k("form"),style:{display:"inline-flex",alignItems:"center",gap:"6px",padding:"9px 16px",borderRadius:"8px",border:h==="form"?"none":"1px solid #cbd5e1",background:h==="form"?"#1e3a8a":"#ffffff",color:h==="form"?"#ffffff":"#1e293b",fontWeight:800,fontSize:"12.5px",cursor:"pointer"},children:[e.jsx(re,{size:16}),e.jsx("span",{children:"نموذج ورقة عيادة (ن ش / 128)"})]}),e.jsxs("button",{type:"button",onClick:()=>k("registry"),style:{display:"inline-flex",alignItems:"center",gap:"6px",padding:"9px 16px",borderRadius:"8px",border:h==="registry"?"none":"1px solid #cbd5e1",background:h==="registry"?"#1e3a8a":"#ffffff",color:h==="registry"?"#ffffff":"#1e293b",fontWeight:800,fontSize:"12.5px",cursor:"pointer"},children:[e.jsx(ae,{size:16}),e.jsxs("span",{children:["سجل المرضى والأوراق (",D.length,")"]})]})]})]}),e.jsxs("div",{style:{display:"grid",gridTemplateColumns:"repeat(auto-fit, minmax(190px, 1fr))",gap:"12px",marginBottom:"16px"},children:[e.jsx(J,{title:"إجمالي أوراق العيادة",value:G.totalSheets,icon:re,accent:"#1e3a8a",bg:"#eff6ff"}),e.jsx(J,{title:"الشرطة المرضى المسجلون",value:G.totalPatients,icon:ae,accent:"#047857",bg:"#ecfdf5"}),e.jsx(J,{title:"حالات أثناء العمل",value:G.onDutyCount,icon:ve,accent:"#b45309",bg:"#fffbeb"}),e.jsx(J,{title:"أوراق صادرة اليوم",value:G.todaySheets,icon:we,accent:"#7c3aed",bg:"#f5f3ff"})]}),$&&e.jsx("div",{style:{marginBottom:"14px",padding:"11px 16px",borderRadius:"8px",fontWeight:700,fontSize:"13px",background:$.type==="error"?"#fef2f2":"#ecfdf5",border:`1px solid ${$.type==="error"?"#fecaca":"#a7f3d0"}`,color:$.type==="error"?"#b91c1c":"#065f46"},children:$.text}),h==="form"?e.jsxs("div",{style:{display:"flex",flexDirection:"column",gap:"14px"},children:[e.jsxs("div",{style:{background:"#ffffff",border:"1px solid #e2e8f0",borderRadius:"10px",padding:"12px 16px",display:"flex",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:"12px",boxShadow:"0 2px 10px rgba(15, 23, 42, 0.04)"},children:[e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:"8px",flex:"1 1 320px"},children:[e.jsxs("span",{style:{display:"inline-flex",alignItems:"center",gap:"5px",fontSize:"12px",fontWeight:800,color:"#1e3a8a",whiteSpace:"nowrap"},children:[e.jsx(ke,{size:15}),e.jsx("span",{children:"إدراج سريع لشرطي مريض:"})]}),e.jsx("div",{style:{flex:1,maxWidth:"340px"},children:e.jsx(We,{value:a,onChange:d,onSelect:xe,forceMembers:i,placeholder:"ابحث بالاسم أو الرقم المالي لإدراجه في الجدول..."})})]}),e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:"8px",flexWrap:"wrap"},children:[s.id&&e.jsxs("span",{style:{fontSize:"11.5px",fontWeight:800,background:"#eff6ff",color:"#1e3a8a",border:"1px solid #bfdbfe",padding:"5px 10px",borderRadius:"6px"},children:["تحرير ورقة محفوظة: ",s.sheet_number]}),e.jsxs("button",{type:"button",onClick:ue,disabled:R,style:{display:"inline-flex",alignItems:"center",gap:"6px",padding:"8px 16px",borderRadius:"8px",border:"none",background:"linear-gradient(135deg, #059669 0%, #047857 100%)",color:"#ffffff",fontWeight:800,fontSize:"12.5px",cursor:R?"wait":"pointer"},children:[e.jsx(Ce,{size:15}),e.jsx("span",{children:R?"جارٍ الحفظ...":s.id?"حفظ التعديلات في السجل":"حفظ الورقة في قاعدة البيانات"})]}),e.jsxs("button",{type:"button",onClick:()=>Q(s),style:{display:"inline-flex",alignItems:"center",gap:"6px",padding:"8px 14px",borderRadius:"8px",border:"none",background:"#1e3a8a",color:"#ffffff",fontWeight:800,fontSize:"12.5px",cursor:"pointer"},children:[e.jsx(Y,{size:15}),e.jsx("span",{children:"طباعة ورقة العيادة (ن ش / 128)"})]}),e.jsxs("button",{type:"button",onClick:he,style:{display:"inline-flex",alignItems:"center",gap:"5px",padding:"8px 12px",borderRadius:"8px",border:"1px solid #cbd5e1",background:"#f8fafc",color:"#334155",fontWeight:700,fontSize:"12px",cursor:"pointer"},children:[s.id?e.jsx(ze,{size:14}):e.jsx(Ae,{size:14}),e.jsx("span",{children:s.id?"ورقة جديدة":"تفريغ الحقول"})]})]})]}),e.jsx(Fe,{sheet:s,onChangeSheet:n,forceMembers:i,departments:b})]}):e.jsxs("div",{style:{background:"#ffffff",border:"1px solid #e2e8f0",borderRadius:"10px",padding:"16px",boxShadow:"0 4px 16px rgba(15, 23, 42, 0.04)"},children:[e.jsxs("div",{style:{display:"flex",flexWrap:"wrap",justifyContent:"space-between",alignItems:"center",gap:"10px",marginBottom:"14px"},children:[e.jsx("div",{style:{display:"flex",alignItems:"center",gap:"8px",flex:"1 1 280px"},children:e.jsxs("div",{style:{position:"relative",flex:1,maxWidth:"420px"},children:[e.jsx(Ie,{size:16,color:"#64748b",style:{position:"absolute",right:"11px",top:"50%",transform:"translateY(-50%)"}}),e.jsx("input",{type:"text",value:u,onChange:t=>w(t.target.value),placeholder:"بحث باسم الشرطي المريض، الرتبة، المرض، الجهة، أو التاريخ...",style:{width:"100%",padding:"8px 34px 8px 12px",borderRadius:"8px",border:"1px solid #cbd5e1",fontSize:"13px",outline:"none"}})]})}),e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:"8px",flexWrap:"wrap"},children:[e.jsxs("button",{type:"button",onClick:()=>W("patients"),style:{padding:"7px 12px",borderRadius:"7px",border:"1px solid #cbd5e1",background:j==="patients"?"#047857":"#f8fafc",color:j==="patients"?"#ffffff":"#334155",fontWeight:700,fontSize:"12px",cursor:"pointer"},children:["سجل الشرطة المرضى (",M.length,")"]}),e.jsxs("button",{type:"button",onClick:()=>W("sheets"),style:{padding:"7px 12px",borderRadius:"7px",border:"1px solid #cbd5e1",background:j==="sheets"?"#1e3a8a":"#f8fafc",color:j==="sheets"?"#ffffff":"#334155",fontWeight:700,fontSize:"12px",cursor:"pointer"},children:["أوراق العيادة الصادرة (",X.length,")"]}),j==="patients"&&e.jsxs("button",{type:"button",onClick:ye,style:{display:"inline-flex",alignItems:"center",gap:"5px",padding:"7px 12px",borderRadius:"7px",border:"none",background:"#1e3a8a",color:"#ffffff",fontWeight:700,fontSize:"12px",cursor:"pointer"},children:[e.jsx(Y,{size:14}),e.jsx("span",{children:"طباعة السجل"})]})]})]}),j==="patients"?e.jsx("div",{style:{overflowX:"auto"},children:e.jsxs("table",{style:{width:"100%",borderCollapse:"collapse",fontSize:"12.5px"},children:[e.jsx("thead",{children:e.jsxs("tr",{style:{background:"#f1f5f9",color:"#0f172a"},children:[e.jsx("th",{style:g,children:"رقم الورقة"}),e.jsx("th",{style:g,children:"التاريخ"}),e.jsx("th",{style:g,children:"الرقم"}),e.jsx("th",{style:g,children:"الرتبة"}),e.jsx("th",{style:g,children:"الإسم بالكامل (الشرطي المريض)"}),e.jsx("th",{style:g,children:"بالعمل"}),e.jsx("th",{style:g,children:"مذنباً"}),e.jsx("th",{style:g,children:"المرض"}),e.jsx("th",{style:g,children:"ملاحظات الطبيب"}),e.jsx("th",{style:g,children:"الإجراء"})]})}),e.jsx("tbody",{children:M.length===0?e.jsx("tr",{children:e.jsx("td",{colSpan:10,style:{textAlign:"center",padding:"28px",color:"#64748b"},children:"لا توجد حالات مرضية مسجلة مطابقة حالياً. ابدأ بتعبئة وحفظ «ورقة عيادة ن ش / 128»."})}):M.map((t,l)=>e.jsxs("tr",{style:{borderBottom:"1px solid #e2e8f0"},children:[e.jsx("td",{style:{...y,textAlign:"center",fontWeight:700,color:"#1e3a8a"},children:t.sheet_number}),e.jsx("td",{style:{...y,textAlign:"center"},children:t.sheet_date}),e.jsx("td",{style:{...y,textAlign:"center",direction:"ltr"},children:t.patient_number||"---"}),e.jsx("td",{style:{...y,textAlign:"center"},children:t.rank_title||"---"}),e.jsx("td",{style:{...y,fontWeight:800,color:"#0f172a"},children:t.full_name}),e.jsx("td",{style:{...y,textAlign:"center"},children:t.is_at_work||"---"}),e.jsx("td",{style:{...y,textAlign:"center"},children:t.is_guilty||"---"}),e.jsx("td",{style:y,children:t.illness||"---"}),e.jsx("td",{style:y,children:t.doctor_notes||"---"}),e.jsx("td",{style:{...y,textAlign:"center"},children:e.jsxs("div",{style:{display:"inline-flex",gap:"6px"},children:[e.jsx("button",{type:"button",onClick:()=>{const r=o.find(c=>Number(c.id)===Number(t.sheet_id));r&&ie(r)},title:"فتح الورقة في النموذج",style:H("#1e3a8a","#eff6ff"),children:e.jsx(oe,{size:14})}),e.jsx("button",{type:"button",onClick:()=>{const r=o.find(c=>Number(c.id)===Number(t.sheet_id));r&&Q(r)},title:"طباعة ورقة العيادة",style:H("#047857","#ecfdf5"),children:e.jsx(Y,{size:14})})]})})]},`${t.sheet_id}-${t.id||l}`))})]})}):e.jsx("div",{style:{overflowX:"auto"},children:e.jsxs("table",{style:{width:"100%",borderCollapse:"collapse",fontSize:"12.5px"},children:[e.jsx("thead",{children:e.jsxs("tr",{style:{background:"#f1f5f9",color:"#0f172a"},children:[e.jsx("th",{style:g,children:"رقم الورقة"}),e.jsx("th",{style:g,children:"التاريخ"}),e.jsx("th",{style:g,children:"الجهة / المركز"}),e.jsx("th",{style:g,children:"عدد الحالات"}),e.jsx("th",{style:g,children:"أسماء الشرطة المرضى"}),e.jsx("th",{style:g,children:"ضابط الخفر / المسؤول"}),e.jsx("th",{style:g,children:"ساعة الاستلام"}),e.jsx("th",{style:g,children:"الطبيب"}),e.jsx("th",{style:g,children:"العمليات"})]})}),e.jsx("tbody",{children:X.length===0?e.jsx("tr",{children:e.jsx("td",{colSpan:9,style:{textAlign:"center",padding:"28px",color:"#64748b"},children:"لا توجد أوراق عيادة محفوظة بعد."})}):X.map(t=>{const l=(t.patients||[]).filter(r=>String(r.full_name||"").trim());return e.jsxs("tr",{style:{borderBottom:"1px solid #e2e8f0"},children:[e.jsx("td",{style:{...y,textAlign:"center",fontWeight:800,color:"#1e3a8a"},children:t.sheet_number}),e.jsx("td",{style:{...y,textAlign:"center"},children:t.sheet_date}),e.jsxs("td",{style:y,children:[e.jsx("div",{children:t.unit_name||"غير محدد"}),t.created_by&&e.jsxs("div",{style:{fontSize:"11px",color:"#475569",marginTop:"3px",fontWeight:700},children:["بواسطة: ",t.created_by]})]}),e.jsx("td",{style:{...y,textAlign:"center",fontWeight:800},children:l.length}),e.jsx("td",{style:y,children:l.map(r=>r.full_name).join("، ")||"---"}),e.jsx("td",{style:y,children:t.duty_officer_signature||"---"}),e.jsx("td",{style:{...y,textAlign:"center"},children:t.certificate_receive_hour||"---"}),e.jsx("td",{style:y,children:t.doctor_signature||"---"}),e.jsx("td",{style:{...y,textAlign:"center"},children:e.jsxs("div",{style:{display:"inline-flex",gap:"6px",alignItems:"center"},children:[e.jsx("button",{type:"button",onClick:()=>ie(t),title:"فتح وتعديل الورقة",style:H("#1e3a8a","#eff6ff"),children:e.jsx(oe,{size:14})}),e.jsx("button",{type:"button",onClick:()=>Q(t),title:"طباعة ورقة العيادة (ن ش / 128)",style:H("#047857","#ecfdf5"),children:e.jsx(Y,{size:14})}),fe===t.id?e.jsx("button",{type:"button",onClick:()=>ge(t.id),style:{padding:"4px 8px",borderRadius:"6px",border:"none",background:"#dc2626",color:"#ffffff",fontSize:"11px",fontWeight:800,cursor:"pointer"},children:"تأكيد الحذف"}):e.jsx("button",{type:"button",onClick:()=>ne(t.id),title:"حذف الورقة نهائياً",style:H("#dc2626","#fef2f2"),children:e.jsx(pe,{size:14})})]})})]},t.id)})})]})})]})]})}function J({title:i,value:f,icon:o,accent:p,bg:b}){return e.jsxs("div",{style:{background:"#ffffff",border:"1px solid #e2e8f0",borderTop:`3px solid ${p}`,borderRadius:"10px",padding:"12px 14px",display:"flex",alignItems:"center",justifyContent:"space-between",boxShadow:"0 2px 8px rgba(15, 23, 42, 0.03)"},children:[e.jsxs("div",{children:[e.jsx("div",{style:{fontSize:"11.5px",fontWeight:700,color:"#64748b",marginBottom:"4px"},children:i}),e.jsx("div",{style:{fontSize:"22px",fontWeight:900,color:"#0f172a"},children:f})]}),e.jsx("div",{style:{width:"40px",height:"40px",borderRadius:"10px",background:b,color:p,display:"flex",alignItems:"center",justifyContent:"center"},children:e.jsx(o,{size:20})})]})}const g={border:"1px solid #cbd5e1",padding:"8px 10px",fontWeight:800,textAlign:"center"},y={border:"1px solid #e2e8f0",padding:"7px 10px"},H=(i,f)=>({border:`1px solid ${i}33`,background:f,color:i,borderRadius:"6px",padding:"5px 7px",cursor:"pointer",display:"inline-flex",alignItems:"center",justifyContent:"center"});export{Ge as default};
