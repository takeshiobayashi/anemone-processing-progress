"use strict";
const data = JSON.parse(document.getElementById("progress-data").textContent);
const labels = {unverified:"NV",running:"RUN",complete:"OK",input_preparation:"Input preparation",technical_complete:"Technical processing complete",pending:"Pending",partial:"PART",failed:"FAIL",matched:"MATCH",listed_deliveries_matched:"SEL"};
Object.assign(labels, {
 whole_set_complete: "Whole MiFish set · all results",
 whole_set_missing: "Whole MiFish set · results missing",
 selected_complete: "MiFish deliveries only · all results",
 selected_missing: "MiFish deliveries only · results missing"
});
const stateMeanings = {unverified:"Not verified",running:"Running, supported by execution records",complete:"All expected results verified in records; not species-identification accuracy",input_preparation:"Inputs are being prepared for analysis",technical_complete:"Technical processing and internal handoff verified",pending:"Scientific quality review pending",partial:"Some expected results missing in records",failed:"Job failed in records",matched:"Metadata matched",listed_deliveries_matched:"Only listed deliveries matched"};
Object.assign(stateMeanings, {
 whole_set_complete: "Every expected sample and control in the verified MiFish set has a result.",
 whole_set_missing: "The entire MiFish set was checked. At least one expected sample or control has no result.",
 selected_complete: "Every sample and control in the checked MiFish deliveries has a result. Coverage of the entire set has not been established.",
 selected_missing: "At least one sample or control in the checked MiFish deliveries has no result. Coverage of the entire set has not been established."
});
const flags = {corrected_batch_id:"Sample-set ID corrected from checked evidence",malformed_group_code:"Check joined or malformed group codes",repeated_group_code:"Repeated group code",overview_sample_set_missing_detail:"Listed in run overview; absent from sample-set details",detail_sample_set_missing_overview:"Listed in sample-set details; absent from run overview",sampling_group_from_matched_record:"Site group shown from matched sampling records; catalogue Groups are unchanged"};
const stateFields = new Set(["processing_state","metadata_match","db_registration","scientific_release"]);
const countFields = new Set(["delivered_samples","delivered_controls","processed_samples","processed_controls","missing_samples","missing_controls"]);
function lookup(mapping,key){return Object.prototype.hasOwnProperty.call(mapping,key)?mapping[key]:String(key);}
const fileColumns = [["files_demux_samples","S.dmx"],["files_filtered_samples","S.filt"],["files_demux_controls","C.dmx"],["files_filtered_controls","C.filt"]];
const hasFileCounts = Boolean(data.file_observations || data.run_file_observations);
const columns = {
 runs:[["run_id","Run"],["sample_sets","Sets"],["processing_state","State"],["db_registration","DB"],["scientific_release","Release"]],
 sample_sets:[
  ["run_id","Run"],["sample_set","Set"],["sample_results","Sample results"],["control_results","Control results"],
  ["processing_state","State"],
  ["indexed_samples","S.idx"],["files_demux_samples","S.dmx"],["files_filtered_samples","S.filt"],
  ["indexed_controls","C.idx"],["files_demux_controls","C.dmx"],["files_filtered_controls","C.filt"],
  ["group_codes","Groups"],["flags","Notes"]
 ],
 localities:[
  ["group_codes","Groups"],["run_id","Run"],["delivered_samples","Samp."],["processed_samples","Done"],
  ...(hasFileCounts ? fileColumns.slice(0,2) : []),
  ["sample_set","Set"],["delivery_id","Delivery"],["marker","Marker"],["missing_name_codes","No code"]
 ],
 deliveries:[["run_id","Run"],["sample_set","Set"],["delivery_id","Delivery"],["marker","Marker"],["delivered_samples","Samp."],["processed_samples","Done"],["missing_samples","Miss."],["delivered_controls","Ctrl."],["processed_controls","C.done"],["missing_controls","C.miss"],["processing_state","State"]]
};
const columnMeanings = {run_id:"Sequencing-run ID",sample_sets:"Associated sample sets",sample_set:"Sample-set ID",group_codes:"Three-letter groups; not necessarily individual sites",delivery_id:"Selected delivery batch",marker:"Assay marker",delivered_samples:"Sample libraries in matched deliveries, per marker",delivered_controls:"Control libraries in matched deliveries, per marker",processed_samples:"Sample-library results verified by execution records",missing_samples:"Expected sample-library results missing after finalized processing",processed_controls:"Control-library results verified by execution records",missing_controls:"Expected control-library results missing after finalized processing",processing_state:"Status for the scope of this view",db_registration:"ANEMONE DB registration",scientific_release:"Scientific dataset release",flags:"Source consistency notes",missing_name_codes:"Sample-library names without a recognized group code"};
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
const finalizedStates = new Set(["complete", "partial", "failed"]);
const runInventory = Array.isArray(data.run_file_observations);
const runFileRecords = new Map((data.run_file_observations || []).map(row => [row.run_id, row]));
const fileTimes = [...(data.file_observations || []), ...(data.run_file_observations || [])].map(row => row.checked_at);
if (setInventory) {
 columns.localities = columns.localities.map(([key,label]) => key==="group_codes" ? [key,"Site group"] : [key,label]);
 columns.deliveries.splice(5,0,["breakdown_samples","In breakdown"]);
 columns.deliveries.push(["result_checked_at","Results checked"]);
 countFields.add("breakdown_samples");
 columnMeanings.breakdown_samples = "Sample libraries represented in the sampling-site breakdown";
 columnMeanings.result_checked_at = "Separate verification time for the finalized result roster";
}
if (hasFileCounts) {
 columns.runs.push(...fileColumns);
 columns.deliveries.push(...fileColumns);
}
for(const [key] of fileColumns){countFields.add(key);columnMeanings[key]=(key.endsWith("controls")?"Control":"Sample")+" libraries with files present at nonzero byte size: "+(key.includes("demux")?"forward and reverse demultiplexed files":"filtered files")+"; verified MiFish run, sample-set or delivery scope, fixed filenames; 0 means none found there";}
for (const role of ["samples","controls"]) {
 const indexField = "indexed_" + role;
 const resultField = role === "samples" ? "sample_results" : "control_results";
 countFields.add(indexField);
 countFields.add(resultField);
 columnMeanings[indexField] = "Libraries indexed as " + role + " in the complete MiFish set";
 columnMeanings[resultField] = "Verified final results / expected " + role + " in the MiFish scope shown in State";
}
function setResults(row, inventory, role) {
 const done = "processed_" + role;
 const missing = "missing_" + role;
 if (row.processing_state === "whole_set_complete" || row.processing_state === "whole_set_missing") {
  return row[done] + " / " + (row[done] + row[missing]);
 }
 if (row.processing_state === "selected_complete" || row.processing_state === "selected_missing") {
  const checked = (deliveriesBySet.get(setKey(row)) || [])
   .filter(d => d.marker === "MiFish" && finalizedStates.has(d.processing_state));
  if (!checked.length) return null;
  const have = checked.reduce((sum, d) => sum + d[done], 0);
  const expected = checked.reduce((sum, d) => sum + d["delivered_" + role], 0);
  return have + " / " + expected;
 }
 return inventory ? "? / " + inventory["indexed_" + role] : null;
}
function viewRow(view,original,number){
 const row={...original};
 if(view==="localities"&&row.verified_site_group)row.group_codes=[row.verified_site_group];
 if (view === "sample_sets") {
  const inventory = indexedSets.get(setKey(row));
  row.sample_results = setResults(row, inventory, "samples");
  row.control_results = setResults(row, inventory, "controls");
 }
 if (view === "sample_sets" && setInventory) {
  const inventory = indexedSets.get(setKey(row));
  for (const field of ["indexed_samples","indexed_controls", ...fileColumns.map(([key])=>key)])
   row[field] = inventory ? inventory[field] : null;
  return row;
 }
 if (view === "runs" && runInventory) {
  const inventory = runFileRecords.get(row.run_id);
  for (const [field] of fileColumns) row[field] = inventory ? inventory[field] : null;
  return row;
 }
 if(!data.file_observations)return row;
 let observed=data.file_observations.filter(r=>r.run_id===row.run_id&&(view==="runs"||r.sample_set===row.sample_set)&&(["runs","sample_sets"].includes(view)||["delivery_id","marker"].every(k=>r[k]===row[k])));
 if(["runs","sample_sets"].includes(view)){const listed=data.deliveries.filter(r=>r.run_id===row.run_id&&(view==="runs"||r.sample_set===row.sample_set));const key=r=>[r.run_id,r.delivery_id,r.marker].join("\u0000");const keys=new Set(observed.map(key));const complete=listed.length>0&&listed.length===observed.length&&listed.every(r=>keys.has(key(r)))&&(view!=="runs"||(()=>{const details=data.sample_sets.filter(r=>r.run_id===row.run_id),sets=new Set(details.map(r=>r.sample_set));return row.sample_sets.length===sets.size&&row.sample_sets.every(set=>sets.has(set))&&details.every(r=>r.matched_deliveries>0);})());if(!complete)observed=[];}
 for(const [field] of fileColumns){const stage=field.includes("demux")?"demux":"filtered",controls=field.endsWith("controls");if(view==="localities"){const matches=observed.flatMap(r=>r.locality_counts).filter(r=>r.row_number===number);row[field]=matches.length&&!controls?matches.reduce((n,r)=>n+r[stage],0):null;}else row[field]=observed.length?observed.reduce((n,r)=>n+r[controls?"control_files":"sample_files"][stage],0):null;}
 return row;
}
const names = {runs:"Runs",localities:"Samples by site group"};
const downloads = {runs:"runs.csv",localities:"localities.csv"};
let current = "localities";
function node(tag,text){const el=document.createElement(tag);el.textContent=text;return el;}
function display(key,value){if(value===null || value===undefined || value==="")return stateFields.has(key)?"NV":(countFields.has(key)?"?":"—");if(Array.isArray(value))return value.length?value.map(x=>key==="flags"?lookup(flags,x):x).join(" / "):"—";return stateFields.has(key)?lookup(labels,value):String(value);}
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
 if (key === "result_checked_at") return Date.parse(value);
 if (key === "sample_results" || key === "control_results") {
  if (value.startsWith("?")) return null;
 }
 return typeof value === "number" ? value : display(key, value);
}

