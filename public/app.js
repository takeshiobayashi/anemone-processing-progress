"use strict";
const data = JSON.parse(document.getElementById("progress-data").textContent);
const flags = {corrected_batch_id:"Sample-set ID corrected from checked evidence",malformed_group_code:"Check joined or malformed group codes",repeated_group_code:"Repeated group code",overview_sample_set_missing_detail:"Listed in run overview; absent from sample-set details",detail_sample_set_missing_overview:"Listed in sample-set details; absent from run overview",sampling_group_from_matched_record:"Site group shown from matched sampling records; catalogue Groups are unchanged"};
const countFields = new Set(["delivered_samples","missing_name_codes"]);
function lookup(mapping,key){return Object.prototype.hasOwnProperty.call(mapping,key)?mapping[key]:String(key);}
const fileColumns = [["files_demux_samples","S.dmx"],["files_filtered_samples","S.filt"],["files_demux_controls","C.dmx"],["files_filtered_controls","C.filt"]];
const hasFileCounts = Boolean(data.file_observations || data.run_file_observations);
const columns = {
 runs:[
  ["run_id","Run"],["sample_set","Set"],
  ["indexed_samples","S.idx"],["files_demux_samples","S.dmx"],["files_filtered_samples","S.filt"],
  ["indexed_controls","C.idx"],["files_demux_controls","C.dmx"],["files_filtered_controls","C.filt"],
  ["group_codes","Groups"]
 ],
 localities:[
  ["group_codes","Groups"],["run_id","Run"],["delivered_samples","Listed"],
  ...(hasFileCounts ? fileColumns.slice(0,2) : []),
  ["sample_set","Set"],["delivery_id","Delivery"],["marker","Marker"],["missing_name_codes","No code"]
 ]
};
const columnMeanings = {
 run_id:"Sequencing-run ID", sample_set:"Sample-set ID", group_codes:"Three-letter groups",
 delivery_id:"Delivery batch", marker:"Assay marker",
 delivered_samples:"Sample libraries matched to the delivery and sampling records",
 missing_name_codes:"Sample-library names without a recognized group code"
};
const setInventory = Array.isArray(data.sample_set_file_observations);
const setKey = value => JSON.stringify([value.run_id,value.sample_set]);
const indexedSets = new Map((data.sample_set_file_observations || []).map(row => [setKey(row),row]));
const setsByRun = new Map();
for (const sampleSet of data.sample_sets) {
 if (!setsByRun.has(sampleSet.run_id)) setsByRun.set(sampleSet.run_id, []);
 setsByRun.get(sampleSet.run_id).push(sampleSet);
}
const deliveriesBySet = new Map();
for (const delivery of data.deliveries) {
 const key = setKey(delivery);
 if (!deliveriesBySet.has(key)) deliveriesBySet.set(key, []);
 deliveriesBySet.get(key).push(delivery);
}
const fileTimes = [...(data.file_observations || []), ...(data.run_file_observations || [])].map(row => row.checked_at);
if (setInventory) {
 columns.localities = columns.localities.map(([key,label]) => key==="group_codes" ? [key,"Site group"] : [key,label]);
}
for(const [key] of fileColumns){countFields.add(key);columnMeanings[key]=(key.endsWith("controls")?"Control":"Sample")+" libraries with files present at nonzero byte size: "+(key.includes("demux")?"forward and reverse demultiplexed files":"filtered files")+"; verified MiFish run, sample-set or delivery scope, fixed filenames; 0 means none found there";}
for (const role of ["samples","controls"]) {
 const indexField = "indexed_" + role;
 countFields.add(indexField);
 columnMeanings[indexField] = "Libraries indexed as " + role + " in the complete MiFish set";
}
function viewRow(view,original,number){
 const row={...original};
 if(view==="localities"&&row.verified_site_group)row.group_codes=[row.verified_site_group];
 if (view === "sample_sets" && setInventory) {
  const inventory = indexedSets.get(setKey(row));
  for (const field of ["indexed_samples","indexed_controls", ...fileColumns.map(([key])=>key)])
   row[field] = inventory ? inventory[field] : null;
  return row;
 }
 if (!data.file_observations) return row;
 let observed = data.file_observations.filter(record =>
  record.run_id === row.run_id && record.sample_set === row.sample_set &&
  (view === "sample_sets" || (record.delivery_id === row.delivery_id && record.marker === row.marker)));
 if (view === "sample_sets") {
  const deliveries = deliveriesBySet.get(setKey(row)) || [];
  const observedKeys = new Set(observed.map(record => JSON.stringify([record.delivery_id, record.marker])));
  if (!deliveries.length || deliveries.length !== observed.length ||
      !deliveries.every(record => observedKeys.has(JSON.stringify([record.delivery_id, record.marker])))) observed = [];
 }
 for(const [field] of fileColumns){const stage=field.includes("demux")?"demux":"filtered",controls=field.endsWith("controls");if(view==="localities"){const matches=observed.flatMap(r=>r.locality_counts).filter(r=>r.row_number===number);row[field]=matches.length&&!controls?matches.reduce((n,r)=>n+r[stage],0):null;}else row[field]=observed.length?observed.reduce((n,r)=>n+r[controls?"control_files":"sample_files"][stage],0):null;}
 return row;
}
const names = {runs:"Runs",localities:"Samples by site group"};
const downloads = {runs:"sample_sets.csv",localities:"localities.csv"};
let current = "localities";
function node(tag,text){const el=document.createElement(tag);el.textContent=text;return el;}
function display(key,value) {
 if (value == null || value === "") return countFields.has(key) ? "?" : "—";
 if (Array.isArray(value)) return value.length ? value.join(" / ") : "—";
 return String(value);
}
function time(value){return new Date(value).toLocaleString("en-GB",{timeZone:"Asia/Tokyo",year:"numeric",month:"short",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false})+" JST";}
document.getElementById("timestamps").textContent="Meta: "+time(data.data_cutoff)+(fileTimes.length?" · Files: "+time(fileTimes.reduce((a,b)=>Date.parse(a)>Date.parse(b)?a:b)):"")+" · Page: "+time(data.generated_at);
function ageDays(value){return Math.max(0,Math.floor((Date.now()-Date.parse(value))/86400000));}
const age=ageDays(data.data_cutoff);
document.getElementById("freshness").textContent="Auto: pending · Meta age: "+age+" d"+(fileTimes.length?" · File age: "+Math.max(...fileTimes.map(ageDays))+" d":"");
for(const run of data.runs){const o=node("option",run.run_id);o.value=run.run_id;document.getElementById("run").append(o);}
const siteGroups = row => row.verified_site_group ? [row.verified_site_group] : row.group_codes;
const codes=[...new Set([...data.sample_sets.flatMap(row=>row.group_codes),...data.localities.flatMap(siteGroups)])].sort();
for(const code of codes){const o=node("option",code);o.value=code;document.getElementById("group").append(o);}
const linkedGroup = globalThis.location && new URLSearchParams(globalThis.location.search).get("group");
if (linkedGroup && codes.includes(linkedGroup)) {
 document.getElementById("group").value = linkedGroup;
}
document.getElementById("issue-count").textContent="("+data.issues.length+")";
for(const issue of data.issues)document.getElementById("issues").append(node("li",issue.run_id+" / "+issue.sample_set+": "+lookup(flags,issue.kind)));
const collator = new Intl.Collator("en", {numeric: true, sensitivity: "base"});
const mainSort = {
 runs: {key: "run_id", descending: true},
 localities: {key: "run_id", descending: true}
};

