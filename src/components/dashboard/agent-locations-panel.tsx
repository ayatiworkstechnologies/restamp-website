"use client";

/**
 * Admin: Agent Location Master (Tamil Nadu).
 *
 * - Records view: search/filter/verify/reject imported records.
 * - PIN Groups view: activate/deactivate groups (coordinates stay stored server-side but are not shown),
 *   and publish approved records.
 * - Bulk Import modal: parse CSV, preview duplicates/conflicts/errors, and
 *   import valid rows as UNVERIFIED (never auto-published).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, MapPin, Plus, Search, Upload, X, XCircle } from "lucide-react";
import { Card, EmptyState, Modal, btnPrimary, btnSecondary, inputCls, selectCls } from "@/components/subscriptions/ui";
import { apiGet, apiRequest, isApiError } from "@/lib/api/client";
import { toast } from "@/lib/notify";
import { formatAreaPinLabel, type AgentLocationGroup } from "@/lib/agentLocations";

// Catalogue metadata only: the backend still records a sub-zone on Chennai
// locality records. Dealers no longer select or filter by zone.
const AGENT_ZONES = ["North Chennai", "Central Chennai", "South Chennai"] as const;

type RecordRow = {
  id: number;
  record_id: number;
  locality_name: string;
  pincode: string;
  state?: string;
  district?: string;
  city?: string | null;
  zone: string | null;
  source: "SEED" | "ADMIN" | "IMPORT";
  verification_status?: "UNVERIFIED" | "VERIFIED" | "REJECTED";
  published: boolean;
};

type Page = { items: RecordRow[]; total: number; page: number; page_size: number; published_version: number };
type GroupsResp = { items: AgentLocationGroup[]; total: number; version: number; districts?: string[] };
type Status = {
  committed_version: number;
  published_version: number;
  blocked_reason: string | null;
  pending_publications: number;
  records: number;
  groups: number;
  storage_problem: string | null;
};
type AddResult = { record: RecordRow; group: { display_name: string } | null; created_group: boolean; replayed: boolean };

type ImportPreviewRow = {
  row_index: number;
  locality_name: string;
  pincode: string;
  district: string;
  city?: string;
  zone?: string | null;
  status: "valid" | "duplicate" | "conflict" | "error";
  reason: string | null;
};

type ImportPreviewResp = {
  total: number;
  valid_count: number;
  duplicate_count: number;
  conflict_count: number;
  error_count: number;
  rows: ImportPreviewRow[];
  imported_count?: number;
};

const PAGE_SIZE = 25;
const blank = { locality_name: "", pincode: "", state: "Tamil Nadu", district: "Chennai", city: "Chennai", zone: "" };

function validate(f: typeof blank) {
  const errors: Partial<Record<keyof typeof blank, string>> = {};
  const name = f.locality_name.trim().replace(/\s+/g, " ");
  if (!name) errors.locality_name = "Locality name is required.";
  else if (name.length > 120) errors.locality_name = "Locality name must be at most 120 characters.";
  else if (!/[A-Za-z]/.test(name)) errors.locality_name = "Locality name must contain letters.";
  if (!/^\d{6}$/.test(f.pincode.trim())) errors.pincode = "PIN code must be exactly six digits.";
  const dist = f.district.trim();
  if (!dist) errors.district = "District is required.";
  if (dist.toLowerCase() === "chennai" && !(AGENT_ZONES as readonly string[]).includes(f.zone)) {
    errors.zone = "Choose North, Central or South Chennai.";
  }
  return errors;
}

function parseCsvRows(csvText: string) {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  const headerCols = lines[0].split(",").map((c) => c.trim().toLowerCase());
  const hasHeader = headerCols.includes("pincode") || headerCols.includes("locality") || headerCols.includes("locality_name");
  const startIdx = hasHeader ? 1 : 0;
  const idxLoc = hasHeader ? Math.max(0, headerCols.findIndex((h) => h === "locality_name" || h === "locality")) : 0;
  const idxPin = hasHeader ? Math.max(1, headerCols.indexOf("pincode")) : 1;
  const idxDist = hasHeader ? Math.max(2, headerCols.indexOf("district")) : 2;
  const idxCity = hasHeader ? headerCols.indexOf("city") : 3;
  const idxZone = hasHeader ? headerCols.indexOf("zone") : 4;

  const out: Array<Record<string, unknown>> = [];
  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i].split(",").map((c) => c.trim());
    out.push({
      locality_name: cols[idxLoc] || "",
      pincode: cols[idxPin] || "",
      district: cols[idxDist] || "",
      city: idxCity >= 0 ? cols[idxCity] || cols[idxDist] || "" : cols[idxDist] || "",
      zone: idxZone >= 0 && cols[idxZone] ? cols[idxZone] : null,
    });
  }
  return out;
}

export function AgentLocationsPanel({ canManage }: { canManage: boolean }) {
  const [view, setView] = useState<"records" | "groups">("records");
  const [q, setQ] = useState("");
  const [zone, setZone] = useState("");
  const [district, setDistrict] = useState("");
  const [verificationFilter, setVerificationFilter] = useState("");
  const [pincode, setPincode] = useState("");
  const [page, setPage] = useState(1);

  const [data, setData] = useState<Page | null>(null);
  const [groupsData, setGroupsData] = useState<GroupsResp | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Add one locality modal
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(blank);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const idemKey = useRef<string>("");

  // Import CSV modal
  const [importing, setImporting] = useState(false);
  const [csvInput, setCsvInput] = useState("");
  const [preview, setPreview] = useState<ImportPreviewResp | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [rows, groups, st] = await Promise.all([
        apiGet<Page>("/admin/location-master", {
          q: q.trim() || undefined,
          zone: zone || undefined,
          district: district.trim() || undefined,
          verification_status: verificationFilter || undefined,
          pincode: pincode || undefined,
          page,
          page_size: PAGE_SIZE,
        }),
        apiGet<GroupsResp>("/admin/location-master/groups", {
          q: q.trim() || undefined,
          zone: zone || undefined,
          district: district.trim() || undefined,
        }),
        apiGet<Status>("/admin/location-master/status"),
      ]);
      setData(rows);
      setGroupsData(groups);
      setStatus(st);
    } catch (e) {
      setLoadError(isApiError(e) && e.detail ? e.detail : "Couldn't load agent locations.");
    } finally {
      setLoading(false);
    }
  }, [q, zone, district, verificationFilter, pincode, page]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const errors = useMemo(() => validate(form), [form]);
  const openAdd = () => {
    setForm(blank);
    setTouched(false);
    setSaveError(null);
    idemKey.current = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
    setAdding(true);
  };

  const submit = async () => {
    setTouched(true);
    if (Object.keys(errors).length || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const res = await apiRequest<AddResult>("/admin/location-master", {
        method: "POST",
        body: {
          locality_name: form.locality_name.trim(),
          pincode: form.pincode.trim(),
          district: form.district.trim(),
          city: form.city.trim() || form.district.trim(),
          state: form.state.trim() || "Tamil Nadu",
          zone: form.zone || null,
        },
        headers: { "Idempotency-Key": idemKey.current },
      });
      toast.success(
        res.created_group
          ? `${res.record.locality_name} added as a new location (PIN ${res.record.pincode}).`
          : `${res.record.locality_name} added to PIN ${res.record.pincode}.`,
      );
      setAdding(false);
      setPage(1);
      load();
    } catch (e) {
      setSaveError(isApiError(e) && e.detail ? e.detail : "The location could not be added. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handlePreviewImport = async () => {
    const rows = parseCsvRows(csvInput);
    if (rows.length === 0) {
      setImportError("Paste CSV rows (locality_name,pincode,district,city,zone) first.");
      return;
    }
    setImportBusy(true);
    setImportError(null);
    try {
      const res = await apiRequest<ImportPreviewResp>("/admin/location-master/import-preview", {
        method: "POST",
        body: { rows },
      });
      setPreview(res);
    } catch (e) {
      setImportError(isApiError(e) && e.detail ? e.detail : "Preview failed.");
    } finally {
      setImportBusy(false);
    }
  };

  const handleConfirmImport = async () => {
    const rows = parseCsvRows(csvInput);
    if (rows.length === 0) return;
    setImportBusy(true);
    setImportError(null);
    try {
      const res = await apiRequest<ImportPreviewResp>("/admin/location-master/import", {
        method: "POST",
        body: { rows },
      });
      toast.success(`Imported ${res.imported_count ?? 0} unverified rows for Admin review.`);
      setImporting(false);
      setPreview(null);
      setCsvInput("");
      load();
    } catch (e) {
      setImportError(isApiError(e) && e.detail ? e.detail : "Import failed.");
    } finally {
      setImportBusy(false);
    }
  };

  const handleVerifyRecord = async (recordId: number, approved: boolean) => {
    try {
      await apiRequest(`/admin/location-master/${recordId}/verify`, {
        method: "POST",
        body: { approved },
      });
      toast.success(approved ? "Location verified and published." : "Location rejected.");
      load();
    } catch (e) {
      toast.error(isApiError(e) && e.detail ? e.detail : "Could not update verification status.");
    }
  };

  const handleToggleGroupActive = async (groupId: number, active: boolean) => {
    try {
      await apiRequest(`/admin/location-master/groups/${groupId}/${active ? "activate" : "deactivate"}`, {
        method: "POST",
      });
      toast.success(active ? "PIN group activated." : "PIN group deactivated.");
      load();
    } catch (e) {
      toast.error(isApiError(e) && e.detail ? e.detail : "Could not update PIN group.");
    }
  };

  const handlePublishApproved = async () => {
    try {
      const res = await apiRequest<{ published_version: number }>("/admin/location-master/publish", {
        method: "POST",
      });
      toast.success(`Published approved locations (v${res.published_version}).`);
      load();
    } catch (e) {
      toast.error(isApiError(e) && e.detail ? e.detail : "Could not publish approved locations.");
    }
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;
  const showErr = (k: keyof typeof blank) => touched && errors[k];

  return (
    <Card className="mt-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#eef2f7] px-5 py-4">
        <div>
          <h3 className="text-sm font-extrabold text-[#16233d]">Agent Locations (Tamil Nadu Master)</h3>
          <p className="mt-1 max-w-2xl text-xs text-[#6b7b93]">
            PIN-code groups for Dealer subscriptions. Imported records remain unverified and unpublished until reviewed.
          </p>
          {status && (
            <p className="mt-1 text-[11px] font-semibold text-[#8896aa]">
              {status.records} localities · {status.groups} PIN codes · published v{status.published_version}
              {status.pending_publications > 0 && <span className="ml-2 text-amber-600">· {status.pending_publications} pending</span>}
            </p>
          )}
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={btnSecondary}
              onClick={() => {
                setPreview(null);
                setImportError(null);
                setImporting(true);
              }}
              data-testid="admin-import-locations-btn"
              disabled={!!status?.blocked_reason || !!status?.storage_problem}
            >
              <Upload size={14} /> Import CSV
            </button>
            <button
              type="button"
              className={btnSecondary}
              onClick={handlePublishApproved}
              data-testid="admin-publish-locations-btn"
              disabled={!!status?.blocked_reason || !!status?.storage_problem}
            >
              <CheckCircle2 size={14} /> Publish Approved
            </button>
            <button type="button" className={btnPrimary} onClick={openAdd} disabled={!!status?.blocked_reason || !!status?.storage_problem}>
              <Plus size={14} /> Add location
            </button>
          </div>
        )}
      </div>

      {(status?.blocked_reason || status?.storage_problem) && (
        <div className="mx-5 mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
          {status.blocked_reason
            ? `Additions are paused: ${status.blocked_reason} An operator must review the quarantined workbook.`
            : "Location management is not configured on this server."}
        </div>
      )}

      {/* View Switcher + Filters */}
      <div className="flex flex-wrap items-center gap-2 px-5 py-4">
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs font-bold mr-2">
          <button
            type="button"
            onClick={() => setView("records")}
            data-testid="admin-view-records-btn"
            className={`rounded-lg px-3 py-1.5 cursor-pointer ${view === "records" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"}`}
          >
            Records
          </button>
          <button
            type="button"
            onClick={() => setView("groups")}
            data-testid="admin-view-groups-btn"
            className={`rounded-lg px-3 py-1.5 cursor-pointer ${view === "groups" ? "bg-white text-[#087ed9] shadow-xs" : "text-slate-500"}`}
          >
            PIN Groups
          </button>
        </div>

        <div className="relative min-w-[180px] flex-1">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#a1adc0]" />
          <input
            className={`${inputCls} pl-8`}
            placeholder="Search locality, district or PIN"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            aria-label="Search locality name"
          />
        </div>
        <input
          className={`${inputCls} w-36`}
          placeholder="District"
          value={district}
          onChange={(e) => {
            setDistrict(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by district"
        />
        <input
          className={`${inputCls} w-28`}
          placeholder="PIN code"
          inputMode="numeric"
          maxLength={6}
          value={pincode}
          onChange={(e) => {
            setPincode(e.target.value.replace(/\D/g, "").slice(0, 6));
            setPage(1);
          }}
          aria-label="Filter by PIN code"
        />
        <select
          className={selectCls}
          value={zone}
          onChange={(e) => {
            setZone(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by zone"
        >
          <option value="">All zones</option>
          {AGENT_ZONES.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>
        {view === "records" && (
          <select
            className={selectCls}
            value={verificationFilter}
            onChange={(e) => {
              setVerificationFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by verification"
          >
            <option value="">All statuses</option>
            <option value="VERIFIED">Verified</option>
            <option value="UNVERIFIED">Unverified</option>
            <option value="REJECTED">Rejected</option>
          </select>
        )}
      </div>

      {loadError && (
        <div className="px-5 pb-4 text-xs font-semibold text-red-600">
          {loadError}{" "}
          <button type="button" className="underline" onClick={load}>
            Retry
          </button>
        </div>
      )}

      {view === "records" ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="bg-[#f8fafd] text-[10px] font-extrabold uppercase tracking-wide text-[#8896aa]">
              <tr>
                <th className="px-5 py-3">Record</th>
                <th className="px-4 py-3">Locality</th>
                <th className="px-4 py-3">PIN code</th>
                <th className="px-4 py-3">District / Zone</th>
                <th className="px-4 py-3">Verification</th>
                {canManage && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {loading && !data && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-[#8896aa]">
                    Loading…
                  </td>
                </tr>
              )}
              {data?.items.map((r) => (
                <tr key={r.record_id} className="border-t border-[#f0f3f8]">
                  <td className="px-5 py-2.5 font-semibold text-[#8896aa]">{r.record_id}</td>
                  <td className="px-4 py-2.5 font-bold text-[#22324d] break-words">
                    <MapPin size={12} className="mr-1 inline text-[#087ed9]" />
                    {r.locality_name}
                    {!r.published && (
                      <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] text-amber-700">Unpublished</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 font-mono">{r.pincode}</td>
                  <td className="px-4 py-2.5">
                    {r.district || "Chennai"}
                    {r.zone ? ` · ${r.zone}` : ""}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        r.verification_status === "UNVERIFIED"
                          ? "bg-amber-100 text-amber-800"
                          : r.verification_status === "REJECTED"
                          ? "bg-rose-100 text-rose-700"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {r.verification_status || "VERIFIED"}
                    </span>
                  </td>
                  {canManage && (
                    <td className="px-4 py-2.5 text-right space-x-2">
                      {r.verification_status === "UNVERIFIED" && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleVerifyRecord(r.id, true)}
                            data-testid={`admin-verify-record-${r.id}`}
                            className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline cursor-pointer"
                          >
                            <CheckCircle2 size={12} /> Verify
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleVerifyRecord(r.id, false)}
                            data-testid={`admin-reject-record-${r.id}`}
                            className="inline-flex items-center gap-1 font-bold text-rose-600 hover:underline cursor-pointer"
                          >
                            <XCircle size={12} /> Reject
                          </button>
                        </>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {data && data.items.length === 0 && <EmptyState title="No locations match" hint="Try another name, PIN code or district." />}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="bg-[#f8fafd] text-[10px] font-extrabold uppercase tracking-wide text-[#8896aa]">
              <tr>
                <th className="px-5 py-3">Area – PIN Code</th>
                <th className="px-4 py-3">District / Zone</th>
                <th className="px-4 py-3">Status</th>
                {canManage && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {groupsData?.items.map((g) => (
                <tr key={g.pincode} className="border-t border-[#f0f3f8]">
                  <td className="px-5 py-2.5 font-bold text-[#22324d]">
                    {formatAreaPinLabel(g)}
                    <span className="block text-[11px] font-normal text-[#6b7b93]">
                      {g.locality_count} {g.locality_count === 1 ? "locality" : "localities"}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    {g.district || "Chennai"}
                    {g.zone ? ` · ${g.zone}` : ""}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        g.verification_status === "UNVERIFIED"
                          ? "bg-amber-100 text-amber-800"
                          : (g as { is_active?: boolean }).is_active === false
                          ? "bg-slate-100 text-slate-600"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {g.verification_status === "UNVERIFIED"
                        ? "UNVERIFIED"
                        : (g as { is_active?: boolean }).is_active === false
                        ? "Inactive"
                        : "Active"}
                    </span>
                  </td>
                  {canManage && g.id != null && (
                    <td className="px-4 py-2.5 text-right space-x-3">
                      <button
                        type="button"
                        onClick={() => void handleToggleGroupActive(g.id as number, (g as { is_active?: boolean }).is_active === false)}
                        className="font-bold text-slate-700 hover:underline cursor-pointer"
                      >
                        {(g as { is_active?: boolean }).is_active === false ? "Activate" : "Deactivate"}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {view === "records" && data && data.total > data.page_size && (
        <div className="flex items-center justify-between px-5 py-3 text-xs text-[#6b7b93]">
          <span>
            {data.total} records · page {data.page} of {totalPages}
          </span>
          <div className="flex gap-2">
            <button type="button" className={btnSecondary} disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </button>
            <button type="button" className={btnSecondary} disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Next
            </button>
          </div>
        </div>
      )}

      {/* Add Single Location Modal */}
      <Modal
        open={adding}
        onClose={() => !saving && setAdding(false)}
        title="Add agent location"
        footer={
          <>
            <button type="button" className={btnSecondary} onClick={() => setAdding(false)} disabled={saving}>
              <X size={14} /> Cancel
            </button>
            <button type="button" className={btnPrimary} onClick={submit} disabled={saving}>
              {saving ? "Saving…" : "Add location"}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <label className="block">
            <span className="text-[11px] font-bold text-[#34445f]">State *</span>
            <input
              className={inputCls}
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              placeholder="e.g. Tamil Nadu"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[11px] font-bold text-[#34445f]">District *</span>
              <input
                className={inputCls}
                value={form.district}
                onChange={(e) => setForm({ ...form, district: e.target.value })}
                aria-invalid={!!showErr("district")}
              />
              {showErr("district") && <span className="mt-1 block text-[11px] text-red-600">{errors.district}</span>}
            </label>
            <label className="block">
              <span className="text-[11px] font-bold text-[#34445f]">City</span>
              <input
                className={inputCls}
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
            </label>
          </div>
          <label className="block">
            <span className="text-[11px] font-bold text-[#34445f]">Locality name *</span>
            <input
              className={inputCls}
              value={form.locality_name}
              maxLength={120}
              onChange={(e) => setForm({ ...form, locality_name: e.target.value })}
              aria-invalid={!!showErr("locality_name")}
              autoFocus
            />
            {showErr("locality_name") && <span className="mt-1 block text-[11px] text-red-600">{errors.locality_name}</span>}
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-[#34445f]">PIN code *</span>
            <input
              className={inputCls}
              value={form.pincode}
              inputMode="numeric"
              maxLength={6}
              onChange={(e) => setForm({ ...form, pincode: e.target.value.replace(/\D/g, "").slice(0, 6) })}
              aria-invalid={!!showErr("pincode")}
            />
            {showErr("pincode") && <span className="mt-1 block text-[11px] text-red-600">{errors.pincode}</span>}
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-[#34445f]">
              Chennai zone {form.district.trim().toLowerCase() === "chennai" ? "*" : "(optional outside Chennai)"}
            </span>
            <select
              className={`${selectCls} w-full`}
              value={form.zone}
              onChange={(e) => setForm({ ...form, zone: e.target.value })}
              aria-invalid={!!showErr("zone")}
            >
              <option value="">Select zone</option>
              {AGENT_ZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
            {showErr("zone") && <span className="mt-1 block text-[11px] text-red-600">{errors.zone}</span>}
          </label>
          {saveError && <div className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{saveError}</div>}
        </div>
      </Modal>

      {/* Bulk CSV Import Preview & Import Modal */}
      <Modal
        open={importing}
        onClose={() => !importBusy && setImporting(false)}
        title="Import Tamil Nadu Locations (Unverified)"
        footer={
          <>
            <button type="button" className={btnSecondary} onClick={() => setImporting(false)} disabled={importBusy}>
              Cancel
            </button>
            <button type="button" className={btnSecondary} onClick={handlePreviewImport} disabled={importBusy} data-testid="admin-import-preview-btn">
              {importBusy ? "Checking…" : "Preview Import"}
            </button>
            {preview && preview.valid_count > 0 && (
              <button type="button" className={btnPrimary} onClick={handleConfirmImport} disabled={importBusy} data-testid="admin-import-confirm-btn">
                Import {preview.valid_count} Unverified
              </button>
            )}
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <p className="text-[#6b7b93]">
            Paste CSV with columns: <code className="font-mono">locality_name,pincode,district,city,zone</code>. Imported records stay unverified and unpublished until reviewed.
          </p>
          <textarea
            rows={5}
            value={csvInput}
            onChange={(e) => {
              setCsvInput(e.target.value);
              setPreview(null);
            }}
            placeholder={"locality_name,pincode,district,city,zone\nRS Puram,641002,Coimbatore,Coimbatore,"}
            data-testid="admin-import-csv-input"
            className="w-full rounded-xl border border-slate-200 p-3 font-mono text-xs focus:border-[#087ed9] focus:outline-none"
          />
          {importError && <div className="rounded-xl bg-rose-50 px-3 py-2 font-semibold text-rose-700">{importError}</div>}
          {preview && (
            <div className="space-y-2" data-testid="admin-import-preview-summary">
              <div className="flex flex-wrap gap-2 font-bold">
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700">Valid: {preview.valid_count}</span>
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-800">Duplicates: {preview.duplicate_count}</span>
                <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-rose-700">Conflicts: {preview.conflict_count}</span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">Errors: {preview.error_count}</span>
              </div>
              <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                {preview.rows.map((row) => (
                  <div key={row.row_index} className="flex items-center justify-between gap-2 px-3 py-1.5">
                    <span>
                      {row.locality_name || "—"} · {row.pincode || "—"} ({row.district || "—"})
                    </span>
                    <span className="font-bold uppercase text-[10px]">
                      {row.status} {row.reason ? `— ${row.reason}` : ""}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>
    </Card>
  );
}
