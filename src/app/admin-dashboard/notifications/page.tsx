"use client";

import { toast } from "@/lib/notify";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Eye, Loader2, Megaphone, RefreshCw, Send, Tag, TriangleAlert } from "lucide-react";
import { useAdminAuth } from "@/context/admin-auth-context";
import { AdminShell } from "@/components/dashboard/admin-shell";
import {
  Card,
  EmptyState,
  Modal,
  Notice,
  btnPrimary,
  btnSecondary,
  fmtDateTime,
  inputCls,
  selectCls,
  useActor,
} from "@/components/subscriptions/ui";
import {
  createAdminNotificationCampaign,
  fetchAll,
  listAdminNotificationCampaigns,
  listAdminNotificationDeliveries,
  listAdminUsers,
  retryAdminNotificationFailures,
  type AdminNotificationCampaign,
  type AdminNotificationDelivery,
  type AdminUserRow,
} from "@/lib/api/admin";
import { errorMessage } from "@/lib/api/client";
import {
  RULE_INFO,
  getRules,
  saveRules,
  type Audience,
  type NotificationKind,
  type NotificationRules,
  type RuleKey,
} from "@/lib/notifications";

const KINDS: { value: NotificationKind; label: string; icon: typeof Megaphone }[] = [
  { value: "announcement", label: "Announcement", icon: Megaphone },
  { value: "offer", label: "Offer", icon: Tag },
  { value: "alert", label: "Alert", icon: TriangleAlert },
];

const blank = {
  title: "",
  message: "",
  kind: "announcement" as NotificationKind,
  audience: "all" as Audience,
  userId: "",
  link: "",
  sendPush: true,
  sendEmail: true,
};

