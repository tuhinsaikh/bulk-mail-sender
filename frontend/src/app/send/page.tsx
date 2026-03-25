"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState, useEffect } from "react";

export default function SendPage() {
    const { data: session, status } = useSession();
    const router = useRouter();

    const [templates, setTemplates] = useState<any[]>([]);
    const [groups, setGroups] = useState<any[]>([]);
    const [contacts, setContacts] = useState<any[]>([]);

    const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
    const [targetType, setTargetType] = useState<"group" | "individuals">("group");
    const [selectedGroupId, setSelectedGroupId] = useState<string>("");
    const [selectedContactIds, setSelectedContactIds] = useState<number[]>([]);
    const [senderType, setSenderType] = useState<"gmail" | "microsoft">("microsoft");

    const [isSending, setIsSending] = useState(false);
    const [jobId, setJobId] = useState<string | null>(null);
    const [jobProgress, setJobProgress] = useState<{ total: number, sent: number, failed: number, status: string } | null>(null);

    useEffect(() => {
        if (status === "unauthenticated") router.push("/api/auth/signin");
        if (status === "authenticated") {
            fetchData();
        }
    }, [status, router]);

    // Live Progress Polling
    useEffect(() => {
        let interval: NodeJS.Timeout;
        if (jobId && jobProgress?.status !== "completed") {
            interval = setInterval(async () => {
                try {
                    const res = await fetch(`http://localhost:8000/send/status/${jobId}`);
                    if (res.ok) {
                        const data = await res.json();
                        setJobProgress(data);
                        if (data.status === "completed") {
                            setIsSending(false);
                            clearInterval(interval);
                        }
                    }
                } catch (e) { }
            }, 1000);
        }
        return () => clearInterval(interval);
    }, [jobId, jobProgress?.status]);

    const fetchData = async () => {
        try {
            const [grpRes, cntRes, tplRes] = await Promise.all([
                fetch("http://localhost:8000/groups/"),
                fetch("http://localhost:8000/contacts/"),
                fetch("http://localhost:8000/templates/")
            ]);
            setGroups(await grpRes.json());
            setContacts(await cntRes.json());
            setTemplates(await tplRes.json());
        } catch (e) {
            console.error(e);
        }
    };

    const handleContactToggle = (id: number) => {
        if (selectedContactIds.includes(id)) {
            setSelectedContactIds(selectedContactIds.filter(c => c !== id));
        } else {
            setSelectedContactIds([...selectedContactIds, id]);
        }
    };

    const handleSend = async () => {
        if (!selectedTemplateId) return alert("Please select a template.");

        let finalContactIds: number[] = [];
        if (targetType === "group") {
            if (!selectedGroupId) return alert("Please select a group.");
            if (selectedGroupId === "all") {
                finalContactIds = contacts.map(c => c.id);
            } else {
                finalContactIds = contacts.filter(c => c.group_id === Number(selectedGroupId)).map(c => c.id);
            }
        } else {
            if (selectedContactIds.length === 0) return alert("Please select at least one contact.");
            finalContactIds = selectedContactIds;
        }

        setIsSending(true);
        try {
            const res = await fetch("http://localhost:8000/send/", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    template_id: Number(selectedTemplateId),
                    contact_ids: finalContactIds,
                    sender_type: senderType,
                    access_token: (session as any)?.accessToken
                })
            });

            if (res.ok) {
                const data = await res.json();
                setJobId(data.job_id);
                setJobProgress({ total: finalContactIds.length, sent: 0, failed: 0, status: "pending" });
            } else {
                const err = await res.json();
                alert(`Error: ${err.detail}`);
                setIsSending(false);
            }
        } catch (e) {
            alert("Network error while trying to send emails.");
            setIsSending(false);
        }
    };

    // Calculate Preview Logic
    const activeTemplate = templates.find(t => t.id === Number(selectedTemplateId));
    let previewContact = contacts[0]; // fallback

    if (targetType === "group" && selectedGroupId) {
        if (selectedGroupId === "all") {
            previewContact = contacts[0];
        } else {
            previewContact = contacts.find(c => c.group_id === Number(selectedGroupId)) || contacts[0];
        }
    } else if (targetType === "individuals" && selectedContactIds.length > 0) {
        previewContact = contacts.find(c => selectedContactIds.includes(c.id)) || contacts[0];
    }

    let previewSubject = activeTemplate?.subject || "No Template Selected";
    let previewBody = activeTemplate?.body || "Select a template on the left to see the message preview here.";

    // Parse attachments from DB
    let previewAttachments: string[] = [];
    if (activeTemplate?.attachments) {
        try {
            previewAttachments = JSON.parse(activeTemplate.attachments);
        } catch (e) { }
    }

    if (previewContact) {
        const nameRegex = /{{name}}/g;
        const customNameRegex = /{{custom_name}}/g;
        const pronounRegex = /{{pronoun}}/g;

        previewSubject = previewSubject
            .replace(nameRegex, previewContact.name)
            .replace(customNameRegex, previewContact.custom_name)
            .replace(pronounRegex, previewContact.pronoun);

        previewBody = previewBody
            .replace(nameRegex, previewContact.name)
            .replace(customNameRegex, previewContact.custom_name)
            .replace(pronounRegex, previewContact.pronoun);
    }

    // Calculate Total Recipients
    let totalRecipients = 0;
    if (targetType === "group" && selectedGroupId) {
        totalRecipients = selectedGroupId === "all" ? contacts.length : contacts.filter(c => c.group_id === Number(selectedGroupId)).length;
    } else if (targetType === "individuals") {
        totalRecipients = selectedContactIds.length;
    }

    if (status === "loading") return <div className="p-8 text-center flex h-screen items-center justify-center bg-[#0B0D14] text-slate-400">Loading authentication...</div>;

    return (
        <div className="min-h-screen bg-[#0B0D14] flex flex-col font-sans selection:bg-indigo-500/30 text-slate-200">
            <header className="bg-[#151824]/80 backdrop-blur-md border-b border-white/5 sticky top-0 z-30 shadow-sm">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex justify-between items-center h-16">
                        <div className="flex items-center gap-4">
                            <Link href="/" className="text-slate-500 hover:text-indigo-400 transition-colors bg-white/5 p-1.5 rounded-lg border border-white/5">
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
                            </Link>
                            <h1 className="text-xl font-bold text-white tracking-tight">Send & Preview</h1>
                        </div>
                    </div>
                </div>
            </header>

            <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

                    {/* Left Column: Settings */}
                    <div className="lg:col-span-1 space-y-6">

                        {/* 1. Template */}
                        <div className="bg-[#151824] rounded-2xl shadow-xl border border-white/5 overflow-hidden">
                            <div className="px-6 py-4 border-b border-white/5 bg-[#1c2030]/30">
                                <h2 className="text-sm font-bold text-white tracking-tight flex items-center gap-2">
                                    <span className="flex-shrink-0 w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center text-xs">1</span>
                                    Select Template
                                </h2>
                            </div>
                            <div className="p-5">
                                <select
                                    value={selectedTemplateId}
                                    onChange={(e) => setSelectedTemplateId(e.target.value)}
                                    className="w-full bg-[#0B0D14] border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-indigo-500 text-sm transition-all shadow-inner"
                                >
                                    <option value="">-- Choose a Saved Template --</option>
                                    {templates.map(t => (
                                        <option key={t.id} value={t.id}>{t.name}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {/* 2. Recipients */}
                        <div className="bg-[#151824] rounded-2xl shadow-xl border border-white/5 overflow-hidden flex flex-col max-h-[400px]">
                            <div className="px-6 py-4 border-b border-white/5 bg-[#1c2030]/30 flex justify-between items-center">
                                <h2 className="text-sm font-bold text-white tracking-tight flex items-center gap-2">
                                    <span className="flex-shrink-0 w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center text-xs">2</span>
                                    Select Recipients
                                </h2>
                            </div>
                            <div className="p-5 border-b border-white/5 flex gap-2">
                                <button
                                    onClick={() => setTargetType("group")}
                                    className={`flex-1 py-2 text-xs font-bold rounded-lg transition-colors border ${targetType === "group" ? "bg-indigo-500/20 border-indigo-500/50 text-indigo-300" : "bg-[#0B0D14] border-white/5 text-slate-500 hover:text-slate-300"}`}
                                >
                                    By Folder
                                </button>
                                <button
                                    onClick={() => setTargetType("individuals")}
                                    className={`flex-1 py-2 text-xs font-bold rounded-lg transition-colors border ${targetType === "individuals" ? "bg-indigo-500/20 border-indigo-500/50 text-indigo-300" : "bg-[#0B0D14] border-white/5 text-slate-500 hover:text-slate-300"}`}
                                >
                                    By Individual
                                </button>
                            </div>
                            <div className="p-5 overflow-y-auto flex-1">
                                {targetType === "group" ? (
                                    <select
                                        value={selectedGroupId}
                                        onChange={(e) => setSelectedGroupId(e.target.value)}
                                        className="w-full bg-[#0B0D14] border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-indigo-500 text-sm transition-all shadow-inner"
                                    >
                                        <option value="">-- Choose a Folder --</option>
                                        <option value="all">📁 All Contacts ({contacts.length})</option>
                                        {groups.map(g => (
                                            <option key={g.id} value={g.id}>📁 {g.name} ({contacts.filter(c => c.group_id === g.id).length})</option>
                                        ))}
                                    </select>
                                ) : (
                                    <div className="space-y-1">
                                        {contacts.map(c => (
                                            <label key={c.id} className="flex items-center gap-3 p-2 hover:bg-white/5 rounded-lg cursor-pointer transition-colors">
                                                <input
                                                    type="checkbox"
                                                    checked={selectedContactIds.includes(c.id)}
                                                    onChange={() => handleContactToggle(c.id)}
                                                    className="w-4 h-4 rounded border-slate-600 bg-slate-800 focus:ring-indigo-500 text-indigo-500 cursor-pointer"
                                                />
                                                <span className="text-sm font-medium text-slate-300">{c.name} <span className="text-xs text-slate-500 font-normal">({c.email})</span></span>
                                            </label>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* 3. Sender Identity */}
                        <div className="bg-[#151824] rounded-2xl shadow-xl border border-white/5 overflow-hidden">
                            <div className="px-6 py-4 border-b border-white/5 bg-[#1c2030]/30">
                                <h2 className="text-sm font-bold text-white tracking-tight flex items-center gap-2">
                                    <span className="flex-shrink-0 w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center text-xs">3</span>
                                    Send From
                                </h2>
                            </div>
                            <div className="p-5 space-y-3">
                                <label className={`flex items-center p-4 border rounded-xl cursor-pointer transition-all ${senderType === "gmail" ? "border-indigo-500/50 bg-indigo-500/10" : "border-white/5 bg-[#0B0D14] hover:bg-white/5"}`}>
                                    <input type="radio" value="gmail" checked={senderType === "gmail"} onChange={(e) => setSenderType(e.target.value as "gmail")} className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 bg-slate-800 border-slate-600" />
                                    <div className="ml-3">
                                        <span className="block text-sm font-bold text-white">Personal Gmail</span>
                                        <span className="block text-xs text-slate-500 mt-0.5">{session?.user?.email}</span>
                                    </div>
                                </label>
                                <label className={`flex items-center p-4 border rounded-xl cursor-pointer transition-all ${senderType === "microsoft" ? "border-indigo-500/50 bg-indigo-500/10" : "border-white/5 bg-[#0B0D14] hover:bg-white/5"}`}>
                                    <input type="radio" value="microsoft" checked={senderType === "microsoft"} onChange={(e) => setSenderType(e.target.value as "microsoft")} className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 bg-slate-800 border-slate-600" />
                                    <div className="ml-3">
                                        <span className="block text-sm font-bold text-white">Microsoft Professional</span>
                                        <span className="block text-xs text-slate-500 mt-0.5">Azure AD Required</span>
                                    </div>
                                </label>
                            </div>
                        </div>

                        <button
                            onClick={handleSend}
                            disabled={isSending || totalRecipients === 0 || !selectedTemplateId}
                            className="w-full bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white px-6 py-4 rounded-xl font-bold text-lg transition-all shadow-[0_0_20px_rgba(99,102,241,0.2)] hover:shadow-[0_0_30px_rgba(99,102,241,0.4)] flex justify-center items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
                            {isSending ? (
                                <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                            ) : (
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" /></svg>
                            )}
                            {isSending ? "Sending..." : `Confirm & Send (${totalRecipients} emails)`}
                        </button>
                    </div>

                    {/* Right Column: Live Preview */}
                    <div className="lg:col-span-2">
                        <div className="bg-[#151824] rounded-2xl shadow-xl border border-white/5 overflow-hidden h-full flex flex-col">
                            <div className="p-4 border-b border-white/5 bg-[#1c2030]/50 flex justify-between items-center">
                                <h2 className="text-sm font-bold text-white flex items-center gap-2 tracking-tight">
                                    <svg className="w-5 h-5 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                                    Live User Preview
                                </h2>
                                {totalRecipients > 0 && <span className="text-xs bg-indigo-500/20 text-indigo-300 px-3 py-1 rounded-full font-bold">Showing preview for 1 of {totalRecipients}</span>}
                            </div>

                            <div className="p-0 flex-1 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] bg-black/40 flex items-start justify-center min-h-[600px] overflow-auto">
                                <div className="bg-[#0B0D14] w-full max-w-2xl mx-8 rounded-xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] border border-white/10 overflow-hidden my-12">
                                    {/* Email Headers View */}
                                    <div className="border-b border-white/5 px-8 py-5 bg-[#151824]/80">
                                        <div className="flex mb-2">
                                            <div className="w-16 text-sm text-slate-500 font-bold tracking-widest uppercase">From:</div>
                                            <div className="text-sm text-slate-300 font-medium">Your Name &lt;{session?.user?.email}&gt;</div>
                                        </div>
                                        <div className="flex mb-3">
                                            <div className="w-16 text-sm text-slate-500 font-bold tracking-widest uppercase">To:</div>
                                            <div className="text-sm text-white font-bold bg-white/5 px-2 py-0.5 rounded flex items-center gap-2">
                                                {previewContact?.name || "Recipient Name"}
                                                <span className="text-slate-400 font-normal text-xs">&lt;{previewContact?.email || "email@example.com"}&gt;</span>
                                            </div>
                                        </div>
                                        <div className="flex mt-4 pt-4 border-t border-white/5">
                                            <div className="text-base text-white font-bold">{previewSubject}</div>
                                        </div>
                                    </div>
                                    <div className="px-8 py-8 text-slate-300 leading-relaxed whitespace-pre-wrap font-serif text-lg">
                                        {previewBody}
                                    </div>

                                    {/* Attachments Preview */}
                                    {previewAttachments.length > 0 && (
                                        <div className="px-8 py-5 border-t border-white/5 bg-[#151824]/50 space-y-4">
                                            <div className="text-xs font-bold text-slate-500 uppercase tracking-widest">Attachments ({previewAttachments.length})</div>
                                            {/* Inline image/GIF previews */}
                                            {previewAttachments.filter(att => /\.(gif|png|jpg|jpeg|webp)$/i.test(att)).map((att, i) => (
                                                <div key={`img-${i}`} className="rounded-xl overflow-hidden border border-white/10 shadow-lg">
                                                    <img src={`http://localhost:8000/uploads/${att}`} alt={att} className="w-full max-h-[300px] object-contain bg-black" />
                                                    <div className="px-4 py-2 bg-[#1c2030] text-xs text-slate-400 font-bold truncate">{att}</div>
                                                </div>
                                            ))}
                                            {/* Non-image attachment chips */}
                                            <div className="flex gap-3 flex-wrap">
                                                {previewAttachments.filter(att => !/\.(gif|png|jpg|jpeg|webp)$/i.test(att)).map((att, i) => (
                                                    <div key={`file-${i}`} className="flex items-center gap-2 border border-white/10 bg-[#1c2030] px-3 py-2 rounded-lg shadow-sm">
                                                        <svg className="w-4 h-4 text-emerald-400" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clipRule="evenodd" /></svg>
                                                        <span className="text-xs font-bold text-slate-300 tracking-tight">{att}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            {/* Progress Modal */}
            {jobId && jobProgress && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
                    <div className="bg-[#151824] border border-white/10 rounded-2xl shadow-2xl overflow-hidden w-full max-w-md p-8 relative">
                        <div className="flex flex-col items-center justify-center text-center">
                            {jobProgress.status === "completed" ? (
                                <div className="w-16 h-16 bg-emerald-500/20 text-emerald-400 rounded-full flex items-center justify-center mb-6 shadow-[0_0_30px_rgba(16,185,129,0.2)]">
                                    <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
                                </div>
                            ) : (
                                <svg className="animate-spin w-12 h-12 text-indigo-500 mb-6 drop-shadow-[0_0_15px_rgba(99,102,241,0.5)]" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                            )}

                            <h2 className="text-2xl font-bold text-white mb-2">
                                {jobProgress.status === "completed" ? "Sending Complete" : "Dispatching Invitations..."}
                            </h2>
                            <p className="text-slate-400 text-sm mb-8">Please do not close this window while the system is processing.</p>

                            {/* Progress Bar */}
                            <div className="w-full bg-[#0B0D14] rounded-full h-3 mb-3 overflow-hidden border border-white/5 relative">
                                <div
                                    className="bg-gradient-to-r from-indigo-500 to-purple-500 h-3 rounded-full transition-all duration-500 ease-out shadow-[0_0_10px_rgba(99,102,241,0.5)]"
                                    style={{ width: `${Math.max(5, ((jobProgress.sent + jobProgress.failed) / jobProgress.total) * 100)}%` }}
                                ></div>
                            </div>

                            {/* Stats */}
                            <div className="flex justify-between w-full text-sm font-bold mt-4">
                                <div className="text-slate-300">
                                    <span className="text-emerald-400 text-lg mr-2">{jobProgress.sent}</span>
                                    Delivered
                                </div>
                                <div className="text-slate-300">
                                    <span className="text-red-400 text-lg mr-2">{jobProgress.failed}</span>
                                    Failed
                                </div>
                                <div className="text-slate-500">
                                    <span className="text-lg mr-2">{jobProgress.total}</span>
                                    Total
                                </div>
                            </div>

                            {jobProgress.status === "completed" && (
                                <button
                                    onClick={() => { setJobId(null); setJobProgress(null); }}
                                    className="mt-8 w-full bg-white/10 hover:bg-white/20 text-white font-bold py-3.5 rounded-xl transition-colors shadow-sm"
                                >
                                    Close Window
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
