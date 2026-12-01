"use strict";
const data = JSON.parse(document.getElementById("progress-data").textContent);
const fields = [
 ["run_id", "Run", "Sequencing run"],
 ["sample_set", "Set", "Sample set in this run"],
 ["group", "Site group", "All sites is the set summary. A site group is part of that summary."],
 ["marker", "Marker", "Assay marker"],
 ["listed", "Listed", "Ordinary sample libraries matched to sampling records in the available site breakdown"],
 ["dmx", "S.dmx", "Sample libraries with both demultiplexed files present and nonempty"],
 ["filt", "S.filt", "Sample libraries with a nonempty filtered file"]
];
const numeric = new Set(["listed", "dmx", "filt"]);
const wholeSet = "All sites";
const unknownGroup = "Unassigned";
const key = (...parts) => JSON.stringify(parts);
const get = id => document.getElementById(id);
function element(tag, text) {
 const el = document.createElement(tag);
 el.textContent = text;
 return el;
}
function addOption(select, value, label) {
 const option = element("option", label);
 option.value = value;
 select.append(option);
}
function format(field, value) {
 if (value == null) return numeric.has(field) ? "?" : "—";
 return String(value);
}
function siteCodes(row) {
 return row.verified_site_group ? [row.verified_site_group] : [...row.group_codes].sort();
}
function validCount(value) {
 return Number.isSafeInteger(value) && value >= 0;
}
function addCount(current, value) {
 return validCount(current) && validCount(value) ? current + value : null;
}
function makeRows() {
 const sets = new Map(), summaries = new Map(), sites = new Map();
 const fileByDelivery = new Map((data.file_observations || []).map(row =>
  [key(row.run_id, row.sample_set, row.delivery_id, row.marker),
   new Map(row.locality_counts.map(count => [count.row_number, count]))]));
 function addSet(run, set) {
  const id = key(run, set);
  if (!sets.has(id)) sets.set(id, {run, set, markers: new Set()});
  return sets.get(id);
 }
 function summary(run, set, marker) {
  const id = key(run, set, marker);
  if (!summaries.has(id)) {
   addSet(run, set).markers.add(marker);
   summaries.set(id, {run_id:run, sample_set:set, group:wholeSet, marker, listed:null, dmx:null, filt:null});
  }
  return summaries.get(id);
 }
 for (const run of data.runs) {
  for (const set of run.sample_sets) addSet(run.run_id, set);
 }
 for (const set of data.sample_sets) {
  addSet(set.run_id, set.sample_set);
  if (set.marker) summary(set.run_id, set.sample_set, set.marker);
 }
 const rosters = new Map();
 for (const delivery of data.deliveries) {
  const row = summary(delivery.run_id, delivery.sample_set, delivery.marker);
  const id = key(row.run_id, row.sample_set, row.marker);
  const roster = rosters.get(id) || {declared:0, allEmpty:true, siteRecords:false, indexed:null};
  roster.allEmpty &&= delivery.delivered_samples === 0;
  roster.declared = addCount(roster.declared, delivery.delivered_samples);
  rosters.set(id, roster);
 }
 for (const obs of data.sample_set_file_observations || []) {
  const row = summary(obs.run_id, obs.sample_set, obs.marker);
  const id = key(row.run_id, row.sample_set, row.marker);
  const roster = rosters.get(id) || {declared:null, allEmpty:false, siteRecords:false, indexed:null};
  roster.indexed = obs.indexed_samples;
  rosters.set(id, roster);
  row.dmx = obs.files_demux_samples;
  row.filt = obs.files_filtered_samples;
 }
 // Source row numbers address localities before grouping, sorting or filtering.
 data.localities.forEach((site, index) => {
  const {run_id:run, sample_set:set, marker} = site;
  const codes = siteCodes(site);
  const group = codes.length ? codes.join(" / ") : unknownGroup;
  const id = key(run, set, marker, group);
  if (!sites.has(id)) sites.set(id, {run_id:run, sample_set:set, group, codes, marker, listed:0, dmx:0, filt:0});
  const row = sites.get(id);
  const total = summary(run, set, marker);
  const totalId = key(run, set, marker);
  const roster = rosters.get(totalId) || {declared:null, allEmpty:false, siteRecords:false, indexed:null};
  total.listed = addCount(roster.siteRecords ? total.listed : 0, site.delivered_samples);
  roster.siteRecords = true;
  rosters.set(totalId, roster);
  row.listed = addCount(row.listed, site.delivered_samples);
  const files = fileByDelivery.get(key(run, set, site.delivery_id, marker))?.get(index + 1);
  for (const [field, stage] of [["dmx","demux"],["filt","filtered"]]) {
   row[field] = addCount(row[field], files?.[stage]);
  }
 });
 for (const [id,roster] of rosters) {
  const row = summaries.get(id);
  if (!roster.siteRecords && roster.allEmpty && !(roster.indexed > 0)) row.listed = 0;
  const coverage = [roster.declared, roster.indexed, row.dmx, row.filt].filter(validCount);
  row.partial = validCount(row.listed) && coverage.some(n => n > row.listed);
 }
 for (const {run, set, markers} of sets.values()) {
  if (!markers.size) summary(run, set, null);
 }
 const runsWithSets = new Set([...sets.values()].map(item => item.run));
 const receipts = data.runs.filter(run => !runsWithSets.has(run.run_id)).map(run =>
  ({run_id:run.run_id, sample_set:null, group:null, marker:null, listed:null, dmx:null, filt:null}));
 return [...summaries.values(), ...sites.values(), ...receipts];
}
const rows = makeRows();
const collator = new Intl.Collator("en", {numeric:true, sensitivity:"base"});
const compare = (a,b) => collator.compare(a,b);
rows.sort((a,b) => compare(b.run_id,a.run_id) || compare(a.sample_set || "",b.sample_set || "") ||
 compare(a.marker || "",b.marker || "") || Number(b.group === wholeSet) - Number(a.group === wholeSet) ||
 compare(a.group || "",b.group || ""));