function fillTable(head, body, fields, rows, sort, makeDetail) {
 const groups = rows.map((row, index) => {
  const entry = cells(row, fields);
  const detail = makeDetail && makeDetail(row, entry, index);
  return {row, elements: detail ? [entry, detail] : [entry]};
 });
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
  const ordered = groups.slice();
  if (sort.key) {
   ordered.sort((a, b) => {
    const left = sortValue(a.row, sort.key), right = sortValue(b.row, sort.key);
    if (left === null || right === null) return Number(left === null) - Number(right === null);
    const comparison = typeof left === "number" && typeof right === "number"
     ? left - right : collator.compare(left, right);
    return sort.descending ? -comparison : comparison;
   });
  }
  body.replaceChildren(...ordered.flatMap(group => group.elements));
 }
 for (const [key, label] of fields) {
  const th = document.createElement("th");
  th.scope = "col";
  th.title = columnMeanings[key] || label;
  if (key === "processing_state") th.classList.add("state-column");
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
  if (key === "processing_state") td.classList.add("state-column");
  if (stateFields.has(key)) {
   td.classList.add("state",value||"unverified");
   td.title = Object.prototype.hasOwnProperty.call(stateMeanings,value) ? stateMeanings[value] : "Not verified";
  }
  if (countFields.has(key)||key==="missing_name_codes") {
   td.classList.add("numeric");
   if (value===null||value===undefined) td.title = "Count unknown; not zero";
  }
  if (value===null||value===undefined||value===""||value==="unverified") td.classList.add("unknown");
  if (fields === columns.localities && key === "processed_samples" &&
      ["unverified","running","failed"].includes(row.processing_state)) {
   td.textContent += " (" + row.processing_state + ")";
  }
  if (key==="flags") td.classList.add("notes");
  if (key==="group_codes"||key==="sample_sets") td.classList.add("codes");
  tr.append(td);
 }
 return tr;
}
function addDeliveryDetails(row, tr, index) {
 const deliveries = deliveriesBySet.get(setKey(row));
 if (!deliveries) return;
 const detailId = "set-deliveries-" + index;
 const toggle = node("button",row.sample_set);
 toggle.type = "button";
 toggle.classList.add("set-details-toggle");
 toggle.setAttribute("aria-label","Delivery and control details for " + row.run_id + " / " + row.sample_set);
 toggle.setAttribute("aria-expanded","false");
 toggle.setAttribute("aria-controls",detailId);
 const setCell = tr.children[columns.sample_sets.findIndex(([key])=>key==="sample_set")];
 setCell.textContent = "";
 setCell.append(toggle);

 const detail = document.createElement("tr");
 detail.id = detailId;
 detail.hidden = true;
 detail.classList.add("delivery-detail");
 const content = document.createElement("td");
 content.colSpan = columns.sample_sets.length;
 detail.append(content);
 toggle.addEventListener("click",() => {
  if (!content.firstChild) {
   const table = document.createElement("table");
   table.append(node("caption","Deliveries and controls for " + row.run_id + " / " + row.sample_set));
   const fields = columns.deliveries.slice(2);
   const head = document.createElement("thead");
   const entries = document.createElement("tbody");
   fillTable(head, entries, fields, deliveries.map(delivery => viewRow("deliveries", delivery)), {});
   table.append(head,entries);
   content.append(table);
  }
  detail.hidden = !detail.hidden;
  toggle.setAttribute("aria-expanded",String(!detail.hidden));
 });
 return detail;
}
function addSampleSetDetails(run, tr, index) {
 const sampleSets = setsByRun.get(run.run_id);
 if (!sampleSets) return;
 const detailId = "run-sample-sets-" + index;
 const listCell = tr.children[columns.runs.findIndex(([key])=>key==="sample_sets")];
 const label = run.sample_sets.length ? display("sample_sets",run.sample_sets) : "Sample sets";
 const toggle = node("button",label);
 toggle.type = "button";
 toggle.classList.add("set-details-toggle");
 toggle.setAttribute("aria-label",label + " — sample sets for " + run.run_id);
 toggle.setAttribute("aria-expanded","false");
 toggle.setAttribute("aria-controls",detailId);
 listCell.textContent = "";
 listCell.append(toggle);

 const detail = document.createElement("tr");
 detail.id = detailId;
 detail.hidden = true;
 detail.classList.add("sample-set-detail");
 const content = document.createElement("td");
 content.colSpan = columns.runs.length;
 detail.append(content);
 toggle.addEventListener("click",()=>{
  if (!content.firstChild) {
   const table = document.createElement("table");
   table.append(node("caption","Sample sets for " + run.run_id));
   const fields = columns.sample_sets;
   const head = document.createElement("thead");
   const entries = document.createElement("tbody");
   const rows = sampleSets.map(sampleSet => viewRow("sample_sets", sampleSet));
   fillTable(head, entries, fields, rows, {}, (row, entry, setIndex) =>
    addDeliveryDetails(row, entry, index + "-" + setIndex));
   table.append(head,entries);
   content.append(table);
  }
  detail.hidden = !detail.hidden;
  toggle.setAttribute("aria-expanded",String(!detail.hidden));
 });
 return detail;
}
function render(){
 const run=document.getElementById("run").value,group=document.getElementById("group").value,query=document.getElementById("search").value.trim().toLowerCase();
 const rows=data[current].map((row,index)=>viewRow(current,row,index+1)).filter(r=>{
  const groups=r.group_codes||data.localities.filter(x=>x.run_id===r.run_id&&x.delivery_id===r.delivery_id&&x.marker===r.marker).flatMap(siteGroups);
  const deliveries = current==="runs" ? (setsByRun.get(r.run_id) || []).flatMap(s=>
   [s.sample_set, ...(deliveriesBySet.get(setKey(s)) || []).map(d=>d.delivery_id)]).join(" ") : "";
  const searchable=columns[current].map(([key])=>display(key,r[key])).join(" ")+" "+Object.values(r).join(" ")+" "+deliveries;
  return (!run||r.run_id===run)&&(!group||groups.includes(group))&&(!query||searchable.toLowerCase().includes(query));
 });
 const head=document.getElementById("table-head"),body=document.getElementById("table-body");
 fillTable(head, body, columns[current], rows, mainSort[current],
  current === "runs" ? addSampleSetDetails : null);
 document.getElementById("view-title").textContent=names[current];document.getElementById("row-count").textContent=rows.length+" of "+data[current].length+" rows";
 document.getElementById("download").href=downloads[current]||"progress.json";
 document.getElementById("empty").hidden=rows.length!==0;
 document.getElementById("run-set-help").hidden=current!=="runs";
 document.querySelectorAll("[data-view]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.view===current)));
}
document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>{current=b.dataset.view;render();}));
for(const id of ["run","group","search"])document.getElementById(id).addEventListener("input",render);
render();
