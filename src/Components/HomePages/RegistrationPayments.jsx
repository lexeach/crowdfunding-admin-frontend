import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "react-hot-toast";
import { ApiCall } from "../Global/GloblalFunction";
import { FiRefreshCw, FiEye, FiCheck, FiX, FiSave, FiCreditCard } from "react-icons/fi";

const emptyBank = { bank_name: "", account_holder: "", account_number: "", ifsc: "", branch: "" };
const money = (value) => `₹${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dateText = (value) => {
  if (!value) return "—";
  const numeric = Number(value);
  const date = Number.isFinite(numeric) && numeric > 1000000000
    ? new Date(numeric * 1000)
    : new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("en-IN");
};

export default function RegistrationPayments() {
  const { token, adminDetails } = useSelector((state) => state);
  const isMainAdmin = adminDetails?.adminRole === "Admin";
  const [settings, setSettings] = useState({ payment_mode: "gateway", bank_details: emptyBank });
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [filter, setFilter] = useState("pending");
  const [comments, setComments] = useState({});
  const [loadError, setLoadError] = useState("");

  const headers = useMemo(() => ({ "x-access-token": token }), [token]);

  const loadRequests = useCallback(async () => {
    const response = await ApiCall(headers, "/admin/registration-payment-requests", "GET");
    if (response?.data?.status === false) throw new Error(response?.data?.message || "Unable to load payment requests.");
    setRequests(Array.isArray(response?.data?.data) ? response.data.data : []);
    setLoadError("");
  }, [headers]);

  const loadSettings = useCallback(async () => {
    if (!isMainAdmin) return;
    const response = await ApiCall(headers, "/admin/registration-payment-settings", "GET");
    setSettings({
      payment_mode: response?.data?.payment_mode || "gateway",
      bank_details: { ...emptyBank, ...(response?.data?.bank_details || {}) },
    });
  }, [headers, isMainAdmin]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([loadRequests(), loadSettings()]);
    } catch (error) {
      const message = typeof error === "string" ? error : error?.message || "Unable to load registration payment data.";
      setLoadError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [loadRequests, loadSettings]);

  useEffect(() => { refresh(); }, [refresh]);

  const saveSettings = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await ApiCall(headers, "/admin/registration-payment-settings", "POST", settings);
      toast.success(response?.data?.message || "Payment settings saved.");
      await loadSettings();
    } catch (error) {
      toast.error(typeof error === "string" ? error : "Could not save payment settings.");
    } finally { setSaving(false); }
  };

  const reviewRequest = async (request, status) => {
    const comment = comments[request.request_id] || "";
    if (status === "rejected" && !comment.trim()) {
      toast.error("Please enter a rejection reason.");
      return;
    }
    const message = status === "approved"
      ? "Approve this payment? Level 1 will be activated for this user."
      : "Reject this manual registration payment request?";
    if (!window.confirm(message)) return;
    setBusyId(request.request_id);
    try {
      const response = await ApiCall(headers, "/admin/registration-payment-approval", "POST", {
        request_id: request.request_id, status, comment: comment.trim(),
      });
      toast.success(response?.data?.message || "Request updated.");
      await loadRequests();
    } catch (error) {
      toast.error(typeof error === "string" ? error : "Unable to process this request.");
    } finally { setBusyId(""); }
  };

  const openProof = async (requestId) => {
    try {
      const base = process.env.REACT_APP_API_URL;
      const response = await fetch(`${base}/admin/registration-payment-proof/${encodeURIComponent(requestId)}`, {
        headers: { "x-access-token": token },
      });
      if (!response.ok) throw new Error("Payment proof could not be opened.");
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const tab = window.open(url, "_blank", "noopener,noreferrer");
      if (!tab) toast.error("Please allow pop-ups to view the proof.");
      window.setTimeout(() => window.URL.revokeObjectURL(url), 60000);
    } catch (error) { toast.error(error.message || "Unable to open payment proof."); }
  };

  const visibleRequests = requests.filter((item) => filter === "all" || item.status === filter);
  const pendingCount = requests.filter((item) => item.status === "pending").length;

  return (
    <div className="w-full min-w-0 p-3 md:p-5 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-semibold text-gray-800">Level 1 Registration Payments</h1>
          <p className="text-sm text-gray-500 mt-1">Manage the activation payment method and review manual payment requests.</p>
        </div>
        <button onClick={refresh} className="inline-flex items-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm hover:bg-gray-50"><FiRefreshCw /> Refresh</button>
      </div>

      {isMainAdmin && <form onSubmit={saveSettings} className="bg-white border rounded-xl p-4 md:p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-4"><FiCreditCard className="text-indigo-600" /><h2 className="font-semibold text-gray-800">Registration Payment Configuration</h2></div>
        <div className="flex flex-wrap gap-5 mb-4">
          <label className="flex items-center gap-2 text-sm"><input type="radio" name="payment_mode" value="gateway" checked={settings.payment_mode === "gateway"} onChange={() => setSettings((s) => ({ ...s, payment_mode: "gateway" }))} /> Razorpay Gateway</label>
          <label className="flex items-center gap-2 text-sm"><input type="radio" name="payment_mode" value="manual" checked={settings.payment_mode === "manual"} onChange={() => setSettings((s) => ({ ...s, payment_mode: "manual" }))} /> Manual Bank Transfer</label>
        </div>
        {settings.payment_mode === "manual" && <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
          {[ ["bank_name", "Bank Name"], ["account_holder", "Account Holder Name"], ["account_number", "Account Number"], ["ifsc", "IFSC Code"], ["branch", "Branch (optional)"] ].map(([key, label]) => <label key={key} className="text-sm text-gray-600">{label}<input required={key !== "branch"} value={settings.bank_details?.[key] || ""} onChange={(e) => setSettings((s) => ({ ...s, bank_details: { ...s.bank_details, [key]: e.target.value } }))} className="mt-1 w-full rounded-lg border px-3 py-2 text-gray-800 outline-none focus:border-indigo-500" /></label>)}
        </div>}
        <button disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 text-white px-4 py-2 text-sm disabled:opacity-60"><FiSave /> {saving ? "Saving…" : "Save Payment Settings"}</button>
        <p className="text-xs text-gray-500 mt-2">Only the selected payment method will be shown to newly registering users. Existing initiated Razorpay payments can still complete after a method switch.</p>
      </form>}

      {loadError && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">Payment list could not be loaded: {loadError}. Check the backend API and admin access, then select Refresh.</div>}

      <section className="bg-white border rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-semibold text-gray-800">Manual Payment Requests</h2><p className="text-xs text-gray-500 mt-1">{pendingCount} pending request(s) · {requests.length} total request(s)</p></div>
          <select value={filter} onChange={(e) => setFilter(e.target.value)} className="border rounded-lg px-3 py-2 text-sm"><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="all">All requests</option></select>
        </div>
        {loading ? <div className="p-10 text-center text-gray-500">Loading requests…</div> : visibleRequests.length === 0 ? <div className="p-10 text-center text-gray-500">No payment requests found.</div> : <div className="overflow-x-auto">
          <table className="min-w-[1050px] w-full text-sm text-left">
            <thead className="bg-gray-50 text-gray-600"><tr>{["User", "Amount", "Depositor", "UTR / Reference", "Mode", "Payment Date", "Proof", "Status", "Review"].map((x) => <th key={x} className="px-4 py-3 font-medium">{x}</th>)}</tr></thead>
            <tbody className="divide-y">
              {visibleRequests.map((item) => <tr key={item.request_id} className="align-top">
                <td className="px-4 py-3"><div className="font-medium text-gray-800">{item.user_name || item.userid}</div><div className="text-xs text-gray-500">{item.userid}</div><div className="text-xs text-gray-500">{item.user_email || ""}</div><div className="text-[11px] text-gray-400 mt-1">{dateText(item.created_at)}</div></td>
                <td className="px-4 py-3 font-semibold whitespace-nowrap">{money(item.amount)}</td>
                <td className="px-4 py-3">{item.depositor_name || "—"}</td>
                <td className="px-4 py-3 font-mono">{item.transaction_reference || "—"}</td>
                <td className="px-4 py-3">{item.payment_mode || "—"}</td>
                <td className="px-4 py-3 whitespace-nowrap">{item.payment_date ? new Date(item.payment_date).toLocaleDateString("en-IN") : "—"}</td>
                <td className="px-4 py-3"><button onClick={() => openProof(item.request_id)} className="inline-flex items-center gap-1 text-indigo-600 hover:underline"><FiEye /> View</button></td>
                <td className="px-4 py-3"><span className={`inline-block rounded-full px-2 py-1 text-xs capitalize ${item.status === "approved" ? "bg-green-100 text-green-700" : item.status === "rejected" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>{item.status}</span>{item.comment && <div className="text-xs text-gray-500 mt-1 max-w-[160px]">{item.comment}</div>}</td>
                <td className="px-4 py-3 min-w-[220px]">{item.status === "pending" ? <div className="flex flex-col gap-2"><textarea rows="2" value={comments[item.request_id] || ""} onChange={(e) => setComments((s) => ({ ...s, [item.request_id]: e.target.value }))} placeholder="Optional comment / rejection reason" className="w-full border rounded-md p-2 text-xs" /><div className="flex gap-2"><button disabled={busyId === item.request_id} onClick={() => reviewRequest(item, "approved")} className="inline-flex items-center gap-1 rounded-md bg-green-600 text-white px-3 py-1.5 text-xs disabled:opacity-50"><FiCheck /> Approve</button><button disabled={busyId === item.request_id} onClick={() => reviewRequest(item, "rejected")} className="inline-flex items-center gap-1 rounded-md bg-red-600 text-white px-3 py-1.5 text-xs disabled:opacity-50"><FiX /> Reject</button></div></div> : <span className="text-xs text-gray-400">Reviewed</span>}</td>
              </tr>)}
            </tbody>
          </table>
        </div>}
      </section>
    </div>
  );
}
