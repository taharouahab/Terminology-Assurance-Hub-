import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import readExcelFile from 'read-excel-file/browser';
import type { TIMReleasePackage } from './tim-release/types';
import { prepareTIMRelease } from './tim-release/prepare-release';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import {
  Activity, ArrowDownToLine, ArrowUpFromLine, Check, CheckCheck, ChevronRight,
  CircleHelp, ClipboardCheck, FileText, Filter, History, Info, Languages, Search, X,
} from 'lucide-react';

type Pair = 'en-ar' | 'fr-ar' | 'en-fr';
type Verification = 'Unverified' | 'Verified' | 'Needs review';
type Approval = 'Pending' | 'Approved' | 'Declined';
type Audit = { action: string; actor: string; time: string; note?: string };
type PairData = { proposed: string; verification: Verification; approval: Approval; evidence: string; source: string; audit: Audit[] };
type Concept = {
  id: string;
  domain: string;
  en: string;
  fr: string;
  ar: string;
  definition: string;
  searchText?: string;
  pairs: Record<Pair, PairData>;
};
const pairNames: Record<Pair, string> = { 'en-ar': 'English → Arabic', 'fr-ar': 'French → Arabic', 'en-fr': 'English → French' };
const audit = (action: string, actor: string, time: string, note?: string): Audit => ({ action, actor, time, note });
const pairData = (proposed: string, verification: Verification, approval: Approval, evidence: string, source: string, events: Audit[]): PairData => ({ proposed, verification, approval, evidence, source, audit: events });
const conceptSeed: Concept[] = [
  { id:'HSE-0142', domain:'Emergency response', en:'Emergency shower', fr:'Douche de sécurité', ar:'دُشّ الطوارئ', definition:'A device designed to deliver a large volume of water to rinse contaminants from a person’s body in an emergency.', pairs:{
    'en-ar':pairData('دُشّ الطوارئ','Verified','Pending','“Emergency showers shall be located within 10 seconds’ travel distance of corrosive chemical handling areas.”','HSE Standard 4.2 · §7.3', [audit('Proposal added','L. Haddad','Today, 09:42','Initial translation entered'),audit('Evidence linked','M. Rahman','Yesterday','HSE Standard 4.2')]),
    'fr-ar':pairData('دُشّ السلامة','Needs review','Pending','“La douche de sécurité doit être accessible sans obstacle depuis la zone de travail.”','Guide prévention · §5.1',[audit('Proposal added','N. Benali','Today, 08:18'),audit('Review requested','A. Mansour','Yesterday','Check regional usage')]),
    'en-fr':pairData('Douche de sécurité','Verified','Approved','“Emergency showers shall be located within 10 seconds’ travel distance of corrosive chemical handling areas.”','HSE Standard 4.2 · §7.3',[audit('Approved','S. Laurent','12 Mar 2025','Approved after source review'),audit('Verified','L. Haddad','11 Mar 2025')]),
  }},
  { id:'HSE-0087',domain:'Chemical safety',en:'Safety data sheet',fr:'Fiche de données de sécurité',ar:'صحيفة بيانات السلامة',definition:'A document that communicates hazards, handling precautions, and emergency measures for a chemical product.',pairs:{
    'en-ar':pairData('صحيفة بيانات السلامة','Verified','Approved','“The safety data sheet must be available at the point of use and in the language understood by workers.”','ISO 11014 · §6.1',[audit('Approved','R. Al-Khatib','10 Mar 2025'),audit('Verified','M. Rahman','09 Mar 2025')]),
    'fr-ar':pairData('بطاقة بيانات السلامة','Unverified','Pending','“La fiche de données de sécurité accompagne chaque produit chimique dangereux.”','Code du travail · R.4412-38',[audit('Proposal added','N. Benali','Today, 10:03')]),
    'en-fr':pairData('Fiche de données de sécurité','Verified','Approved','“A safety data sheet shall be provided for each hazardous chemical.”','GHS Rev. 10 · §1.5',[audit('Approved','S. Laurent','08 Mar 2025')]),
  }},
  { id:'HSE-0204',domain:'Work at height',en:'Fall arrest system',fr:'Système d’arrêt de chute',ar:'نظام إيقاف السقوط',definition:'A personal fall protection system that stops a worker from striking a lower level after a fall.',pairs:{
    'en-ar':pairData('نظام منع السقوط','Needs review','Pending','“A personal fall arrest system shall be inspected before each use.”','OSHA 1910.140 · (c)(18)',[audit('Proposal added','M. Rahman','Yesterday','Terminology distinction flagged')]),
    'fr-ar':pairData('نظام إيقاف السقوط','Verified','Pending','“Tout système d’arrêt de chute est contrôlé avant utilisation.”','INRS ED 6110 · §4',[audit('Verified','A. Mansour','Today, 08:45')]),
    'en-fr':pairData('Système d’arrêt des chutes','Verified','Approved','“Use a personal fall arrest system when guardrails are not feasible.”','OSHA 1926.501 · (b)(1)',[audit('Approved','S. Laurent','06 Mar 2025')]),
  }},
  { id:'HSE-0119',domain:'Permit to work',en:'Confined space',fr:'Espace confiné',ar:'حيّز مغلق',definition:'An enclosed or partially enclosed space not designed for continuous occupancy, with potential hazards to entrants.',pairs:{
    'en-ar':pairData('حيّز مغلق','Verified','Pending','“No person shall enter a confined space unless a permit has been issued.”','HSE L101 · §81',[audit('Proposal added','R. Al-Khatib','08 Mar 2025'),audit('Verified','M. Rahman','09 Mar 2025')]),
    'fr-ar':pairData('حيّز محصور','Needs review','Pending','“L’accès à un espace confiné est soumis à la délivrance d’un permis.”','INRS ED 6184 · §2',[audit('Review requested','A. Mansour','07 Mar 2025','Prefer established HSE equivalent')]),
    'en-fr':pairData('Espace confiné','Verified','Approved','“A confined space entry permit is required before work begins.”','HSE L101 · §84',[audit('Approved','S. Laurent','05 Mar 2025')]),
  }},
  { id:'HSE-0271',domain:'Fire protection',en:'Hot work permit',fr:'Permis de feu',ar:'تصريح الأعمال الساخنة',definition:'A formal authorization for work involving flame, heat, or spark-producing equipment in a designated area.',pairs:{
    'en-ar':pairData('تصريح الأعمال الساخنة','Unverified','Pending','“A hot work permit is required for welding, cutting, and grinding outside designated areas.”','NFPA 51B · §5.1',[audit('Proposal added','L. Haddad','Today, 09:09')]),
    'fr-ar':pairData('إذن الأعمال الساخنة','Verified','Pending','“Un permis de feu est établi avant tout travail par point chaud.”','INRS ED 6030 · §3',[audit('Verified','N. Benali','06 Mar 2025')]),
    'en-fr':pairData('Permis de feu','Verified','Approved','“The hot work permit shall specify precautions and fire watch arrangements.”','NFPA 51B · §5.2',[audit('Approved','S. Laurent','02 Mar 2025')]),
  }},
  { id:'HSE-0316',domain:'Personal protective equipment',en:'Respiratory protective equipment',fr:'Appareil de protection respiratoire',ar:'معدات حماية الجهاز التنفسي',definition:'Equipment worn to protect the wearer from inhaling hazardous airborne substances or oxygen-deficient atmospheres.',pairs:{
    'en-ar':pairData('معدات الوقاية التنفسية','Needs review','Pending','“Respiratory protective equipment is selected following a suitable and sufficient risk assessment.”','HSE INDG 479 · p. 8',[audit('Proposal added','R. Al-Khatib','04 Mar 2025')]),
    'fr-ar':pairData('جهاز حماية الجهاز التنفسي','Verified','Approved','“L’appareil de protection respiratoire doit être adapté au risque identifié.”','INRS ED 6106 · §2',[audit('Approved','N. Benali','03 Mar 2025')]),
    'en-fr':pairData('Appareil de protection respiratoire','Verified','Pending','“Respiratory protective equipment should be used only as a last resort.”','HSE INDG 479 · p. 4',[audit('Verified','L. Haddad','Today, 07:55')]),
  }},
  { id:'HSE-0065',domain:'Incident management',en:'Near miss',fr:'Presque-accident',ar:'شبه حادث',definition:'An unplanned event that did not result in injury or damage but had the potential to do so.',pairs:{
    'en-ar':pairData('شبه حادث','Verified','Approved','“All near misses should be reported and investigated to prevent recurrence.”','ISO 45001 · §10.2',[audit('Approved','M. Rahman','01 Mar 2025')]),
    'fr-ar':pairData('حادث وشيك','Unverified','Pending','“Les presque-accidents sont signalés selon la procédure de remontée des événements.”','Guide HSE interne · §3',[audit('Proposal added','N. Benali','02 Mar 2025')]),
    'en-fr':pairData('Presque-accident','Needs review','Pending','“Near misses provide an opportunity to identify hazards before harm occurs.”','HSE HSG245 · §2',[audit('Review requested','S. Laurent','Today, 08:12','Validate hyphenation')]),
  }},
  { id:'HSE-0193',domain:'Electrical safety',en:'Lockout / tagout',fr:'Consignation',ar:'القفل ووضع بطاقة تعريف',definition:'A procedure for isolating hazardous energy and applying locks and tags before maintenance or servicing.',pairs:{
    'en-ar':pairData('القفل ووضع بطاقة تعريف','Verified','Pending','“Lockout/tagout procedures shall be used to control hazardous energy.”','OSHA 1910.147 · (a)(1)',[audit('Verified','M. Rahman','28 Feb 2025')]),
    'fr-ar':pairData('القفل ووضع بطاقة تعريف','Needs review','Pending','“La consignation comprend l’identification, la séparation et la condamnation des sources d’énergie.”','INRS ED 6109 · §2',[audit('Proposal added','A. Mansour','27 Feb 2025')]),
    'en-fr':pairData('Consignation','Verified','Approved','“Energy isolation shall be verified before work begins.”','OSHA 1910.147 · (d)(6)',[audit('Approved','S. Laurent','25 Feb 2025')]),
  }},
];

