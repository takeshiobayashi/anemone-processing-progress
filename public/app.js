"use strict";
const data = JSON.parse(document.getElementById("progress-data").textContent);
const fields = [
 ["run_id", "Run", "Sequencing run"],
 ["sample_set", "Kazusa ID", "Sample set identifier used by the Kazusa DNA Research Institute"],
 ["group", "Sampling group", "All sites is the set summary. A sampling group is part of that summary."],
 ["marker", "Marker", "Assay marker"],
 ["listed", "S.listed", "All sites: ordinary libraries matched between the sample information and sequencing index. Sampling group: ordinary libraries assigned to that group."],
 ["dmx", "S.dmx", "Sample libraries with both demultiplexed files present and nonempty"],
 ["filt", "S.filt", "Sample libraries with a nonempty filtered file"],
 ["controlListed", "C.listed", "Control libraries matched between the sample information and sequencing index"],
 ["controlDmx", "C.dmx", "Control libraries with both demultiplexed files present and nonempty"],
 ["controlFilt", "C.filt", "Control libraries with a nonempty filtered file"],
 ["claidentDate", "Claident", "Completion date for the results in this row (JST)"]
];
const controlFields = new Set(["controlListed", "controlDmx", "controlFilt"]);
const numeric = new Set(["listed", "dmx", "filt", ...controlFields]);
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
function format(row, field) {
 if (row.deliveryLocality && controlFields.has(field)) return "—";
 const value = row[field];
 if (field === "claidentDate") return value ?? "";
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
 for (const delivery of data.deliveries) summary(delivery.run_id, delivery.sample_set, delivery.marker);
 for (const roster of data.paired_sample_rosters || []) {
  const row = summary(roster.run_id, roster.sample_set, roster.marker);
  row.listed = roster.listed_samples;
  row.controlListed = roster.listed_controls;
 }
 for (const obs of data.sample_set_file_observations || []) {
  const row = summary(obs.run_id, obs.sample_set, obs.marker);
  row.dmx = obs.files_demux_samples;
  row.filt = obs.files_filtered_samples;
  row.controlDmx = obs.files_demux_controls;
  row.controlFilt = obs.files_filtered_controls;
 }
 const assignedScopes = new Set();
 const markerSites = [];
 const alternateSets = new Set();
 for (const result of data.marker_results || []) {
  const {run_id, sample_set, marker} = result;
  const row = summary(run_id, sample_set, marker);
  Object.assign(row, {listed:result.listed_samples, dmx:result.files_demux_samples,
   filt:result.files_filtered_samples, controlListed:result.listed_controls,
   controlDmx:result.files_demux_controls, controlFilt:result.files_filtered_controls});
  alternateSets.add(key(run_id, sample_set));
  for (const site of result.sites) markerSites.push({run_id, sample_set, marker, ...site});
 }
 for (const item of [...(data.site_groups || []), ...markerSites]) {
  assignedScopes.add(key(item.run_id,item.sample_set,item.marker));
  const group = item.group ?? unknownGroup;
  summary(item.run_id, item.sample_set, item.marker);
  sites.set(key(item.run_id,item.sample_set,item.marker,group), {
   run_id:item.run_id, sample_set:item.sample_set, marker:item.marker, group, codes:item.group ? [item.group] : [],
   listed:item.listed_samples, dmx:item.files_demux_samples, filt:item.files_filtered_samples,
   controlListed:item.listed_controls, controlDmx:item.files_demux_controls, controlFilt:item.files_filtered_controls
  });
 }
 // Source row numbers address localities before grouping, sorting or filtering.
 data.localities.forEach((site, index) => {
  const {run_id:run, sample_set:set, marker} = site;
  if (assignedScopes.has(key(run, set, marker))) return;
  const codes = siteCodes(site);
  const group = codes.length ? codes.join(" / ") : unknownGroup;
  const id = key(run, set, marker, group);
  if (!sites.has(id)) sites.set(id, {run_id:run, sample_set:set, group, codes, marker, deliveryLocality:true, listed:0, dmx:0, filt:0});
  const row = sites.get(id);
  summary(run, set, marker);
  row.listed = addCount(row.listed, site.delivered_samples);
  const files = fileByDelivery.get(key(run, set, site.delivery_id, marker))?.get(index + 1);
  for (const [field, stage] of [["dmx","demux"],["filt","filtered"]]) {
   row[field] = addCount(row[field], files?.[stage]);
  }
 });
 for (const {run, set, markers} of sets.values()) {
  if (!markers.size) summary(run, set, null);
 }
 const runsWithSets = new Set([...sets.values()].map(item => item.run));
 const receipts = data.runs.filter(run => !runsWithSets.has(run.run_id)).map(run =>
  ({run_id:run.run_id, sample_set:null, group:null, marker:null, listed:null, dmx:null, filt:null}));
 // An all-zero historical fish roster can be a placeholder for an exclusively different assay.
 const supported = new Set([...data.deliveries, ...data.localities, ...(data.claident_completion_dates || []),
  ...sites.values()].map(r => key(r.run_id, r.sample_set, r.marker)));
 for (const [id, row] of summaries) {
  if (row.marker === "MiFish" && alternateSets.has(key(row.run_id, row.sample_set)) && !supported.has(id) &&
      [row.listed, row.dmx, row.filt, row.controlListed, row.controlDmx, row.controlFilt].every(n => n === 0))
   summaries.delete(id);
 }
 return [...summaries.values(), ...sites.values(), ...receipts];
}
const rows = makeRows();
const completionDates = new Map();
const siteDates = new Map();
for (const item of [...(data.claident_completion_dates || []), ...(data.marker_results || [])]) {
 const scope = key(item.run_id, item.sample_set, item.marker);
 completionDates.set(scope, item.date);
 if (item.site_dates) {
  siteDates.set(scope, new Map(item.site_dates.map(site => [site.group ?? unknownGroup, site.date])));
 }
}
for (const row of rows) {
 const scope = key(row.run_id, row.sample_set, row.marker);
 row.claidentDate = row.group !== wholeSet && siteDates.has(scope)
  ? siteDates.get(scope).get(row.group) : completionDates.get(scope);
}
const collator = new Intl.Collator("en", {numeric:true, sensitivity:"base"});
const compare = (a,b) => collator.compare(a,b);
rows.sort((a,b) => compare(b.run_id,a.run_id) || compare(a.sample_set || "",b.sample_set || "") ||
 compare(a.marker || "",b.marker || "") || Number(b.group === wholeSet) - Number(a.group === wholeSet) ||
 compare(a.group || "",b.group || ""));