const knownCodes = new Set();
for (const site of data.localities) for (const code of siteCodes(site)) knownCodes.add(code);
for (const run of data.runs) addOption(get("run"), run.run_id, run.run_id);
addOption(get("group"), "sets", "Set summaries");
for (const code of [...knownCodes].sort(compare)) addOption(get("group"), code, code);
if (rows.some(r => r.group === unknownGroup)) addOption(get("group"), "unknown", unknownGroup);
const linked = new URLSearchParams(location.search).get("group");
if (linked) {
 const group = linked === "—" ? "unknown" : linked;
 if (![...get("group").options].some(o => o.value === group)) addOption(get("group"), group, group === "unknown" ? unknownGroup : group);
 get("group").value = group;
}
function time(value) {
 return new Date(value).toLocaleString("en-GB", {timeZone:"Asia/Tokyo",year:"numeric",month:"short",day:"2-digit",
  hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false}) + " JST";
}
const fileTimes = [...(data.file_observations || []), ...(data.run_file_observations || []),
 ...(data.sample_set_file_observations || [])].map(row => row.checked_at).filter(Boolean);
fileTimes.sort((a,b) => Date.parse(a) - Date.parse(b));
const fileRange = fileTimes.length ? time(fileTimes[0]) +
 (fileTimes[0] === fileTimes[fileTimes.length-1] ? "" : " – " + time(fileTimes[fileTimes.length-1])) : "";
get("timestamps").textContent = "Metadata: " + time(data.data_cutoff) +
 (fileRange ? " · File checks: " + fileRange : "") +
 " · Page: " + time(data.generated_at);