const pairLabels: Record<Pair, [string, string]> = { 'en-ar':['English','Arabic'], 'fr-ar':['French','Arabic'], 'en-fr':['English','French'] };
const csvHeaders = ['concept_id','domain','en_term','fr_term','ar_term','definition','pair','proposed_translation','verification','approval','evidence','source'];
const makeCsv = (concepts: Concept[]) => [csvHeaders.join(','), ...concepts.flatMap(c => (['en-ar','fr-ar','en-fr'] as Pair[]).map(p => [c.id,c.domain,c.en,c.fr,c.ar,c.definition,p,c.pairs[p].proposed,c.pairs[p].verification,c.pairs[p].approval,c.pairs[p].evidence,c.pairs[p].source].map(v => `"${String(v).replaceAll('"','""')}"`).join(',')))].join('\r\n');
function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let quoted = false;
  for (let i=0;i<text.length;i++) { const ch=text[i]; if (quoted) { if(ch==='"'&&text[i+1]==='"'){cell+='"';i++;} else if(ch==='"') quoted=false; else cell+=ch; } else if(ch==='"') quoted=true; else if(ch===','){row.push(cell);cell='';} else if(ch==='\n'){row.push(cell.replace(/\r$/,''));if(row.some(x=>x.trim()))rows.push(row);row=[];cell='';} else cell+=ch; }
  if(quoted) throw new Error('A quoted field is not closed. Check the CSV and try again.');
  row.push(cell.replace(/\r$/,''));if(row.some(x=>x.trim()))rows.push(row);return rows;
}
const fmtTime = () => new Intl.DateTimeFormat('en', { hour:'2-digit', minute:'2-digit' }).format(new Date());

type SavedConceptRow = {
  conceptId: string; domain: string; enTerm: string | null; frTerm: string | null; arTerm: string | null;
  definition: string | null; sourceReferences: string[] | null;
};
// Rebuild a workspace concept from a saved database row. Saved concepts always
// come back Unverified / Pending: approval is a human action and is never inferred.
const savedRowToConcept = (row: SavedConceptRow): Concept => {
  const refs = Array.isArray(row.sourceReferences) ? row.sourceReferences : [];
  const source = refs[0] ?? '';
  const evidence = refs[1] ?? '';
  const ar = row.arTerm ?? '', fr = row.frTerm ?? '';
  const events = [audit('Loaded from saved import', 'Workspace import', `Today, ${fmtTime()}`, 'Current status is Unverified / Pending. Historical workbook decisions remain separate.')];
  return {
    id: row.conceptId, domain: row.domain, en: row.enTerm ?? '', fr, ar, definition: row.definition ?? '',
    searchText: [row.conceptId, row.domain, row.enTerm, fr, ar, row.definition, ...refs].join(' | '),
    pairs: {
      'en-ar': pairData(ar, 'Unverified', 'Pending', evidence, source, events),
      'fr-ar': pairData(ar, 'Unverified', 'Pending', evidence, source, events),
      'en-fr': pairData(fr, 'Unverified', 'Pending', evidence, source, events),
    },
  };
};

