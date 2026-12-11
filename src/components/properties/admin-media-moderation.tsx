"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, ImageOff, Loader2, RefreshCw, XCircle } from "lucide-react";
import { toast } from "@/lib/notify";
import { errorMessage } from "@/lib/api/client";
import {
  approveAdminMedia,
  listAdminMedia,
  rejectAdminMedia,
  type AdminMediaOut,
} from "@/lib/api/admin";
import { useAdminAuth } from "@/context/admin-auth-context";

type FilterStatus = "PENDING" | "APPROVED" | "REJECTED";

const STATUS_BADGE: Record<FilterStatus, string> = {
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-200",
};

export function AdminMediaModeration() {
  const { admin } = useAdminAuth();
  const permissions = admin?.permissions ?? [];
  const canView = permissions.includes("properties.view");
  const canApprove = permissions.includes("properties.approve");
  const canReject = permissions.includes("properties.reject");

  const [statusFilter, setStatusFilter] = useState<FilterStatus>("PENDING");
  const [items, setItems] = useState<AdminMediaOut[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const busyIdsRef = useRef<Set<number>>(new Set());

  const fetchQueue = useCallback(async () => {
    if (!canView) return;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await listAdminMedia({ moderation_status: statusFilter, page_size: 20 });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setLoadError(errorMessage(err, "Could not load photo moderation queue."));
    } finally {
      setLoading(false);
    }
  }, [canView, statusFilter]);

  useEffect(() => {
    void fetchQueue();
  }, [fetchQueue]);

  const handleApprove = async (mediaId: number) => {
    if (!canApprove || busyIdsRef.current.has(mediaId)) return;
    busyIdsRef.current.add(mediaId);
    setBusyId(mediaId);
    try {
      await approveAdminMedia(mediaId);
      toast.success(`Photo #${mediaId} approved`);
      await fetchQueue();
    } catch (err) {
      toast.error(errorMessage(err, `Could not approve photo #${mediaId}`));
    } finally {
      busyIdsRef.current.delete(mediaId);
      setBusyId(null);
    }
  };

  const handleConfirmReject = async (mediaId: number) => {
    if (!canReject || busyIdsRef.current.has(mediaId)) return;
    const trimmed = rejectReason.trim();
    if (trimmed.length < 3) {
      toast.error("Please enter a rejection reason (at least 3 characters).");
      return;
    }
    busyIdsRef.current.add(mediaId);
    setBusyId(mediaId);
    try {
      await rejectAdminMedia(mediaId, trimmed);
      toast.success(`Photo #${mediaId} rejected`);
      setRejectingId(null);
      setRejectReason("");
      await fetchQueue();
    } catch (err) {
      toast.error(errorMessage(err, `Could not reject photo #${mediaId}`));
    } finally {
      busyIdsRef.current.delete(mediaId);
      setBusyId(null);
    }
  };

  if (!canView) return null;

  return (
    <section
      className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4"
      data-testid="admin-media-moderation"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#23334d]">Photo Moderation Queue</h2>
          <p className="text-xs text-[#8090a6]">
            Only approved photos are served to buyers. Rejected photos stay hidden and are preserved for audit.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(["PENDING", "APPROVED", "REJECTED"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => {
                setStatusFilter(tab);
                setRejectingId(null);
                setRejectReason("");
              }}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold border transition cursor-pointer ${
                statusFilter === tab
                  ? "border-[#087ed9] bg-sky-50 text-[#087ed9]"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {tab}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void fetchQueue()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            Refresh ({total})
          </button>
        </div>
      </div>

      {loadError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {loadError}
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="flex items-center justify-center py-10 text-xs text-slate-500">
          <Loader2 size={16} className="mr-2 animate-spin" /> Loading photos…
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
          No {statusFilter.toLowerCase()} photos found.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const isBusy = busyId === item.id;
            const isRejectOpen = rejectingId === item.id;
            const badgeCls =
              STATUS_BADGE[(item.moderation_status as FilterStatus) || "PENDING"] ||
              STATUS_BADGE.PENDING;

            return (
              <div
                key={item.id}
                className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white"
                data-testid={`admin-media-card-${item.id}`}
              >
                <div className="relative h-44 bg-slate-100 flex items-center justify-center">
                  {item.url ? (
                    <img
                      src={item.url}
                      alt={item.category || `Listing #${item.property_listing_id} photo`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ImageOff size={20} className="text-slate-400" />
                  )}
                  <span
                    className={`absolute left-2.5 top-2.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeCls}`}
                  >
                    {item.moderation_status}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between p-3.5 space-y-3">
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-[#23334d]">
                      Listing #{item.property_listing_id} · Photo #{item.id}
                    </p>
                    {item.listing_title && (
                      <p className="truncate text-xs text-slate-600">{item.listing_title}</p>
                    )}
                    {item.category && (
                      <p className="text-[11px] text-[#8090a6]">Category: {item.category}</p>
                    )}
                    {item.moderation_reason && (
                      <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
                        Reason: {item.moderation_reason}
                      </p>
                    )}
                  </div>

                  {isRejectOpen ? (
                    <div className="space-y-2 border-t border-slate-100 pt-2.5">
                      <input
                        type="text"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Required rejection reason (min 3 chars)"
                        maxLength={500}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#087ed9] focus:outline-none"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleConfirmReject(item.id)}
                          className="flex-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                        >
                          {isBusy ? "Rejecting…" : "Confirm Reject"}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setRejectingId(null);
                            setRejectReason("");
                          }}
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 border-t border-slate-100 pt-2.5">
                      {canApprove && item.moderation_status !== "APPROVED" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleApprove(item.id)}
                          data-testid={`approve-media-${item.id}`}
                          className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                        >
                          <CheckCircle2 size={13} />
                          {isBusy ? "Saving…" : "Approve"}
                        </button>
                      )}
                      {canReject && item.moderation_status !== "REJECTED" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setRejectingId(item.id);
                            setRejectReason("");
                          }}
                          data-testid={`reject-media-${item.id}`}
                          className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                        >
                          <XCircle size={13} />
                          Reject
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