const issueLabels = {
 corrected_batch_id:"Sample-set ID corrected from checked metadata", repeated_group_code:"Repeated group code",
 overview_sample_set_missing_detail:"Set listed in the run overview only",
 detail_sample_set_missing_overview:"Set listed in the sample-set details only",
 sampling_group_from_matched_record:"Site group verified in the sampling records"
};
get("issue-count").textContent = "(" + data.issues.length + ")";
for (const issue of data.issues) get("issues").append(element("li", issue.run_id+" / "+issue.sample_set+": "+
 (issueLabels[issue.kind] || issue.kind.replaceAll("_"," "))));
const sort = {field:"run_id", descending:true};
const headers = new Map();
const heading = document.createElement("tr");
for (const [field,label,meaning] of fields) {
 const th = document.createElement("th");
 th.scope = "col";
 th.title = meaning;
 const button = element("button",label);
 button.type = "button";
 button.classList.add("sort-heading");
 th.setAttribute("aria-label",label);
 const arrow = element("span","");
 arrow.classList.add("sort-indicator");
 arrow.setAttribute("aria-hidden","true");
 button.append(arrow);
 button.addEventListener("click", () => {
  sort.descending = sort.field === field && !sort.descending;
  sort.field = field;
  render();
 });
 th.append(button);
 heading.append(th);
 headers.set(field,{th,arrow});
}
get("table-head").append(heading);
function csvCell(value) {
 const text = String(value ?? "");
 const safe = typeof value === "string" && /^[=+@\-\t\r]/.test(text) ? "'" + text : text;
 return '"' + safe.replaceAll('"','""') + '"';
}
let displayed = [];
function render() {
 const run = get("run").value, group = get("group").value, query = get("search").value.trim().toLowerCase();
 const matched = rows.filter(row => {
  if (run && row.run_id !== run) return false;
  if (group === "sets" && row.group !== wholeSet) return false;
  if (group === "unknown" && row.group !== unknownGroup) return false;
  if (group && group !== "sets" && group !== "unknown" && !row.codes?.includes(group)) return false;
  return !query || fields.some(([f]) => format(f,row[f]).toLowerCase().includes(query));
 });
 matched.sort((a,b) => {
  const left = a[sort.field], right = b[sort.field];
  if (left == null || right == null) return Number(left == null) - Number(right == null);
  const result = numeric.has(sort.field) ? left-right : compare(left,right);
  return sort.descending ? -result : result;
 });
 for (const [field,{th,arrow}] of headers) {
  if (sort.field === field) th.setAttribute("aria-sort",sort.descending ? "descending" : "ascending");
  else th.removeAttribute("aria-sort");
  arrow.textContent = sort.field === field ? (sort.descending ? "▼" : "▲") : "↕";
 }
 get("table-body").replaceChildren(...matched.map(row => {
  const tr = document.createElement("tr");
  for (const [field] of fields) {
   const td = element("td",format(field,row[field]));
   if (field === "listed" && row.partial) {
    const note = element("small"," (partial)");
    note.title = "The site breakdown covers only part of the set.";
    td.append(note);
   }
   if (numeric.has(field)) td.classList.add("numeric");
   if (row[field] == null) td.classList.add("unknown");
   tr.append(td);
  }
  return tr;
 }));
 get("row-count").textContent = matched.length + " of " + rows.length + " rows";
 get("empty").hidden = matched.length > 0;
 displayed = matched;
}
let downloadUrl = null;
get("download").addEventListener("click", () => {
 const lines = [fields.map(([,label]) => label),...displayed.map(row => fields.map(([f]) => row[f]))];
 const csv = lines.map(line => line.map(csvCell).join(",")).join("\r\n") + "\r\n";
 if (downloadUrl) URL.revokeObjectURL(downloadUrl);
 downloadUrl = URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));
 const link = document.createElement("a");
 link.href = downloadUrl;
 link.download = "sample-progress.csv";
 link.click();
});
get("group").addEventListener("input", () => {
 const url = new URL(location.href);
 const group = get("group").value;
 if (group) url.searchParams.set("group",group);
 else url.searchParams.delete("group");
 history.replaceState(null,"",url);
 render();
});
for (const id of ["run","search"]) get(id).addEventListener("input",render);
render();