function Home() {
  const [concepts,setConcepts]=useState<Concept[]>(conceptSeed);
  const [pair,setPair]=useState<Pair>('en-ar');
  const [selectedId,setSelectedId]=useState('HSE-0142');
  const [query,setQuery]=useState('');
  const [domain,setDomain]=useState('All domains');
  const [statusFilter,setStatusFilter]=useState('All states');
  const [activeSection,setActiveSection]=useState('Workspace');
  const [modal,setModal]=useState<'import'|'export'|null>(null);
  const [toast,setToast]=useState('');
  const [importError,setImportError]=useState('');
  const [importSummary,setImportSummary]=useState('');
  const [selectedFileName, setSelectedFileName] = useState('');
  const [preparedRelease, setPreparedRelease] = useState<TIMReleasePackage | null>(null);
  const [expandedReleaseSheet, setExpandedReleaseSheet] = useState<string | null>(null);
  const [selectedReleaseSheet, setSelectedReleaseSheet] = useState<string>('');
  const [savedUploads,setSavedUploads]=useState<{id:number;originalFilename:string;uploadedAt:string;totalRows:number;worksheetNames?:string[]|null}[]>([]);
  const loadSavedUploads=async()=>{
    try{
      const r=await fetch('/api/tim/imports');
      if(!r.ok)return;
      const d=await r.json();
      if(Array.isArray(d.imports))setSavedUploads([...d.imports].sort((a:any,b:any)=>b.id-a.id));
    }catch{/* API not running */}
  };
  useEffect(()=>{loadSavedUploads();},[]);
  const fileInput=useRef<HTMLInputElement>(null);
  const timer=useRef<number|undefined>(undefined);
  // Last review state known to be saved on the server, per concept.
  const savedPairs=useRef(new Map<string,Record<Pair,PairData>>());
  // Load previously imported concepts so they survive a page refresh.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch('/api/tim/concepts');
        if (response.ok) {
          const data = await response.json();
          if (!cancelled && Array.isArray(data.concepts) && data.concepts.length > 0) {
            setConcepts(previous => {
              const merged = new Map(previous.map(concept => [concept.id, concept]));
              (data.concepts as SavedConceptRow[]).forEach(row => {
                if (!merged.has(row.conceptId)) merged.set(row.conceptId, savedRowToConcept(row));
              });
              return Array.from(merged.values());
            });
          }
        }
      } catch {
        // Offline or API not running: the workspace still works for this session.
      }
      // Re-apply saved reviewer actions (verified / approved / declined + audit trail).
      try {
        const response = await fetch('/api/tim/reviews');
        if (!response.ok || cancelled) return;
        const data = await response.json();
        if (!Array.isArray(data.reviews)) return;
        const saved = new Map<string, Record<Pair, PairData>>(
          (data.reviews as { conceptId: string; pairs: Record<Pair, PairData> }[]).map(r => [r.conceptId, r.pairs]),
        );
        setConcepts(previous => previous.map(concept => {
          const pairs = saved.get(concept.id);
          if (!pairs) return concept;
          savedPairs.current.set(concept.id, pairs);
          return { ...concept, pairs };
        }));
      } catch {
        // Reviews stay at their defaults if the API is not reachable.
      }
    })();
    return () => { cancelled = true; };
  }, []);
  // Save reviewer actions: whenever a concept's pairs change after it was first seen.
  useEffect(()=>{
    concepts.forEach(c=>{
      const known=savedPairs.current.get(c.id);
      if(known===undefined){savedPairs.current.set(c.id,c.pairs);return;}
      if(known===c.pairs)return;
      savedPairs.current.set(c.id,c.pairs);
      fetch(`/api/tim/reviews/${encodeURIComponent(c.id)}`,{
        method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({pairs:c.pairs}),
      }).then(r=>{if(!r.ok)notify('Could not save this review to the database.',5000);})
        .catch(()=>notify('Could not save this review: the server is not reachable.',5000));
    });
  },[concepts]);
  const notify=(message:string,ms=3200)=>{setToast(message);window.clearTimeout(timer.current);timer.current=window.setTimeout(()=>setToast(''),ms);};
  const domains=useMemo(()=>['All domains',...Array.from(new Set(concepts.map(c=>c.domain)))],[concepts]);
  const filtered=useMemo(()=>concepts.filter(c=>{
    const q=query.trim().toLocaleLowerCase();
    const match = !q || [
  c.id,
  c.domain,
  c.en,
  c.fr,
  c.ar,
  c.definition,
  c.searchText,
  c.pairs[pair].proposed
].some(v => String(v ?? '').toLocaleLowerCase().includes(q));
    return match&&(domain==='All domains'||c.domain===domain)&&(statusFilter==='All states'||c.pairs[pair].approval===statusFilter||c.pairs[pair].verification===statusFilter);
  }),[concepts,query,domain,statusFilter,pair]);
  const selected=concepts.find(c=>c.id===selectedId) ?? filtered[0];
  const current=selected?.pairs[pair];
  const totalApproved=concepts.reduce((n,c)=>n+(c.pairs[pair].approval==='Approved'?1:0),0);
  const totalVerified=concepts.reduce((n,c)=>n+(c.pairs[pair].verification==='Verified'?1:0),0);
  const pending=concepts.length-totalApproved;
  const updateCurrent=(fn:(data:PairData)=>PairData)=>{ if(!selected)return;setConcepts(prev=>prev.map(c=>c.id===selected.id?{...c,pairs:{...c.pairs,[pair]:fn(c.pairs[pair])}}:c)); };
  const verify=(value:Verification)=>{updateCurrent(d=>({...d,verification:value,audit:[audit(value==='Verified'?'Verified':'Flagged for review','You',`Today, ${fmtTime()}`,value==='Needs review'?'Requires terminology review':'Pair-specific verification recorded'),...d.audit]}));notify(value==='Verified'?'Translation marked verified.':'Translation flagged for review.');};
  const approve=(value:Approval)=>{if(!current)return;if(value==='Approved'&&current.verification!=='Verified'){notify('Verify this translation before approval.');return;}updateCurrent(d=>({...d,approval:value,audit:[audit(value==='Approved'?'Approved':'Approval declined','You',`Today, ${fmtTime()}`),...d.audit]}));notify(value==='Approved'?'Human approval recorded.':'Approval declined.');};
  const selectConcept=(c:Concept)=>{
    setSelectedId(c.id);
    // On a phone the details sit below the list: scroll them into view.
    if(window.matchMedia('(max-width: 980px)').matches){
      window.setTimeout(()=>document.getElementById('concept-detail')?.scrollIntoView({behavior:'smooth',block:'start'}),60);
    }
  };
  const exportCsv=()=>{const blob=new Blob([makeCsv(concepts)],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='tim-terminology-workspace.csv';a.click();URL.revokeObjectURL(url);notify('CSV exported from current in-memory data.');setModal(null);};
  const parseImport=(text:string)=>{
    setImportError('');setImportSummary('');
    try {
      const rows=parseCsv(text); if(rows.length<2)throw new Error('CSV needs a header and at least one data row.');
      const headers=rows[0].map(h=>h.trim()); const missing=csvHeaders.filter(h=>!headers.includes(h));if(missing.length)throw new Error(`Missing required columns: ${missing.join(', ')}.`);
      const rowObjects=rows.slice(1).map((r,i)=>{if(r.length!==headers.length)throw new Error(`Row ${i+2} has ${r.length} fields; expected ${headers.length}.`);return Object.fromEntries(headers.map((h,j)=>[h,r[j]??'']));});
      const validPairs:Pair[]=['en-ar','fr-ar','en-fr'];const byId=new Map<string,Concept>();
      rowObjects.forEach((r,i)=>{
        if(!r.concept_id.trim()||!r.en_term.trim()||!r.fr_term.trim()||!r.ar_term.trim())throw new Error(`Row ${i+2} is missing a concept ID or language term.`);
        if(!validPairs.includes(r.pair as Pair))throw new Error(`Row ${i+2} has unsupported pair “${r.pair}”. Use en-ar, fr-ar, or en-fr.`);
        const ver=(r.verification||'Unverified') as Verification;const suppliedApproval=(r.approval||'Pending') as Approval;
        // An imported file can never perform a human approval action in this workspace.
        const appr:Approval=suppliedApproval==='Approved'?'Pending':suppliedApproval;
        if(!['Unverified','Verified','Needs review'].includes(ver))throw new Error(`Row ${i+2} has invalid verification state “${ver}”.`);
        if(!['Pending','Approved','Declined'].includes(appr))throw new Error(`Row ${i+2} has invalid approval state “${appr}”.`);
        const p=r.pair as Pair;
        const base=byId.get(r.concept_id)||concepts.find(c=>c.id===r.concept_id)||{id:r.concept_id,domain:r.domain||'Imported',en:r.en_term,fr:r.fr_term,ar:r.ar_term,definition:r.definition||'Imported concept definition.',pairs:{'en-ar':pairData('','Unverified','Pending','','',[]),'fr-ar':pairData('','Unverified','Pending','','',[]),'en-fr':pairData('','Unverified','Pending','','',[])}};
        base.domain=r.domain||base.domain;base.en=r.en_term;base.fr=r.fr_term;base.ar=r.ar_term;base.definition=r.definition||base.definition;
        base.pairs={...base.pairs,[p]:{proposed:r.proposed_translation,verification:ver,approval:appr,evidence:r.evidence,source:r.source,audit:[audit('Imported from CSV','Workspace import',`Today, ${fmtTime()}`,suppliedApproval==='Approved'?'Imported approval reset to Pending; human approval required':'In-memory only; no persistence')]}};byId.set(base.id,base);
      });
      setConcepts(prev=>{const merged=new Map(prev.map(c=>[c.id,c]));byId.forEach((c,id)=>merged.set(id,c));return Array.from(merged.values());});
      const imported=[...byId.keys()];if(imported.length)setSelectedId(imported[0]);
      setImportSummary(`Imported ${rowObjects.length} pair row${rowObjects.length===1?'':'s'} across ${byId.size} concept${byId.size===1?'':'s'}. Changes are saved to the database.`);
      if(fileInput.current)fileInput.current.value='';
    } catch(e){setImportError(e instanceof Error?e.message:'Unable to parse CSV.');}
  };
// ---- Generic termbase reader: finds the termbase sheet and columns by header names ----
const normHeader=(v:unknown)=>String(v??'').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g,' ').trim();
const FIELD_ALIASES:Record<string,string[]>={
  id:['concept id','tte id','tim id','term id','termbase id','entry id','id','concept no','concept number','code','ref'],
  en:['english term','english source term','english preferred term','english','en','source term','term'],
  fr:['french term','french preferred term','french','fr','francais'],
  ar:['arabic preferred source term','arabic term','arabic preferred term','arabic','ar'],
  definition:['english definition','concept definition scope','concept definition','definition','scope note','definition scope'],
  domain:['domain','subject field','category','topic'],
  subdomain:['subdomain','sub domain','subcategory'],
  source:['source reference','source references','source','sources','reference'],
  evidence:['authority evidence note','evidence note','authority evidence','evidence'],
};
const PLACEHOLDER=/^(pending( verification)?|n\/?a|tbd|tba|unresolved|none|null|-+|—+)$/i;
const cleanCell=(v:unknown)=>{const t=String(v??'').trim();return PLACEHOLDER.test(t)?'':t;};
type ExtractedRow={id:string;en:string;fr:string;ar:string;definition:string;domain:string;source:string;evidence:string;searchText:string};
function mapColumns(header:unknown[]):Record<string,number>{
  const heads=header.map(normHeader);
  const used=new Set<number>();
  const out:Record<string,number>={};
  for(const field of Object.keys(FIELD_ALIASES)){
    for(const alias of FIELD_ALIASES[field]){
      const idx=heads.findIndex((h,k)=>!used.has(k)&&h===alias);
      if(idx>=0){out[field]=idx;used.add(idx);break;}
    }
  }
  for(const field of ['en','fr','ar','definition','domain','source','evidence']){
    if(out[field]!==undefined)continue;
    for(const alias of FIELD_ALIASES[field]){
      if(alias.length<4)continue;
      const idx=heads.findIndex((h,k)=>!used.has(k)&&h.split(' ').includes(alias));
      if(idx>=0){out[field]=idx;used.add(idx);break;}
    }
  }
  return out;
}
function extractConceptsFromWorkbook(sheets:{sheetName:string;originalRows:unknown[][]}[],fileName:string):ExtractedRow[]{
  let best:{rows:ExtractedRow[]}|null=null;
  const prefix=fileName.replace(/\.[^.]+$/,'').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'IMPORT';
  for(const sheet of sheets){
    const rows=sheet.originalRows;
    for(let h=0;h<Math.min(rows.length-1,10);h++){
      const cols=mapColumns(rows[h]??[]);
      if(cols.en===undefined)continue;
      const get=(row:unknown[],f:string)=>cols[f]===undefined?'':cleanCell(row[cols[f]]);
      const data:ExtractedRow[]=[];
      rows.slice(h+1).forEach((row,n)=>{
        const en=get(row,'en');
        if(!en)return;
        const id=get(row,'id')||`${prefix}-${String(n+1).padStart(4,'0')}`;
        data.push({
          id,en,fr:get(row,'fr'),ar:get(row,'ar'),
          definition:get(row,'definition'),
          domain:[get(row,'domain'),get(row,'subdomain')].filter(Boolean).join(' / ')||'General',
          source:get(row,'source'),evidence:get(row,'evidence'),
          searchText:row.map(v=>String(v??'')).join(' | '),
        });
      });
      if(data.length>(best?.rows.length??0))best={rows:data};
      break;
    }
  }
  return best?.rows??[];
}