function sortValue(row, key) {
 const value = row[key];
 if (value == null || value === "" || (Array.isArray(value) && !value.length)) return null;
 return typeof value === "number" ? value : display(key, value);
}

function fillTable(head, body, fields, rows, sort) {
 const entries = rows.map(row => ({row, element: cells(row,fields)}));
 const header = document.createElement("tr");
 const controls = [];
 function applyOrder() {
  for (const {key, th, arrow} of controls) {
   if (key === sort.key) {
    th.setAttribute("aria-sort", sort.descending ? "descending" : "ascending");
    arrow.textContent = sort.descending ? "▼" : "▲";
   } else {
    th.removeAttribute("aria-sort");
    arrow.textContent = "↕";
   }
  }
  const ordered = entries.slice();
  if (sort.key) {
   ordered.sort((a, b) => {
    const left = sortValue(a.row, sort.key), right = sortValue(b.row, sort.key);
    if (left === null || right === null) return Number(left === null) - Number(right === null);
    const comparison = typeof left === "number" && typeof right === "number"
     ? left - right : collator.compare(left, right);
    return sort.descending ? -comparison : comparison;
   });
  }
  body.replaceChildren(...ordered.map(entry => entry.element));
 }
 for (const [key, label] of fields) {
  const th = document.createElement("th");
  th.scope = "col";
  th.title = fields === columns.localities && key === "delivered_samples"
   ? "Sample libraries listed in the delivery and sampling records for this site and marker. Controls are excluded."
   : columnMeanings[key] || label;
  const button = node("button", label);
  button.type = "button";
  button.classList.add("sort-heading");
  button.setAttribute("aria-label", "Sort by " + label);
  const arrow = node("span", "");
  arrow.classList.add("sort-indicator");
  arrow.setAttribute("aria-hidden", "true");
  button.append(arrow);
  button.addEventListener("click", () => {
   sort.descending = sort.key === key && !sort.descending;
   sort.key = key;
   applyOrder();
  });
  th.append(button);
  header.append(th);
  controls.push({key, th, arrow});
 }
 head.replaceChildren(header);
 applyOrder();
}
function cells(row, fields) {
 const tr = document.createElement("tr");
 for (const [key] of fields) {
  const value = row[key];
  const td = node("td",display(key,value));
  if (countFields.has(key)) {
   td.classList.add("numeric");
   if (value===null||value===undefined) td.title = "Count unknown; not zero";
  }
  if (value===null||value===undefined||value===""||value==="unverified") td.classList.add("unknown");
  if (key==="group_codes") td.classList.add("codes");
  tr.append(td);
 }
 return tr;
}
// Include overview-only sets, detail-only sets and newly received runs without a set ID.
function runSetRows() {
 const rows = [];
 for (const run of data.runs) {
  const details = new Map((setsByRun.get(run.run_id) || []).map(set => [set.sample_set, set]));
  const ids = new Set([...run.sample_sets, ...details.keys()]);
  if (!ids.size) ids.add(null);
  for (const id of ids) {
   const record = details.get(id) || {run_id: run.run_id, sample_set: id, group_codes: []};
   rows.push(viewRow("sample_sets", record));
  }
 }
 return rows;
}
const siteGroupsBySet = new Map();
for (const site of data.localities) {
 const key = setKey(site);
 if (!siteGroupsBySet.has(key)) siteGroupsBySet.set(key, new Set());
 for (const code of siteGroups(site)) siteGroupsBySet.get(key).add(code);
}
const runsBySet = runSetRows();
function render(){
 const run=document.getElementById("run").value,group=document.getElementById("group").value,query=document.getElementById("search").value.trim().toLowerCase();
 const allRows = current === "runs" ? runsBySet : data.localities.map((row,index)=>viewRow("localities",row,index+1));
 const rows=allRows.filter(r=>{
  const key = setKey(r);
  const groups = r.group_codes || [];
  const matchesGroup = !group || groups.includes(group) ||
   (current === "runs" && siteGroupsBySet.get(key)?.has(group));
  const deliveries = current === "runs" ? (deliveriesBySet.get(key) || []).map(d=>d.delivery_id).join(" ") : "";
  const visible = columns[current].map(([field]) => display(field,r[field])).join(" ");
  const extra = current === "runs" ? deliveries : Object.values(r).join(" ");
  const searchable = visible + " " + extra;
  return (!run||r.run_id===run)&&matchesGroup&&(!query||searchable.toLowerCase().includes(query));
 });
 const head=document.getElementById("table-head"),body=document.getElementById("table-body");
 fillTable(head, body, columns[current], rows, mainSort[current]);
 document.getElementById("view-title").textContent=names[current];document.getElementById("row-count").textContent=rows.length+" of "+allRows.length+" rows";
 document.getElementById("download").href=downloads[current]||"progress.json";
 document.getElementById("download").textContent=current==="runs" ? "Download set CSV" : "Download CSV";
 document.getElementById("empty").hidden=rows.length!==0;
 document.getElementById("run-set-help").hidden=current!=="runs";
 document.querySelectorAll("[data-view]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.view===current)));
}
document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>{current=b.dataset.view;render();}));
for(const id of ["run","group","search"])document.getElementById(id).addEventListener("input",render);
render();