const knownCodes = new Set();
for (const row of rows) for (const code of row.codes || []) knownCodes.add(code);
const selectorCode = code => code.startsWith("AG-") ? "AG" : code;
const groupOptions = new Set([...knownCodes].map(selectorCode));
for (const run of data.runs) addOption(get("run"), run.run_id, run.run_id);
addOption(get("group"), "sets", "Set summaries");
for (const code of [...groupOptions].sort(compare)) addOption(get("group"), code, code);
if (rows.some(r => r.group === unknownGroup)) addOption(get("group"), "unknown", unknownGroup);
const linked = new URLSearchParams(location.search).get("group");
// Keep shared institution links precise and show their narrower scope in Search.
let linkedInstitution = linked && /^AG-[A-Z]{3}(?:-[A-Za-z]+)*$/.test(linked) ? linked : null;
if (linked) {
 const group = linkedInstitution ? "AG" : linked === "—" ? "unknown" : linked;
 if (![...get("group").options].some(o => o.value === group)) {
  const label = group === "AG" ? "AG" : /^[A-Z]{3,4}$/.test(group) ? group + " (no records)" : "Group not in this edition";
  addOption(get("group"), group, label);
 }
 get("group").value = group;
 if (linkedInstitution) get("search").value = linkedInstitution;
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
 sampling_group_from_matched_record:"Sampling group verified in the sampling records"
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
  if (group && group !== "sets" && group !== "unknown" && !row.codes?.some(code => selectorCode(code) === group)) return false;
  if (linkedInstitution) return row.codes?.includes(linkedInstitution);
  return !query || fields.some(([f]) => format(row,f).toLowerCase().includes(query));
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
  if (row.group === wholeSet) tr.classList.add("set-summary");
  for (const [field] of fields) {
   const td = element("td",format(row,field));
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
function syncGroupLink() {
 const url = new URL(location.href);
 const group = get("group").value;
 if (group) url.searchParams.set("group",group);
 else url.searchParams.delete("group");
 history.replaceState(null,"",url);
}
get("group").addEventListener("input", () => {
 if (linkedInstitution) get("search").value = "";
 linkedInstitution = null;
 syncGroupLink();
 render();
});
get("search").addEventListener("input", () => {
 if (linkedInstitution) {
  linkedInstitution = null;
  syncGroupLink();
 }
 render();
});
get("run").addEventListener("input",render);
render();