export default function NotificationsPage() {
  const { actor } = useActor();
  const { hasPermission } = useAdminAuth();
  const canManage = hasPermission("notifications.send");
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [campaigns, setCampaigns] = useState<AdminNotificationCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [retryingId, setRetryingId] = useState<number | null>(null);
  const [inspectCampaign, setInspectCampaign] = useState<AdminNotificationCampaign | null>(null);
  const [deliveries, setDeliveries] = useState<AdminNotificationDelivery[]>([]);
  const [deliveriesLoading, setDeliveriesLoading] = useState(false);
  const [form, setForm] = useState(blank);
  const [error, setError] = useState("");
  const [rules, setRules] = useState<NotificationRules | null>(null);
  const [rulesError, setRulesError] = useState("");

  const loadData = useCallback(async () => {
    try {
      const [userList, campPage] = await Promise.all([
        fetchAll(listAdminUsers, {}, 5).catch(() => [] as AdminUserRow[]),
        listAdminNotificationCampaigns({ page_size: 50 }),
      ]);
      setUsers(userList.filter((u) => u.status === "active"));
      setCampaigns(campPage.items);
    } catch {
      /* Ignore initial load errors for read-only accounts */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setRules(getRules());
    void loadData();
  }, [loadData]);

  const set = <K extends keyof typeof blank>(k: K, v: (typeof blank)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const target = users.find((u) => String(u.user_id) === form.userId);
  const reach = useMemo(() => {
    if (form.audience === "all") return users.length;
    if (form.audience === "user") return target ? 1 : 0;
    const roleMap: Record<string, string> = { owner: "OWNER", buyer: "BUYER", dealer: "BROKER" };
    return users.filter((u) => u.current_role === roleMap[form.audience]).length;
  }, [users, form.audience, target]);

  const send = async () => {
    if (!actor || !canManage) return;
    setError("");
    if (!form.sendPush && !form.sendEmail) {
      setError("Select at least one delivery channel (Push Notifications or Email Notifications).");
      return;
    }
    if (!form.title.trim() || !form.message.trim()) {
      setError("Title and message are required.");
      return;
    }
    if (form.audience === "user" && !target) {
      setError("Select a target user.");
      return;
    }
    setSending(true);
    try {
      const target_type = form.audience === "all" ? "ALL" : form.audience === "user" ? "USERS" : "ROLE";
      const target_role =
        form.audience === "owner" ? "OWNER" : form.audience === "buyer" ? "BUYER" : form.audience === "dealer" ? "BROKER" : undefined;
      await createAdminNotificationCampaign({
        title: form.title.trim(),
        message: form.message.trim(),
        kind: form.kind.toUpperCase() as "ANNOUNCEMENT" | "OFFER" | "ALERT",
        target_type,
        target_role,
        user_ids: form.audience === "user" && target ? [target.user_id] : [],
        send_push: form.sendPush,
        send_email: form.sendEmail,
        link: form.link.trim() || undefined,
      });
      setForm(blank);
      toast.success("Notification queued for delivery.");
      await loadData();
    } catch (e) {
      setError(errorMessage(e, "Could not send notification."));
    } finally {
      setSending(false);
    }
  };

  const openDeliveries = async (c: AdminNotificationCampaign) => {
    setInspectCampaign(c);
    setDeliveriesLoading(true);
    try {
      const res = await listAdminNotificationDeliveries(c.id);
      setDeliveries(res.items);
    } catch (e) {
      toast.error(errorMessage(e, "Could not load delivery records."));
      setDeliveries([]);
    } finally {
      setDeliveriesLoading(false);
    }
  };

  const retryFailed = async (c: AdminNotificationCampaign) => {
    setRetryingId(c.id);
    try {
      const res = await retryAdminNotificationFailures(c.id);
      toast.success(`Retried ${res.attempted} failed deliveries (${res.queued} queued).`);
      await loadData();
      if (inspectCampaign?.id === c.id) {
        const dRes = await listAdminNotificationDeliveries(c.id);
        setDeliveries(dRes.items);
        setInspectCampaign(res.campaign);
      }
    } catch (e) {
      toast.error(errorMessage(e, "Could not retry failed notifications."));
    } finally {
      setRetryingId(null);
    }
  };

  const toggleRule = (k: RuleKey, v: boolean) => {
    if (!actor || !rules) return;
    const next = { ...rules, [k]: v };
    setRules(next);
    saveRules(next, actor);
  };

  const KindIcon = KINDS.find((k) => k.value === form.kind)!.icon;

  return (
    <AdminShell section="Management" title="Notifications">
      {!canManage && <Notice tone="warn">Read-only: sending notifications requires a Super Admin or Operations Manager.</Notice>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card className="p-5">
          <h2 className="text-sm font-extrabold text-[#1f2e48]">Send a notification</h2>
          <p className="mt-1 text-xs text-[#8896aa]">Broadcasts to registered mobile devices (Push) and/or verified email addresses (Email).</p>
          <fieldset disabled={!canManage || sending} className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-[#344560]">Audience</span>
              <select className={`${selectCls} w-full`} value={form.audience} onChange={(e) => set("audience", e.target.value as Audience)}>
                <option value="all">All users</option>
                <option value="buyer">All buyers</option>
                <option value="owner">All owners</option>
                <option value="dealer">All dealers</option>
                <option value="user">One specific user</option>
              </select>
            </label>
            {form.audience === "user" ? (
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-[#344560]">User</span>
                <select className={`${selectCls} w-full`} value={form.userId} onChange={(e) => set("userId", e.target.value)}>
                  <option value="">Choose a user…</option>
                  {users.map((u) => (
                    <option key={u.user_id} value={String(u.user_id)}>
                      {u.display_name || `User #${u.user_id}`} · {u.current_role || "BUYER"} · ID #{u.user_id}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-[#344560]">Type</span>
                <select className={`${selectCls} w-full`} value={form.kind} onChange={(e) => set("kind", e.target.value as NotificationKind)}>
                  {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                </select>
              </label>
            )}
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-bold text-[#344560]">Title</span>
              <input className={inputCls} maxLength={160} value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Festive offer on owner plans" />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-bold text-[#344560]">Message</span>
              <textarea className={inputCls} rows={3} maxLength={1000} value={form.message} onChange={(e) => set("message", e.target.value)} />
            </label>
            <div className="sm:col-span-2 flex flex-wrap gap-5 rounded-xl border border-[#e2e8f2] bg-[#fbfcfe] px-3.5 py-2.5">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-[#24324b]">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[#087ed9]"
                  checked={form.sendPush}
                  onChange={(e) => set("sendPush", e.target.checked)}
                />
                Push Notifications
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-[#24324b]">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[#087ed9]"
                  checked={form.sendEmail}
                  onChange={(e) => set("sendEmail", e.target.checked)}
                />
                Email Notifications
              </label>
            </div>
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-bold text-[#344560]">Link <span className="font-normal text-[#94a1b5]">optional</span></span>
              <input className={inputCls} value={form.link} onChange={(e) => set("link", e.target.value)} placeholder="/pricing" />
            </label>
          </fieldset>

          <div className="mt-4 rounded-2xl border border-[#eef1f6] bg-[#fafbfe] p-3">
            <div className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#a9b3c5]">Preview</div>
            <div className="flex gap-3 rounded-xl bg-white p-3 shadow-sm">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-[#087ed9]"><KindIcon size={15} /></span>
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900">{form.title || "Title"}</div>
                <div className="text-xs text-slate-500">{form.message || "Message"}</div>
              </div>
            </div>
            <p className="mt-2 text-[11px] text-[#8896aa]">
              Reaches {reach} active account{reach === 1 ? "" : "s"} via{" "}
              {[form.sendPush && "Push", form.sendEmail && "Email"].filter(Boolean).join(" + ") || "no channels selected"}.
            </p>
          </div>

          {error && <p className="mt-3 text-xs font-semibold text-red-600">{error}</p>}
          <div className="mt-4 flex justify-end">
            <button type="button" className={btnPrimary} onClick={() => void send()} disabled={!canManage || sending}>
              {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} {sending ? "Queuing…" : "Send notification"}
            </button>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="text-sm font-extrabold text-[#1f2e48]">Automatic notifications</h2>
          <p className="mt-1 text-xs text-[#8896aa]">Generated from live activity. Turning one off hides it for everyone immediately.</p>
          {rules && (
            <ul className="mt-4 divide-y divide-[#f1f4f9]">
              {(Object.keys(RULE_INFO) as RuleKey[]).map((k) => (
                <li key={k} className="flex items-start justify-between gap-4 py-3">
                  <div>
                    <div className="text-xs font-bold text-[#24324b]">{RULE_INFO[k].label}</div>
                    <div className="text-[11px] text-[#8896aa]">{RULE_INFO[k].desc} · {RULE_INFO[k].who}</div>
                    {k === "subscriptionExpiring" && rules.subscriptionExpiring && (
                      <label className="mt-2 flex items-center gap-2 text-[11px] text-[#4b5b74]">
                        Remind
                        <input
                          type="number"
                          min={1}
                          max={60}
                          disabled={!canManage}
                          className="w-16 rounded-lg border border-[#e2e8f2] px-2 py-1 text-xs"
                          value={rules.expiringDays}
                          onChange={(e) => setRules({ ...rules, expiringDays: Number(e.target.value) })}
                          onBlur={() => {
                            if (!actor) return;
                            try {
                              saveRules(rules, actor);
                              setRulesError("");
                            } catch (err) {
                              setRulesError(err instanceof Error ? err.message : "Invalid value");
                            }
                          }}
                        />
                        days before expiry
                      </label>
                    )}
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={rules[k]}
                    aria-label={RULE_INFO[k].label}
                    disabled={!canManage}
                    onClick={() => toggleRule(k, !rules[k])}
                    className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50 ${rules[k] ? "bg-[#087ed9]" : "bg-[#d5dce8]"}`}
                  >
                    <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${rules[k] ? "left-[22px]" : "left-0.5"}`} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {rulesError && <p className="text-xs font-semibold text-red-600">{rulesError}</p>}
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-[#f1f4f9] px-5 py-4">
          <h2 className="text-sm font-extrabold text-[#1f2e48]">Sent notifications ({campaigns.length})</h2>
        </div>
        {loading ? (
          <div className="p-6 text-xs text-[#8896aa]">Loading notification campaigns…</div>
        ) : campaigns.length === 0 ? (
          <EmptyState title="Nothing sent yet" hint="Notifications you send appear here with Push & Email delivery tracking." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-xs">
              <thead className="bg-[#fafbfe] text-[10px] font-extrabold uppercase tracking-wider text-[#94a1b5]">
                <tr><th className="px-5 py-3">Notification</th><th className="px-3 py-3">Target</th><th className="px-3 py-3">Channels & Delivery</th><th className="px-3 py-3">Created</th><th className="px-3 py-3">Status</th><th className="px-5 py-3 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-[#f1f4f9]">
                {campaigns.map((n) => {
                  const totalFailed = n.stats.push_failed + n.stats.email_failed;
                  return (
                    <tr key={n.id}>
                      <td className="px-5 py-3">
                        <div className="font-bold text-[#1f2e48]">{n.title}</div>
                        <div className="max-w-md truncate text-[11px] text-[#8090a6]">{n.message}</div>
                        <div className="text-[10px] uppercase text-[#a1adbd]">{n.kind}{n.link ? ` · ${n.link}` : ""}</div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-[#24324b]">{n.target_type === "ALL" ? "All users" : n.target_type === "ROLE" ? `Role: ${n.target_role}` : `${n.total_recipients} user(s)`}</div>
                        <div className="text-[11px] text-[#8090a6]">{n.total_recipients} recipients</div>
                      </td>
                      <td className="px-3 py-3 text-[11px]">
                        {n.send_push && (
                          <div>Push: {n.stats.push_sent + n.stats.push_delivered}/{n.stats.push_total} sent{n.stats.push_failed ? ` (${n.stats.push_failed} failed)` : ""}</div>
                        )}
                        {n.send_email && (
                          <div>Email: {n.stats.email_sent}/{n.stats.email_total} sent{n.stats.email_failed ? ` (${n.stats.email_failed} failed)` : ""}</div>
                        )}
                      </td>
                      <td className="px-3 py-3">{fmtDateTime(n.created_at)}</td>
                      <td className="px-3 py-3">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          n.status === "SENT" ? "bg-[#eaf9f0] text-[#1ca569]" : n.status === "FAILED" ? "bg-red-50 text-red-600" : "bg-sky-50 text-[#087ed9]"
                        }`}>
                          {n.status}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-1.5">
                          <button type="button" className={btnSecondary} onClick={() => void openDeliveries(n)}>
                            <Eye size={13} /> Status
                          </button>
                          {canManage && totalFailed > 0 && (
                            <button
                              type="button"
                              className={btnSecondary}
                              disabled={retryingId === n.id}
                              onClick={() => void retryFailed(n)}
                            >
                              {retryingId === n.id ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} Retry failed
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {inspectCampaign && (
        <Modal
          open
          wide
          onClose={() => setInspectCampaign(null)}
          title={`Delivery Status: ${inspectCampaign.title}`}
          footer={
            canManage && (inspectCampaign.stats.push_failed + inspectCampaign.stats.email_failed) > 0 ? (
              <button
                type="button"
                className={btnPrimary}
                disabled={retryingId === inspectCampaign.id}
                onClick={() => void retryFailed(inspectCampaign)}
              >
                <RefreshCw size={13} /> Retry failed deliveries
              </button>
            ) : undefined
          }
        >
          {deliveriesLoading ? (
            <div className="py-6 text-xs text-[#8896aa]">Loading recipient delivery statuses…</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#fafbfe] text-[10px] font-extrabold uppercase text-[#94a1b5]">
                  <tr><th className="px-3 py-2">User</th><th className="px-3 py-2">Channel</th><th className="px-3 py-2">Target</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Details</th></tr>
                </thead>
                <tbody className="divide-y divide-[#f1f4f9]">
                  {deliveries.map((d) => (
                    <tr key={d.id}>
                      <td className="px-3 py-2 font-semibold">{d.user_name} (#{d.user_id})</td>
                      <td className="px-3 py-2">{d.channel}</td>
                      <td className="px-3 py-2 text-[#6f7e95]">{d.recipient_ref || "—"}</td>
                      <td className="px-3 py-2 font-bold">{d.status}</td>
                      <td className="px-3 py-2 text-[#6f7e95]">{d.error_reason || d.provider_ref || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Modal>
      )}
    </AdminShell>
  );
}