const onFile = async (file?: File) => {
  if (!file) return;

  setImportError('');
  setImportSummary('');

  try {
    const lowerName = file.name.toLowerCase();
    let csvText: string;

    if (lowerName.endsWith('.csv')) {
      csvText = await file.text();

    } else if (lowerName.endsWith('.xlsx')) {

      const result = await prepareTIMRelease(file);

      if (!result.release.validation.valid) {
        throw new Error(
          "Import blocked: fix the validation errors before saving."
        );
      }

      const formData = new FormData();
      formData.append("file", file);
      formData.append("release", JSON.stringify(result.release));

      const response = await fetch("/api/tim/imports", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const details = await response.json().catch(() => ({}));
        throw new Error(
          details.error || `Could not save TIM import to the database (server returned HTTP ${response.status}).`
        );
      }

      const saved = await response.json();
console.log("TIM UPLOAD SAVED:", saved.importBatchId);
      setPreparedRelease(result.release);

  const imported: Concept[] = extractConceptsFromWorkbook(
    result.release.workbook.sheets,
    file.name,
  ).map(row => {
    const events = [
      audit(
        'Imported from termbase file',
        'Workspace import',
        `Today, ${fmtTime()}`,
        'Current status set to Unverified / Pending. Historical workbook decisions remain separate.'
      )
    ];
    const pairs: Record<Pair, PairData> = {
      'en-ar': pairData(row.ar, 'Unverified', 'Pending', row.evidence, row.source, events),
      'fr-ar': pairData(row.ar, 'Unverified', 'Pending', row.evidence, row.source, events),
      'en-fr': pairData(row.fr, 'Unverified', 'Pending', row.evidence, row.source, events)
    };
    return {
      id: row.id,
      domain: row.domain,
      en: row.en,
      fr: row.fr,
      ar: row.ar,
      definition: row.definition,
      searchText: row.searchText,
      pairs
    };
  });

  if (imported.length === 0) {
    throw new Error('No termbase table was found. The file needs a worksheet with a column for the English term (and ideally ID, French, Arabic, definition, domain, source).');
  }
      console.log("TIM concepts request:", saved.importBatchId, imported.length);
      setImportSummary(
        `DEBUG: Sending ${imported.length} concepts to batch ${saved.importBatchId}`
      );
const conceptsResponse = await fetch(
  `/api/tim/imports/${saved.importBatchId}/concepts`,
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      concepts: imported.map((concept) => ({
        conceptId: concept.id,
        domain: concept.domain,
        en: concept.en,
        fr: concept.fr,
        ar: concept.ar,
        definition: concept.definition,
        // Positional: [source reference, evidence note]. Empty strings are kept
        // so the two can be told apart when the concepts are loaded again.
        sourceReferences: [
          concept.pairs["en-ar"].source,
          concept.pairs["en-ar"].evidence,
        ],
      })),
    }),
  }
);

