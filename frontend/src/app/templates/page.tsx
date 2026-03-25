"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState, useEffect } from "react";

export default function TemplatesPage() {
    const { data: session, status } = useSession();
    const router = useRouter();

    const [templateName, setTemplateName] = useState("Untitled Template");
    const [subject, setSubject] = useState("Invitation to our Wedding - {{custom_name}}");
    const [body, setBody] = useState("{{pronoun}} {{custom_name}},\n\nWe are thrilled to invite you to celebrate our wedding...\n\nPlease find the calendar invite attached.\n\nWarm regards,\nJohn & Jane");
    const [attachmentsList, setAttachmentsList] = useState<{ name: string, url: string, file?: File }[]>([]);

    const [templates, setTemplates] = useState<any[]>([]);
    const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (status === "unauthenticated") {
            router.push("/api/auth/signin");
        }
        if (status === "authenticated") {
            fetchTemplates();
        }
    }, [status, router]);

    const fetchTemplates = async () => {
        try {
            const res = await fetch("http://localhost:8000/templates/");
            if (res.ok) {
                const data = await res.json();
                setTemplates(data);
            }
        } catch (e) {
            console.error("Failed to fetch templates");
        }
    };

    const handleSaveTemplate = async () => {
        setIsSaving(true);
        try {
            const res = await fetch("http://localhost:8000/templates/", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: templateName || "Untitled Template",
                    subject: subject,
                    body: body,
                    attachments: JSON.stringify(attachmentsList.map(f => f.name))
                })
            });
            if (res.ok) {
                alert("Template saved to database successfully!");
                fetchTemplates();
            }
            else {
                const err = await res.json();
                alert("Error saving: " + (err.detail || "Unknown error"));
            }
        } catch (e) {
            alert("Network error. Backend might be offline.");
        }
        setIsSaving(false);
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            const files = Array.from(e.target.files);
            for (const file of files) {
                try {
                    const formData = new FormData();
                    formData.append("file", file);
                    const res = await fetch("http://localhost:8000/upload/", {
                        method: "POST",
                        body: formData
                    });
                    if (res.ok) {
                        const data = await res.json();
                        setAttachmentsList(prev => [...prev, { name: data.filename, url: data.url }]);
                    }
                } catch (err) {
                    console.error("Upload failed", err);
                }
            }
        }
    };

    const handleDragStart = (e: React.DragEvent<HTMLDivElement>, variable: string) => {
        e.dataTransfer.setData("text/plain", variable);
        e.dataTransfer.effectAllowed = "copy";
    };

    if (status === "loading") return <div className="p-8 text-center flex h-screen items-center justify-center bg-[#0B0D14] text-slate-400">Loading authentication...</div>;

    return (
        <div className="min-h-screen bg-[#0B0D14] flex flex-col font-sans selection:bg-indigo-500/30">
            <header className="bg-[#151824]/80 backdrop-blur-md border-b border-white/5 sticky top-0 z-30 shadow-sm">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex justify-between items-center h-16">
                        <div className="flex items-center gap-4">
                            <Link href="/" className="text-slate-500 hover:text-indigo-400 transition-colors bg-white/5 p-1.5 rounded-lg border border-white/5">
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
                            </Link>
                            <h1 className="text-xl font-bold text-white tracking-tight">Email Builder</h1>
                        </div>
                        <div className="flex items-center gap-4">
                            <span className="text-sm font-medium text-slate-400 hidden sm:block">{session?.user?.email}</span>

                            <div className="relative group">
                                <button className="bg-[#232738] border border-white/10 text-slate-300 hover:bg-[#2a2f42] hover:text-white px-5 py-2.5 rounded-xl font-medium text-sm transition-all shadow-sm flex items-center gap-2">
                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>
                                    Load Template
                                </button>
                                <div className="absolute hidden group-hover:block top-full right-0 mt-2 w-64 bg-slate-800 border border-slate-600 rounded-lg shadow-2xl z-50 overflow-hidden">
                                    {templates.length === 0 ? (
                                        <div className="p-4 text-xs text-slate-400 text-center">No saved templates</div>
                                    ) : (
                                        <ul className="max-h-64 overflow-auto divide-y divide-slate-700">
                                            {templates.map(t => (
                                                <li key={t.id} onClick={() => {
                                                    setSubject(t.subject);
                                                    setBody(t.body);
                                                    setTemplateName(t.name);
                                                    setSelectedTemplateId(t.id);
                                                    // Optional: if you parse attachments, you can mock files or set an indicator here.
                                                }} className="p-3 hover:bg-slate-700 cursor-pointer transition-colors block text-left w-full">
                                                    <div className="font-bold text-slate-200 text-sm">{t.name}</div>
                                                    <div className="text-xs text-slate-400 truncate mt-1">{t.subject}</div>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            </div>

                            <button
                                onClick={handleSaveTemplate}
                                disabled={isSaving}
                                className="bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2.5 rounded-xl font-semibold text-sm transition-all shadow-[0_0_15px_rgba(99,102,241,0.2)] hover:shadow-[0_0_20px_rgba(99,102,241,0.4)] flex items-center gap-2 disabled:opacity-50">
                                {isSaving ? (
                                    <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                                ) : (
                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" /></svg>
                                )}
                                {isSaving ? "Saving..." : "Save Template"}
                            </button>
                        </div>
                    </div>
                </div>
            </header>

            <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col lg:flex-row gap-8">

                {/* Main Editor Section */}
                <div className="flex-1 space-y-5">

                    {/* Template Name Card */}
                    <div className="bg-[#151824] rounded-2xl shadow-sm border border-white/5 overflow-hidden transition-all focus-within:border-indigo-500/50 focus-within:shadow-[0_0_20px_rgba(99,102,241,0.1)]">
                        <div className="px-6 py-3 border-b border-white/5 bg-[#1c2030]/30 flex justify-between items-center">
                            <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Template Internal Name</h2>
                        </div>
                        <div className="px-6 py-4">
                            <input
                                type="text"
                                value={templateName}
                                onChange={(e) => setTemplateName(e.target.value)}
                                className="w-full text-base px-0 py-1 border-0 border-b-2 border-transparent hover:border-white/10 focus:border-indigo-500 focus:ring-0 bg-transparent outline-none transition-colors font-bold text-indigo-300 placeholder-slate-600 cursor-text"
                                placeholder="e.g. Draft 1..."
                            />
                        </div>
                    </div>

                    {/* Subject Line Card */}
                    <div className="bg-[#151824] rounded-2xl shadow-xl border border-white/5 overflow-hidden transition-all focus-within:border-indigo-500/50 focus-within:shadow-[0_0_20px_rgba(99,102,241,0.1)]">
                        <div className="px-6 py-4 border-b border-white/5 bg-[#1c2030]/30 flex justify-between items-center">
                            <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Subject Line</h2>
                        </div>
                        <div className="p-6">
                            <input
                                type="text"
                                value={subject}
                                onChange={(e) => setSubject(e.target.value)}
                                className="w-full text-lg px-0 py-2 border-0 border-b-2 border-transparent hover:border-white/10 focus:border-indigo-500 focus:ring-0 bg-transparent outline-none transition-colors font-medium text-white placeholder-slate-600 cursor-text"
                                placeholder="Drag tags here or type a subject..."
                            />
                        </div>
                    </div>

                    {/* Email Body Card */}
                    <div className="bg-[#151824] rounded-2xl shadow-xl border border-white/5 overflow-hidden transition-all focus-within:border-indigo-500/50 focus-within:shadow-[0_0_20px_rgba(99,102,241,0.1)] flex flex-col min-h-[500px]">
                        <div className="px-4 py-3 border-b border-white/5 bg-[#1c2030]/30 flex justify-between items-center">
                            <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest px-2">Message Body</h2>

                            <div className="flex items-center gap-1 bg-black/20 border border-white/5 rounded-lg p-1">
                                <button className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded transition-colors" title="Bold"><strong className="font-serif">B</strong></button>
                                <button className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded transition-colors italic" title="Italic"><span className="font-serif">I</span></button>
                                <button className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded transition-colors underline" title="Underline"><span className="font-serif">U</span></button>
                                <div className="w-px h-5 bg-white/10 mx-1"></div>
                                <label className="p-1.5 px-3 text-slate-300 hover:text-white hover:bg-white/10 rounded transition-colors flex items-center gap-2 text-xs font-bold tracking-wide cursor-pointer">
                                    <svg className="w-4 h-4 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" /></svg>
                                    Attach Media
                                    <input type="file" className="hidden" multiple onChange={handleFileChange} />
                                </label>
                            </div>
                        </div>
                        <div className="p-6 flex-1 flex flex-col relative bg-[#10121a]/30">
                            <textarea
                                value={body}
                                onChange={(e) => setBody(e.target.value)}
                                className="flex-1 w-full bg-transparent outline-none text-slate-200 resize-none font-sans leading-relaxed tracking-wide placeholder-slate-600"
                                placeholder="Start typing your beautiful invitation here... Drag and drop tags from the right sidebar directly into this box!"
                            ></textarea>
                        </div>

                        {/* Attachments Area */}
                        <div className="px-6 py-4 border-t border-white/5 bg-[#151824]">
                            <div className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-4">Loaded Attachments</div>
                            <div className="flex flex-wrap gap-3">
                                {attachmentsList.length === 0 && (
                                    <span className="text-sm text-slate-600 italic">No files attached yet.</span>
                                )}
                                {attachmentsList.map((att, i) => {
                                    const isImage = /\.(gif|png|jpg|jpeg|webp)$/i.test(att.name);
                                    return (
                                        <div key={i} className="flex flex-col items-center gap-2 bg-[#1c2030] border border-white/5 hover:border-white/10 transition-colors rounded-xl p-3 shadow-sm group relative">
                                            {isImage && (
                                                <img src={att.url} alt={att.name} className="w-24 h-24 object-cover rounded-lg border border-white/10" />
                                            )}
                                            <div className="flex items-center gap-2">
                                                <div className="bg-blue-500/10 p-1.5 rounded-lg border border-blue-500/20">
                                                    <svg className="w-4 h-4 text-blue-400" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clipRule="evenodd" /></svg>
                                                </div>
                                                <span className="text-xs text-slate-200 font-semibold tracking-tight max-w-[120px] truncate">{att.name}</span>
                                                <button onClick={() => setAttachmentsList(prev => prev.filter((_, idx) => idx !== i))} className="text-slate-500 hover:text-red-400 font-bold transition-colors">
                                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Sidebar */}
                <div className="w-full lg:w-[340px] flex flex-col gap-6">
                    {/* Dynamic Variables */}
                    <div className="bg-[#151824] rounded-2xl shadow-xl border border-indigo-500/20 overflow-hidden text-slate-300 relative">
                        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-indigo-500 to-transparent"></div>
                        <div className="p-6 border-b border-white/5 bg-[#1c2030]/50">
                            <h3 className="text-xs font-bold text-white uppercase tracking-widest flex items-center gap-2">
                                <svg className="w-4 h-4 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                                Smart Tags
                            </h3>
                            <p className="text-xs text-slate-400 mt-3 leading-relaxed font-medium">Drag & drop these variables into your subject or email body to instantly personalize the message.</p>
                        </div>
                        <div className="p-6 space-y-4 bg-[#10121a]/20">

                            {/* Variable Item */}
                            <div
                                draggable
                                onDragStart={(e) => handleDragStart(e, '{{name}}')}
                                className="group p-4 rounded-xl border border-white/5 bg-white/5 hover:bg-indigo-500/20 hover:border-indigo-500/40 hover:-translate-y-1 transition-all cursor-grab active:cursor-grabbing flex items-start gap-4 shadow-sm"
                            >
                                <div className="mt-0.5 p-1.5 rounded-lg bg-black/40 border border-white/5 group-hover:border-indigo-500/50 text-slate-400 group-hover:text-indigo-300 transition-all shadow-inner">
                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
                                </div>
                                <div className="flex-1">
                                    <div className="font-mono text-sm font-bold text-white mb-1 tracking-tight">{'{{name}}'}</div>
                                    <div className="text-xs text-slate-400 group-hover:text-indigo-200/90 leading-snug font-medium">The recipient's full formal name.</div>
                                </div>
                            </div>

                            {/* Variable Item */}
                            <div
                                draggable
                                onDragStart={(e) => handleDragStart(e, '{{custom_name}}')}
                                className="group p-4 rounded-xl border border-white/5 bg-white/5 hover:bg-indigo-500/20 hover:border-indigo-500/40 hover:-translate-y-1 transition-all cursor-grab active:cursor-grabbing flex items-start gap-4 shadow-sm"
                            >
                                <div className="mt-0.5 p-1.5 rounded-lg bg-black/40 border border-white/5 group-hover:border-indigo-500/50 text-slate-400 group-hover:text-indigo-300 transition-all shadow-inner">
                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
                                </div>
                                <div className="flex-1">
                                    <div className="font-mono text-sm font-bold text-white mb-1 tracking-tight">{'{{custom_name}}'}</div>
                                    <div className="text-xs text-slate-400 group-hover:text-indigo-200/90 leading-snug font-medium">Their friendly nickname (e.g. "Amit Da").</div>
                                </div>
                            </div>

                            {/* Variable Item */}
                            <div
                                draggable
                                onDragStart={(e) => handleDragStart(e, '{{pronoun}}')}
                                className="group p-4 rounded-xl border border-white/5 bg-white/5 hover:bg-indigo-500/20 hover:border-indigo-500/40 hover:-translate-y-1 transition-all cursor-grab active:cursor-grabbing flex items-start gap-4 shadow-sm"
                            >
                                <div className="mt-0.5 p-1.5 rounded-lg bg-black/40 border border-white/5 group-hover:border-indigo-500/50 text-slate-400 group-hover:text-indigo-300 transition-all shadow-inner">
                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
                                </div>
                                <div className="flex-1">
                                    <div className="font-mono text-sm font-bold text-white mb-1 tracking-tight">{'{{pronoun}}'}</div>
                                    <div className="text-xs text-slate-400 group-hover:text-indigo-200/90 leading-snug font-medium">Dear, Mr., Mrs., Dr. etc..</div>
                                </div>
                            </div>

                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
