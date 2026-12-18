"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type Draft = {
  content_id: string;
  category: string;
  headline: string;
  summary: string;
  source_name: string;
  source_url: string;
  caption: string;
  hashtags: string;
  review_status: string;
  created_at: string;
};

type ApiResult = { ok: boolean; items?: Draft[]; error?: string; content_id?: string };

async function callAutopilot(action: string, data: Record<string, unknown> = {}): Promise<ApiResult> {
  const response = await fetch("/api/autopilot", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, data }),
  });
  const result = (await response.json()) as ApiResult;
  if (!response.ok || !result.ok) throw new Error(result.error || "Permintaan gagal.");
  return result;
}

export default function AutopilotPage() {
  const [items, setItems] = useState<Draft[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [headline, setHeadline] = useState("");
  const [summary, setSummary] = useState("");
  const [category, setCategory] = useState("Nasional");
  const [sourceName, setSourceName] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [caption, setCaption] = useState("");
  const [hashtags, setHashtags] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const result = await callAutopilot("getReviewQueue");
      setItems(result.items ?? []);
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Gagal memuat antrean.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  async function createDraft(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      await callAutopilot("createDraft", {
        headline, summary, category, source_name: sourceName,
        source_url: sourceUrl, caption, hashtags,
      });
      setHeadline(""); setSummary(""); setSourceName(""); setSourceUrl("");
      setCaption(""); setHashtags("");
      setMessage("Draft berhasil masuk ke antrean review.");
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Gagal membuat draft.");
    } finally {
      setSaving(false);
    }
  }

  async function review(contentId: string, decision: "APPROVED" | "REJECTED") {
    setMessage("");
    try {
      await callAutopilot("reviewDraft", { content_id: contentId, decision, reviewed_by: "admin" });
      setMessage(decision === "APPROVED" ? "Draft disetujui." : "Draft ditolak.");
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Gagal memperbarui review.");
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-8 text-slate-100 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-emerald-400">Nusantara News ID</p>
            <h1 className="mt-2 text-3xl font-bold">AI Autopilot</h1>
            <p className="mt-2 text-sm text-slate-400">Ruang kerja draft berita dan persetujuan redaksi.</p>
          </div>
          <div className="flex gap-3">
            <button onClick={() => void refresh()} className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800">Muat ulang</button>
            <Link href="/admin" className="rounded-lg bg-slate-800 px-4 py-2 text-sm hover:bg-slate-700">Dashboard Admin</Link>
          </div>
        </header>

        {message && <div role="status" className="mb-6 rounded-xl border border-slate-700 bg-slate-900 p-4 text-sm">{message} {message.includes("Unauthorized") && <Link className="ml-2 text-emerald-400 underline" href="/login">Login admin</Link>}</div>}

        <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6">
            <h2 className="text-xl font-semibold">Buat draft berita</h2>
            <p className="mb-5 mt-1 text-sm text-slate-400">Draft akan masuk berstatus PENDING dan belum dipublikasikan.</p>
            <form onSubmit={createDraft} className="space-y-4">
              <div>
                <label htmlFor="headline" className="mb-1 block text-sm font-medium">Judul berita *</label>
                <input id="headline" required maxLength={200} value={headline} onChange={e => setHeadline(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 outline-none focus:border-emerald-500" />
              </div>
              <div>
                <label htmlFor="category" className="mb-1 block text-sm font-medium">Kategori</label>
                <select id="category" value={category} onChange={e => setCategory(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5">
                  {["Nasional","Daerah","Politik","Ekonomi","Olahraga","Teknologi","Pendidikan","Lifestyle"].map(value => <option key={value}>{value}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="summary" className="mb-1 block text-sm font-medium">Ringkasan berita *</label>
                <textarea id="summary" required rows={4} value={summary} onChange={e => setSummary(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 outline-none focus:border-emerald-500" />
              </div>
              <div>
                <label htmlFor="sourceName" className="mb-1 block text-sm font-medium">Nama sumber</label>
                <input id="sourceName" value={sourceName} onChange={e => setSourceName(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5" />
              </div>
              <div>
                <label htmlFor="sourceUrl" className="mb-1 block text-sm font-medium">URL sumber berita *</label>
                <input id="sourceUrl" type="url" required value={sourceUrl} onChange={e => setSourceUrl(e.target.value)} placeholder="https://" className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5" />
              </div>
              <div>
                <label htmlFor="caption" className="mb-1 block text-sm font-medium">Caption Instagram (opsional)</label>
                <textarea id="caption" rows={3} value={caption} onChange={e => setCaption(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5" />
              </div>
              <div>
                <label htmlFor="hashtags" className="mb-1 block text-sm font-medium">Hashtag (opsional)</label>
                <input id="hashtags" value={hashtags} onChange={e => setHashtags(e.target.value)} placeholder="#NusantaraNews" className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5" />
              </div>
              <button disabled={saving} className="w-full rounded-lg bg-emerald-500 px-4 py-3 font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50">{saving ? "Menyimpan..." : "Masukkan ke antrean review"}</button>
            </form>
          </section>

          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold">Antrean review</h2>
                <p className="mt-1 text-sm text-slate-400">Periksa sumber dan isi sebelum menyetujui.</p>
              </div>
              <span className="rounded-full bg-amber-400/10 px-3 py-1 text-sm font-semibold text-amber-300">{items.length} pending</span>
            </div>
            {loading ? <p className="text-sm text-slate-400">Memuat antrean...</p> : items.length === 0 ? <div className="rounded-xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">Belum ada draft menunggu review.</div> : (
              <div className="space-y-4">
                {items.map(item => (
                  <article key={item.content_id} className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-800 px-2 py-1 text-xs text-slate-300">{item.category}</span>
                      <span className="rounded bg-amber-400/10 px-2 py-1 text-xs text-amber-300">PENDING</span>
                    </div>
                    <h3 className="text-lg font-semibold">{item.headline}</h3>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-300">{item.summary}</p>
                    <p className="mt-3 text-xs text-slate-400">Sumber: {item.source_name || "Belum dicantumkan"} · <a href={item.source_url} target="_blank" rel="noreferrer" className="text-emerald-400 underline">Buka sumber</a></p>
                    {item.caption && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-300">{item.caption}</p>}
                    {item.hashtags && <p className="mt-2 text-sm text-emerald-300">{item.hashtags}</p>}
                    <div className="mt-4 flex gap-2">
                      <button onClick={() => void review(item.content_id, "APPROVED")} className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950">Setujui</button>
                      <button onClick={() => void review(item.content_id, "REJECTED")} className="rounded-lg border border-rose-800 px-4 py-2 text-sm font-semibold text-rose-300 hover:bg-rose-950">Tolak</button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
        <p className="mt-6 text-center text-xs text-slate-500">Mode review aktif · Tidak ada konten yang otomatis dipublikasikan ke Instagram.</p>
      </div>
    </main>
  );
}