if (!conceptsResponse.ok) {
  const details = await conceptsResponse.json().catch(() => ({}));
  throw new Error(
    details.error || `The workbook file was saved, but its concepts could not be saved (server returned HTTP ${conceptsResponse.status}).`
  );
}

const conceptsSaved = await conceptsResponse.json();

console.log("TIM CONCEPTS SAVE RESULT:", conceptsSaved);
      
  setConcepts(previous => {
    const merged = new Map(previous.map(concept => [concept.id, concept]));

    imported.forEach(concept => {
      const existing = merged.get(concept.id);

      merged.set(concept.id, {
        ...concept,
        pairs: existing?.pairs ?? concept.pairs
      });
    });

    return Array.from(merged.values());
  });

  setSelectedId(imported[0].id);

      const savedName = selectedFileName || file.name;
      setImportSummary(
        `${result.report}\n\nConcepts extracted: ${imported.length}\n` +
        `Database received: ${conceptsSaved.received}\n` +
        `Database inserted: ${conceptsSaved.inserted}\n` +
        `Database skipped: ${conceptsSaved.skipped}\n\n` +
        `All imported concepts are Unverified / Pending.`
      );
      // Saved: close the upload window, confirm, and refresh the saved-uploads list.
      setModal(null);
      setPreparedRelease(null);
      setSelectedFileName('');
      notify(`Saved "${savedName}": ${conceptsSaved.inserted} new concept(s), ${conceptsSaved.skipped} already saved.`,7000);
      loadSavedUploads();

  return;

    } else {
      throw new Error('Unsupported file. Choose a .csv or .xlsx file.');
    }

    parseImport(csvText);

  } catch (error) {
    setImportError(
      error instanceof Error
        ? error.message
        : 'Could not read the selected file.'
    );
  }
};
  const renderState=(d:PairData)=> <span className={`state-tag ${d.approval==='Approved'?'approved':d.verification==='Verified'?'verified':'pending'}`}>{d.approval==='Approved'?'Approved':d.verification==='Verified'?'Verified':d.verification==='Needs review'?'Needs review':'Unverified'}</span>;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark" aria-hidden="true">TIM</div><div><div className="brand-name">Terminology</div><div className="brand-sub">Assurance workspace</div></div></div>
      <div className="nav-label">Workspace</div>
      <nav aria-label="Main navigation">
        <button className={`nav-item ${activeSection==='Workspace'?'active':''}`} onClick={()=>setActiveSection('Workspace')} data-testid="nav-workspace"><Languages size={16}/> Terminology workspace <span className="nav-count">{concepts.length}</span></button>
        <button className={`nav-item ${activeSection==='Review queue'?'active':''}`} onClick={()=>{setActiveSection('Review queue');setStatusFilter('Pending');}} data-testid="nav-review"><ClipboardCheck size={16}/> Review queue <span className="nav-count">{pending}</span></button>
        <button className={`nav-item ${activeSection==='Audit trail'?'active':''}`} onClick={()=>{setActiveSection('Audit trail');document.getElementById('audit-section')?.scrollIntoView({behavior:'smooth',block:'center'});}} data-testid="nav-audit"><History size={16}/> Audit trail</button>
      </nav>
      <div className="nav-label">Reference</div>
      <button className="nav-item" onClick={()=>{setModal('import');setImportError('');setImportSummary('');}} data-testid="nav-import"><ArrowUpFromLine size={16}/> Import / export</button>
      <button className="nav-item" onClick={()=>notify('Sample-data prototype. No external standards are connected.')} data-testid="nav-about"><CircleHelp size={16}/> About this workspace</button>
      <div className="sidebar-bottom"><div style={{display:'flex',alignItems:'center',gap:7,marginBottom:5}}><span className="online-dot"/>Local prototype</div>Reviews and Excel imports are saved to the database.</div>
    </aside>
    <div className="workspace">
      <header className="topbar"><div className="crumb">Terminology assurance&nbsp; / &nbsp;<strong>{activeSection}</strong></div><div className="top-actions"><div className="top-pill"><span className="online-dot"/> Reviews: saved</div><div className="avatar-initial" aria-label="Reviewer">TM</div></div></header>
      <main className="main-content">
        <div className="page-heading fade-in"><div><div className="eyebrow">HSE language governance / 2025</div><h1 className="page-title">Terminology workspace</h1><p className="page-desc">Review safety-critical terms with their source evidence, one language pair at a time.</p></div><div className="toolbar"><button className="btn" onClick={()=>{setModal('import');setImportError('');setImportSummary('');}} data-testid="button-import"><ArrowUpFromLine size={14}/> Import file</button><button className="btn btn-primary" onClick={()=>setModal('export')} data-testid="button-export"><ArrowDownToLine size={14}/> Export data</button></div></div>
        <section className="metric-row fade-in" aria-label="Workspace summary">
          <div className="metric"><div className="metric-label">Shared concepts</div><div className="metric-value" data-testid="metric-concepts">{concepts.length}</div><div className="metric-note">Across all three language pairs</div></div>
          <div className="metric"><div className="metric-label">Verified · {pair.toUpperCase()}</div><div className="metric-value" data-testid="metric-verified">{totalVerified}<span style={{fontSize:14,color:'#929690'}}> / {concepts.length}</span></div><div className="metric-note">Human-reviewed translation</div></div>
          <div className="metric"><div className="metric-label">Approved · {pair.toUpperCase()}</div><div className="metric-value" data-testid="metric-approved">{totalApproved}<span style={{fontSize:14,color:'#929690'}}> / {concepts.length}</span></div><div className="metric-note">Explicit approval recorded</div></div>
          <div className="metric"><div className="metric-label">Awaiting decision</div><div className="metric-value" data-testid="metric-pending">{pending}</div><div className="metric-note">Proposals are never auto-approved</div></div>
        </section>
        {savedUploads.length>0&&<section className="panel" aria-label="Saved uploads" data-testid="saved-uploads" style={{marginBottom:16,padding:14}}>
          <div style={{fontWeight:600,marginBottom:8}}>Saved uploads ({savedUploads.length})</div>
          <ul style={{listStyle:'none',margin:0,padding:0,display:'grid',gap:6,fontSize:13}}>
            {savedUploads.map(u=>{const repeat=savedUploads.some(o=>o.id<u.id&&o.originalFilename===u.originalFilename);return <li key={u.id} style={{display:'grid',gap:2,paddingBottom:6,borderBottom:'1px solid rgba(0,0,0,.06)'}}><span style={{overflowWrap:'anywhere',wordBreak:'break-word'}}>✓ {u.originalFilename}{repeat&&<em style={{marginLeft:6,opacity:.65,fontSize:12}}>(re-upload, no new concepts)</em>}</span><span style={{opacity:.7,fontSize:12}}>{u.totalRows} rows · {new Date(u.uploadedAt).toLocaleString()}</span></li>;})}
          </ul>
        </section>}
        <div className="pair-tabs" role="tablist" aria-label="Translation pair">
          {(['en-ar','fr-ar','en-fr'] as Pair[]).map(p=><button role="tab" aria-selected={pair===p} className={`pair-tab ${pair===p?'active':''}`} key={p} onClick={()=>{setPair(p);setActiveSection('Workspace');setStatusFilter('All states');}} data-testid={`tab-pair-${p}`}><span className="pair-code">{p.toUpperCase()}</span>{pairNames[p]}</button>)}
        </div>
        <div className="browser-layout">
          <section className="panel" aria-label="Concept browser">
            <div className="panel-head"><div><div className="panel-title">Shared concepts</div><div className="panel-subtitle">Select a concept to review its pair workspace</div></div><span className="panel-head-right">{filtered.length} TERMS</span></div>
            <div className="filters">
              <label className="search-wrap"><Search className="search-icon" size={14}/><input className="search-input" type="search" placeholder="Search terms, IDs, definitions…" aria-label="Search terminology" value={query} onChange={e=>setQuery(e.target.value)} data-testid="input-search"/></label>
              <label><span className="sr-only">Filter by domain</span><select className="select-input" aria-label="Filter by domain" value={domain} onChange={e=>setDomain(e.target.value)} data-testid="filter-domain">{domains.map(d=><option key={d}>{d}</option>)}</select></label>
              <label><span className="sr-only">Filter by state</span><select className="select-input" aria-label="Filter by verification or approval state" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} data-testid="filter-state">{['All states','Pending','Approved','Declined','Verified','Unverified','Needs review'].map(s=><option key={s}>{s}</option>)}</select></label>
            </div>

                <div className="term-list" data-testid="list-concepts">
                  {filtered.length ? (
                    filtered.map(c => (
                      <button
                        className={`term-row ${selected?.id === c.id ? 'selected' : ''}`}
                        key={c.id}
                        onClick={() => selectConcept(c)}
                        aria-pressed={selected?.id === c.id}
                        data-testid={`row-concept-${c.id}`}
                      >
                        <span className="term-id">{c.id.replace('HSE-', '')}</span>
                        <span className="term-main">
                          <span className="term-en">{c.en}</span>
                          <span className="term-secondary">{c.fr} · {c.ar}</span>
                          <span className="term-meta">
                            <span className="domain-tag">{c.domain}</span>
                            {renderState(c.pairs[pair])}
                          </span>
                        </span>
                        <ChevronRight size={15} className="chevron" />
                      </button>
                    ))
                  ) : (
                    <div className="empty-state" data-testid="empty-results">
                      <div className="empty-state-icon"><Filter size={18} /></div>
                      <div className="empty-state-title">No matching concepts</div>
                      <p>Try another term or clear one of the filters.</p>
                      <button
                        className="btn btn-small"
                        style={{ marginTop: 12 }}
                        onClick={() => {
                          setQuery("");
                          setDomain("All domains");
                          setStatusFilter("All states");
                        }}
                      >
                        Clear filters
                      </button>
                    </div>
                  )}
                </div>
              </section>

              {selected && current ? (
                <article className="panel" id="concept-detail" style={{scrollMarginTop:12}} aria-label="Selected concept workspace">
                <div className="language-grid">
                  <div className="language-card">
                    <div className="lang-code">EN · SOURCE TERM</div>
                    <div className="lang-term">{selected.en}</div>
                  </div>
                  <div className="language-card">
                    <div className="lang-code">FR · SOURCE TERM</div>
                    <div className="lang-term">{selected.fr}</div>
                  </div>
                  <div className="language-card">
                    <div className="lang-code">AR · SOURCE TERM</div>
                    <div className="lang-term lang-ar" lang="ar">{selected.ar}</div>
                  </div>
                </div>
                <div className="section-head">
                  <div>
                    <div className="section-title">{pairNames[pair]} workspace</div>
                    <div className="panel-subtitle">Pair-specific verification and approval</div>
                  </div>
                  <div className="workspace-status">{renderState(current)}</div>
                </div>
              <div className="translation-box"><div className="translation-top"><span className="translation-label">Proposed translation · {pairLabels[pair][1]}</span><span className="proposed-label">Proposal</span></div><div className="translation-value" lang={pair.endsWith('ar')?'ar':undefined} dir={pair.endsWith('ar')?'rtl':undefined} data-testid="text-proposed-translation">{current.proposed||'No proposal supplied'}</div><div className="translation-note">Suggestion only. This term is not approved until a reviewer explicitly approves it.</div></div>
              <div className="verification-actions">
                <button className={`btn btn-small ${current.verification==='Verified'?'btn-primary':''}`} onClick={()=>verify('Verified')} data-testid="button-verify"><Check size={13}/> Mark verified</button>
                <button className={`btn btn-small ${current.verification==='Needs review'?'btn-danger':''}`} onClick={()=>verify('Needs review')} data-testid="button-flag"><Info size={13}/> Needs review</button>
                <button className="btn btn-small" onClick={()=>verify('Unverified')} data-testid="button-reset-verification">Reset verification</button>
                <span style={{marginLeft:'auto'}}/>
                <button className="btn btn-small btn-primary" disabled={current.approval==='Approved'||current.verification!=='Verified'} onClick={()=>approve('Approved')} title={current.verification!=='Verified'?'Mark verified before approval':''} data-testid="button-approve"><CheckCheck size={13}/> {current.approval==='Approved'?'Approved':'Approve'}</button>
                {current.approval!=='Pending'&&<button className="btn btn-small" onClick={()=>approve('Pending')} data-testid="button-reopen-approval">Reopen</button>}
                {current.approval==='Pending'&&<button className="btn btn-small btn-danger" onClick={()=>approve('Declined')} data-testid="button-decline">Decline</button>}
              </div>
              <div className="action-separator"/>
              <div className="section-head"><div className="section-title">Source evidence</div><span className="panel-head-right">{current.source||'SOURCE NOT PROVIDED'}</span></div>
              <blockquote className="evidence" data-testid="text-evidence"><div className="evidence-label">Reference excerpt</div><div className="evidence-quote">{current.evidence||'No evidence excerpt supplied for this pair.'}</div><div className="evidence-source">{current.source||'Source reference not supplied'}</div></blockquote>
              <div className="action-separator"/>
              <div className="section-head" id="audit-section"><div><div className="section-title">Pair audit history</div><div className="panel-subtitle">Changes for {pair.toUpperCase()} only</div></div><Activity size={15} color="#8e9a90"/></div>
              <div className="audit-list" data-testid="list-audit">{current.audit.length?current.audit.map((e,i)=><div className="audit-item" key={`${e.action}-${e.time}-${i}`} data-testid={`audit-event-${selected.id}-${pair}-${i}`}><div className="audit-mark"><History size={11}/></div><div className="audit-copy"><strong>{e.action}</strong> · {e.actor}{e.note&&<div>{e.note}</div>}</div><span className="audit-time">{e.time}</span></div>):<div className="audit-item"><div className="audit-copy">No events recorded yet for this pair.</div></div>}</div>
            </article>) : (<div className="panel empty-state"><div className="empty-state-icon"><FileText size={18}/></div><div className="empty-state-title">Choose a concept</div><p>Select a term from the list to inspect translations, evidence, and pair history.</p></div>)}
        </div>
        <div className="notice" data-testid="notice-session"><Info size={15} style={{flex:'0 0 auto',marginTop:1}}/><span><strong>Prototype workspace.</strong> Excel workbook imports are saved to the database and reload after a refresh. Reviewer actions (verify, approve, decline) and their audit trail are saved to the database and reload after a refresh. The built-in sample records are examples only. Proposed translations are not approved automatically; approvals require a verified state and an explicit reviewer action.</span></div>
      </main>
    </div>
    {modal&&<div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(null);}}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" data-testid="dialog-csv">
      <div className="modal-head"><div><div className="eyebrow">Data tools</div><h2 className="modal-title" id="modal-title">{modal==='import'?'Import terminology file':'Export terminology data'}</h2><div className="panel-subtitle">{modal==='import'?'Excel workbooks and reviewer actions are saved to the database. CSV rows are merged into the workspace.':'The export reflects the concepts currently shown in this workspace.'}</div></div><button className="btn btn-small" aria-label="Close dialog" onClick={()=>setModal(null)} data-testid="button-close-dialog"><X size={15}/></button></div>
      {modal==='import'?<><div className="modal-body">
      <div className="file-drop" onDragOver={e => e.preventDefault()} onDrop={e => {
        e.preventDefault();
        onFile(e.dataTransfer.files[0]);
      }}>
        <ArrowUpFromLine size={20} style={{ margin: '0 auto 8px' }} />

        <div style={{ fontWeight: 700, color: '#53635d', fontSize: 12 }}>
          Choose a CSV or Excel workbook (.xlsx)
        </div>

        <div style={{ fontSize: 10, marginTop: 4 }}>
          Excel workbooks are saved to the database. CSV rows are merged into the workspace and their reviews saved.
        </div>

        <input
          ref={fileInput}
          type="file"
          accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          aria-label="Choose CSV or Excel file"
          onChange={e => {
  const file = e.target.files?.[0];
  setSelectedFileName(file?.name ?? '');
  onFile(file);
}}
          data-testid="input-csv-file"
        />

        <button
          className="btn btn-small"
          style={{ marginTop: 12 }}
          onClick={() => fileInput.current?.showPicker()}
          data-testid="button-choose-file"
        >
          Browse files
          </button>
          </div>
{selectedFileName && (
  <div
    style={{
      marginTop: 12,
      padding: 12,
      border: '1px solid #b8d8c2',
      borderRadius: 8,
      background: '#f0f8f2',
      display: 'flex',
      alignItems: 'center',
      gap: 10
    }}
  >
    <span style={{ fontSize: 22 }}>📊</span>
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ fontWeight: 700, fontSize: 12 }}>
        File selected
      </div>
      <div style={{ fontSize: 11, overflowWrap: 'anywhere' }}>
        {selectedFileName}
      </div>
    </div>
    <span style={{ color: '#287344', fontSize: 11, fontWeight: 700 }}>
      ✓ Received
    </span>
  </div>
)}
          {importError && (
            <div role="alert" style={{ marginTop: 10, color: '#a33', fontSize: 12 }}>
              {importError}
            </div>
          )}

          {importSummary && (
            <div role="status" style={{ marginTop: 10, color: '#356b52', fontSize: 12 }}>
              {importSummary}
            </div>
          )}
        {preparedRelease && (
          <div style={{ marginTop: 14, padding: 14, border: '1px solid #cbd8ce', borderRadius: 7 }}>
            <div style={{ fontWeight: 700, fontSize: 13, color: '#356b52' }}>
              Prepared Release Review
            </div>


                                 <div style={{ fontSize: 11, marginTop: 8, marginBottom: 14 }}>
                                   <div><strong>File:</strong> {preparedRelease.workbook.fileName}</div>
                                   <div><strong>Version:</strong> {preparedRelease.releaseVersion}</div>
                                   <div><strong>Status:</strong> {preparedRelease.releaseStatus}</div>
                                   <div><strong>Worksheets:</strong> {preparedRelease.workbook.sheetCount}</div>
                                   <div><strong>Data rows:</strong> {preparedRelease.validation.totalRows}</div>
                                   <div><strong>Errors:</strong> {preparedRelease.validation.errors}</div>
                                   <div><strong>Warnings:</strong> {preparedRelease.validation.warnings}</div>
                                 </div>

                                 <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 8 }}>
                                   Worksheet summaries
                                 </div>
                                 <select
                                   value={selectedReleaseSheet || preparedRelease.workbook.sheets[0]?.sheetName || ''}
                                   onChange={event => {
                                     setSelectedReleaseSheet(event.target.value);
                                     setExpandedReleaseSheet(event.target.value);
                                   }}
                                   style={{
                                     width: '100%',
                                     padding: 10,
                                     marginBottom: 12,
                                     border: '1px solid #cbd8ce',
                                     borderRadius: 6,
                                     fontSize: 12
                                   }}
                                 >
                                   {preparedRelease.workbook.sheets.map(sheet => (
                                     <option key={sheet.sheetName} value={sheet.sheetName}>
                                       {sheet.sheetName} ({sheet.rowCount} rows)
                                     </option>
                                   ))}
                                 </select>
                                 {preparedRelease.workbook.sheets
                       .filter(sheet =>
                         sheet.sheetName === (
                           selectedReleaseSheet || preparedRelease.workbook.sheets[0]?.sheetName
                         )
                       )
                       .map(sheet => (

                                   <div
                                     key={sheet.sheetName}
                                     style={{ borderTop: '1px solid #dce3dc', padding: '10px 0' }}
                                   >
                                     <div style={{ fontSize: 12, fontWeight: 600 }}>
                                       {sheet.sheetName}
                                     </div>

                                     <div style={{ fontSize: 10, color: '#777', marginTop: 3 }}>
                                       {sheet.rowCount} data rows · {sheet.originalHeaders.length} columns
                                     </div>

                                     <button
                                       className="btn btn-small"
                                       style={{ marginTop: 7 }}
                                       onClick={() =>
                                         setExpandedReleaseSheet(
                                           expandedReleaseSheet === sheet.sheetName
                                             ? null
                                             : sheet.sheetName
                                         )
                                       }
                                     >
                                       {expandedReleaseSheet === sheet.sheetName
                                         ? 'Collapse rows'
                                         : 'Expand rows'}
                                     </button>

                                     {expandedReleaseSheet === sheet.sheetName && (
                                       <div style={{ overflowX: 'auto', marginTop: 10 }}>
                                         <table style={{ borderCollapse: 'collapse', fontSize: 10, minWidth: '100%' }}>
                                           <thead>
                                             <tr>
                                               {sheet.originalHeaders.map((header, index) => (
                                                 <th
                                                   key={index}
                                                   style={{
                                                     border: '1px solid #dce3dc',
                                                     padding: 7,
                                                     textAlign: 'left',
                                                     background: '#f0f2eb'
                                                   }}
                                                 >
                                                   {String(header ?? '')}
                                                 </th>
                                               ))}
                                             </tr>
                                           </thead>
                                           <tbody>
                                             {sheet.originalRows.slice(1).map((row, rowIndex) => (
                                               <tr key={rowIndex}>
                                                 {row.map((cell, cellIndex) => (
                                                   <td
                                                     key={cellIndex}
                                                     style={{
                                                       border: '1px solid #dce3dc',
                                                       padding: 7,
                                                       verticalAlign: 'top'
                                                     }}
                                                   >
                                                     {cell instanceof Date
                                                       ? cell.toLocaleString()
                                                       : String(cell ?? '')}
                                                   </td>
                                                 ))}
                                               </tr>
                                             ))}
                                           </tbody>
                                         </table>
                                       </div>
                                     )}
                                   </div>
                                 ))}
                               </div>
                             )}
                             </div></>:<>
                             <div className="modal-body"><div style={{display:'flex',gap:12,alignItems:'flex-start',padding:14,background:'#f0f2eb',borderRadius:7}}><FileText size={19} color="#55806e"/><div><div style={{fontSize:12,fontWeight:700,color:'#394d4c'}}>Export all concepts and all three pair workspaces</div><div style={{fontSize:10,color:'#828980',lineHeight:1.6,marginTop:4}}>Downloads a CSV with {concepts.length*3} pair rows, including proposed translations, source evidence, verification, and approval states. Exported file reflects the concepts currently shown, including saved imports.</div></div></div><pre className="code-sample">{csvHeaders.join(',')}{'\n'}… {concepts.length*3} rows</pre><div style={{fontSize:10,color:'#858b84'}}>Export does not persist or upload your data.</div></div><div className="modal-foot"><span style={{fontSize:10,color:'#858b84'}}>CSV · UTF-8</span><div style={{display:'flex',gap:8}}><button className="btn btn-small" onClick={()=>setModal(null)}>Cancel</button><button className="btn btn-primary btn-small" onClick={exportCsv} data-testid="button-download-csv"><ArrowDownToLine size={13}/> Download CSV</button></div></div></>}
                         </section></div>}
                         {toast&&<div className="toast-message" role="status" data-testid="status-toast">{toast}</div>}
                       </div>;
                     }

                     const queryClient = new QueryClient();
                     function Router() {
                       return <Switch><Route path="/" component={Home}/><Route component={NotFound}/></Switch>;
                     }
                     function RoutedErrorBoundary({children}:{children:ReactNode}) { const [location]=useLocation();return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>; }
                     function App() {
                       return <QueryClientProvider client={queryClient}><TooltipProvider><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/,'')}><RoutedErrorBoundary><Router/></RoutedErrorBoundary></WouterRouter><Toaster/></TooltipProvider></QueryClientProvider>;
                     }
                     export default App;
