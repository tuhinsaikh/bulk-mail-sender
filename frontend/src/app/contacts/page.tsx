"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState, useEffect, useRef } from "react";

export default function ContactsPage() {
    const { status } = useSession();
    const router = useRouter();

    const [groups, setGroups] = useState<any[]>([]);
    const [contacts, setContacts] = useState<any[]>([]);
    const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);

    // Multi-Select
    const [selectedContactIds, setSelectedContactIds] = useState<number[]>([]);

    // Search
    const [searchQuery, setSearchQuery] = useState("");

    // Modals & States
    const [showGroupModal, setShowGroupModal] = useState(false);
    const [newGroupName, setNewGroupName] = useState("");

    // Group Editing
    const [editingGroupId, setEditingGroupId] = useState<number | null>(null);
    const [editGroupNameValue, setEditGroupNameValue] = useState("");

    // Contact Editing/Creation
    const [showManualModal, setShowManualModal] = useState(false);
    const [editingContact, setEditingContact] = useState<any | null>(null);
    const [contactForm, setContactForm] = useState({ name: '', email: '', custom_name: '', pronoun: 'Dear', group_id: '' as string | number });

    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (status === "unauthenticated") router.push("/api/auth/signin");
        if (status === "authenticated") {
            fetchGroups();
            fetchContacts();
        }
    }, [status, router]);

    const fetchGroups = async () => {
        const res = await fetch("http://localhost:8000/groups/");
        try {
            const data = await res.json();
            setGroups(data);
        } catch (e) {
            console.error("Failed to parse groups");
        }
    };

    const fetchContacts = async () => {
        const res = await fetch("http://localhost:8000/contacts/");
        try {
            const data = await res.json();
            setContacts(data);
        } catch (e) {
            console.error("Failed to parse contacts");
        }
    };

    // --- GROUP LOGIC ---
    const handleCreateGroup = async () => {
        if (!newGroupName.trim()) return;
        const res = await fetch("http://localhost:8000/groups/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: newGroupName })
        });
        if (res.ok) {
            setNewGroupName("");
            setShowGroupModal(false);
            fetchGroups();
        }
    };

    const handleUpdateGroup = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingGroupId || !editGroupNameValue.trim()) return;
        const res = await fetch(`http://localhost:8000/groups/${editingGroupId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: editGroupNameValue })
        });
        if (res.ok) {
            setEditingGroupId(null);
            fetchGroups();
        }
    };

    const handleDeleteGroup = async (id: number) => {
        if (!confirm("Delete this folder? Contacts will be moved to 'All Contacts'.")) return;
        const res = await fetch(`http://localhost:8000/groups/${id}`, { method: "DELETE" });
        if (res.ok) {
            if (selectedGroupId === id) setSelectedGroupId(null);
            fetchGroups();
            fetchContacts(); // Refetch because group_ids are set to null in DB
        }
    };

    // --- CONTACT LOGIC ---
    const handleSaveContact = async () => {
        if (!contactForm.email) return alert("Email is required");
        let customName = contactForm.custom_name.trim();
        if (!customName) customName = contactForm.name ? contactForm.name.split(" ")[0] : "Guest";

        const payload = {
            name: contactForm.name || "Unknown",
            email: contactForm.email,
            custom_name: customName,
            pronoun: contactForm.pronoun || "Dear",
            group_id: contactForm.group_id ? parseInt(contactForm.group_id as string) : null
        };

        if (editingContact) {
            // Update
            const res = await fetch(`http://localhost:8000/contacts/${editingContact.id}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
            if (res.ok) {
                setEditingContact(null);
                setContactForm({ name: '', email: '', custom_name: '', pronoun: 'Dear', group_id: '' });
                fetchContacts();
            } else {
                const err = await res.json();
                alert("Error: " + err.detail);
            }
        } else {
            // Create
            const res = await fetch("http://localhost:8000/contacts/", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
            if (res.ok) {
                setShowManualModal(false);
                setContactForm({ name: '', email: '', custom_name: '', pronoun: 'Dear', group_id: '' });
                fetchContacts();
            } else {
                const err = await res.json();
                alert("Error: " + err.detail);
            }
        }
    };

    const handleDeleteContact = async (id: number) => {
        if (!confirm("Delete this contact?")) return;
        const res = await fetch(`http://localhost:8000/contacts/${id}`, { method: "DELETE" });
        if (res.ok) {
            setSelectedContactIds(prev => prev.filter(pId => pId !== id));
            fetchContacts();
        }
    };

    const handleBulkDelete = async () => {
        if (!confirm(`Delete ${selectedContactIds.length} contacts?`)) return;
        await Promise.all(
            selectedContactIds.map(id => fetch(`http://localhost:8000/contacts/${id}`, { method: "DELETE" }))
        );
        setSelectedContactIds([]);
        fetchContacts();
    };

    const handleCSVUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const formData = new FormData();
        formData.append("file", file);

        const res = await fetch("http://localhost:8000/contacts/bulk", {
            method: "POST",
            body: formData
        });

        if (res.ok) {
            alert("Contacts uploaded successfully!");
            fetchContacts();
        } else {
            const err = await res.json();
            alert("Upload failed: " + err.detail);
        }

        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    // --- DRAG AND DROP ---
    const handleDragStart = (e: React.DragEvent, contactId: number) => {
        e.dataTransfer.setData("contactId", contactId.toString());
    };

    const handleDropOnGroup = async (e: React.DragEvent, groupId: number | null) => {
        e.preventDefault();
        const contactId = e.dataTransfer.getData("contactId");
        if (!contactId) return;

        const contact = contacts.find(c => c.id.toString() === contactId);
        if (!contact) return;

        const payload = { ...contact, group_id: groupId };
        const res = await fetch(`http://localhost:8000/contacts/${contactId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        if (res.ok) fetchContacts();
    };

    // --- CHECKBOX SELECTION ---
    const toggleSelectAll = (filteredContactsList: any[]) => {
        if (selectedContactIds.length === filteredContactsList.length) {
            setSelectedContactIds([]);
        } else {
            setSelectedContactIds(filteredContactsList.map(c => c.id));
        }
    };

    const toggleContactSelect = (id: number) => {
        setSelectedContactIds(prev =>
            prev.includes(id) ? prev.filter(cId => cId !== id) : [...prev, id]
        );
    };

    if (status === "loading") return <div className="p-8 text-center flex h-screen items-center justify-center bg-[#0B0D14] text-slate-400">Loading authentication...</div>;

    // Filter contacts by selected group
    const filteredContacts = contacts.filter(c => {
        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            return c.name.toLowerCase().includes(query) ||
                c.email.toLowerCase().includes(query);
        }
        if (selectedGroupId === null) return true;
        return c.group_id === selectedGroupId;
    });

    return (
        <div className="min-h-screen bg-[#0B0D14] flex flex-col font-sans selection:bg-indigo-500/30">
            <header className="bg-[#151824]/80 backdrop-blur-md border-b border-white/5 sticky top-0 z-30 shadow-sm">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex justify-between items-center h-16">
                        <div className="flex items-center gap-4">
                            <Link href="/" className="text-slate-500 hover:text-indigo-400 transition-colors bg-white/5 p-1.5 rounded-lg border border-white/5">
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
                            </Link>
                            <h1 className="text-xl font-bold text-white tracking-tight">Contacts & Folders</h1>
                        </div>
                    </div>
                </div>
            </header>

            <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col lg:flex-row gap-8">

                {/* Left Sidebar: Group Folders */}
                <div className="w-full lg:w-[280px] flex flex-col gap-4">
                    <button
                        onClick={() => setShowGroupModal(true)}
                        className="w-full bg-[#1c2030] hover:bg-[#23283c] border border-dashed border-white/20 hover:border-indigo-400/50 text-slate-300 hover:text-white px-4 py-3 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2"
                    >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                        Create New Folder
                    </button>

                    <div className="bg-[#151824] rounded-2xl shadow-xl border border-white/5 overflow-hidden flex flex-col">
                        <div className="p-4 border-b border-white/5 bg-[#1c2030]/50 flex justify-between items-center">
                            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Your Folders</h3>
                        </div>
                        <ul className="divide-y divide-white/5 flex-1 min-h-[300px]">
                            {/* All Contacts Folder */}
                            <li
                                onClick={() => setSelectedGroupId(null)}
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={(e) => handleDropOnGroup(e, null)}
                                className={`p-4 cursor-pointer transition-colors flex justify-between items-center ${selectedGroupId === null ? 'bg-indigo-500/10 border-l-2 border-indigo-500' : 'hover:bg-white/5 border-l-2 border-transparent'}`}
                            >
                                <span className="font-semibold text-slate-200">All Contacts</span>
                                <span className="text-xs bg-white/10 text-slate-400 px-2.5 py-1 rounded-full">{contacts.length}</span>
                            </li>

                            {groups.map((g) => (
                                <li
                                    key={g.id}
                                    onClick={() => { if (editingGroupId !== g.id) setSelectedGroupId(g.id); }}
                                    onDragOver={(e) => e.preventDefault()}
                                    onDrop={(e) => handleDropOnGroup(e, g.id)}
                                    className={`p-4 cursor-pointer transition-all flex justify-between items-center group ${selectedGroupId === g.id ? 'bg-indigo-500/10 border-l-2 border-indigo-500' : 'hover:bg-white/5 border-l-2 border-transparent'}`}
                                >
                                    {editingGroupId === g.id ? (
                                        <form onSubmit={handleUpdateGroup} className="flex-1 flex gap-2" onClick={e => e.stopPropagation()}>
                                            <input
                                                autoFocus
                                                type="text"
                                                value={editGroupNameValue}
                                                onChange={e => setEditGroupNameValue(e.target.value)}
                                                className="bg-black/50 border border-white/20 rounded px-2 text-sm text-white w-full outline-none"
                                            />
                                            <button type="submit" className="text-indigo-400 hover:text-white px-2">✓</button>
                                        </form>
                                    ) : (
                                        <>
                                            <div className="flex items-center gap-3">
                                                <svg className={`w-5 h-5 ${selectedGroupId === g.id ? 'text-indigo-400' : 'text-slate-500 group-hover:text-amber-400/80'}`} fill="currentColor" viewBox="0 0 20 20"><path d="M2 6a2 2 0 012-2h5l2 2h5a2 2 0 012 2v6a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" /></svg>
                                                <span className={`font-semibold ${selectedGroupId === g.id ? 'text-white' : 'text-slate-300'}`}>{g.name}</span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <span className="text-xs bg-white/10 text-slate-400 px-2.5 py-1 rounded-full">{contacts.filter(c => c.group_id === g.id).length}</span>
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); setEditingGroupId(g.id); setEditGroupNameValue(g.name); }}
                                                    className="opacity-0 group-hover:opacity-100 text-slate-500 hover:text-indigo-400 transition-colors"
                                                    title="Rename folder"
                                                >
                                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                                                </button>
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); handleDeleteGroup(g.id); }}
                                                    className="opacity-0 group-hover:opacity-100 text-slate-500 hover:text-red-400 transition-colors"
                                                    title="Delete folder"
                                                >
                                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                                </button>
                                            </div>
                                        </>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>

                {/* Right Side: Contacts Table */}
                <div className="flex-1 bg-[#151824] rounded-2xl shadow-xl border border-white/5 min-h-[600px] flex flex-col relative z-20">
                    <div className="p-6 border-b border-white/5 flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center bg-[#1c2030]/30 rounded-t-2xl">
                        <div>
                            <h2 className="text-lg font-bold text-white tracking-tight">
                                {selectedGroupId === null ? "All Contacts" : groups.find(g => g.id === selectedGroupId)?.name || "Folder"}
                                {selectedContactIds.length > 0 && <span className="ml-3 text-indigo-400 text-sm bg-indigo-500/10 px-2 py-1 rounded">({selectedContactIds.length} selected)</span>}
                            </h2>
                            <p className="text-sm text-slate-400 mt-1">Drag and drop rows into the folders on the left to organize your lists.</p>
                        </div>
                        <div className="flex gap-3 items-center flex-wrap justify-end">
                            <div className="relative">
                                <svg className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                                <input
                                    type="text"
                                    placeholder="Search all contacts..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="bg-[#0B0D14] border border-white/10 rounded-xl pl-9 pr-4 py-2.5 text-white outline-none focus:border-indigo-500 text-sm transition-all w-64"
                                />
                            </div>

                            {selectedContactIds.length > 0 && (
                                <button
                                    onClick={handleBulkDelete}
                                    className="bg-red-500/10 border border-red-500/20 text-red-500 hover:bg-red-500/20 hover:text-red-400 px-4 py-2.5 rounded-xl font-medium text-sm transition-all shadow-sm flex items-center gap-2"
                                >
                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                    Delete Selected
                                </button>
                            )}

                            <div className="flex flex-col relative group">
                                <button
                                    onClick={() => fileInputRef.current?.click()}
                                    className="bg-[#232738] border border-white/10 text-slate-300 hover:bg-[#2a2f42] hover:text-white px-4 py-2.5 rounded-xl font-medium text-sm transition-all shadow-sm flex items-center gap-2"
                                >
                                    <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>
                                    Bulk Upload CSV
                                </button>
                                {/* Tooltip for CSV Headers */}
                                <div className="absolute hidden group-hover:block top-full right-0 mt-3 w-80 p-4 bg-slate-800 text-sm text-slate-200 border border-slate-600 rounded-lg shadow-2xl z-50">
                                    <p className="font-bold text-white mb-2">CSV Upload Instructions</p>
                                    <p className="mb-2 text-slate-300">Your CSV file must include exactly these column headers in the first row:</p>
                                    <ul className="list-disc pl-5 font-mono text-xs text-emerald-300 space-y-1.5 mb-2">
                                        <li>name <span className="text-slate-400 font-sans tracking-tight">→ (e.g. John Doe)</span></li>
                                        <li>email <span className="text-slate-400 font-sans tracking-tight">→ (e.g. j@email.com)</span></li>
                                        <li>custom_name <span className="text-slate-400 font-sans tracking-tight">→ (e.g. Johnny)</span></li>
                                        <li>pronoun <span className="text-slate-400 font-sans tracking-tight">→ (e.g. Dear, Mr)</span></li>
                                        <li>group <span className="text-slate-400 font-sans tracking-tight">→ (e.g. Family)</span></li>
                                    </ul>
                                    <p className="text-[11px] text-amber-400/80 mt-3 pb-1">Note: Extra columns are safely ignored. Non-existent groups will automatically be created.</p>
                                </div>
                            </div>
                            <input type="file" ref={fileInputRef} accept=".csv" className="hidden" onChange={handleCSVUpload} />

                            <button
                                onClick={() => {
                                    setEditingContact(null);
                                    setContactForm({ name: '', email: '', custom_name: '', pronoun: 'Dear', group_id: selectedGroupId || '' });
                                    setShowManualModal(true);
                                }}
                                className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2.5 rounded-xl font-semibold text-sm transition-all shadow-[0_0_15px_rgba(99,102,241,0.2)] hover:shadow-[0_0_20px_rgba(99,102,241,0.4)] flex items-center gap-2"
                            >
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                                Add Manual
                            </button>
                        </div>
                    </div>

                    <div className="p-0 flex-1 flex flex-col bg-[#0f111a]/50">
                        <div className="overflow-x-auto relative">
                            {filteredContacts.length === 0 ? (
                                <div className="text-center py-20 bg-white/5 mx-8 my-8 rounded-2xl border-2 border-dashed border-white/10 flex flex-col items-center">
                                    <div className="w-16 h-16 bg-[#151824] rounded-2xl border border-white/5 flex items-center justify-center mb-4 shadow-lg">
                                        <svg className="h-8 w-8 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                                        </svg>
                                    </div>
                                    <h3 className="text-base font-bold text-white tracking-tight">No contacts here</h3>
                                    <p className="mt-2 text-sm text-slate-400 max-w-sm">Upload a CSV or manually add contacts. Drag them from the list into your folders to organize.</p>
                                </div>
                            ) : (
                                <table className="w-full text-left border-collapse min-w-[700px]">
                                    <thead className="bg-[#151824] border-b border-white/5 sticky top-0 z-10">
                                        <tr className="text-xs text-slate-400 uppercase tracking-widest font-semibold">
                                            <th className="py-4 pl-6 pr-2 w-10">
                                                <input
                                                    type="checkbox"
                                                    onChange={() => toggleSelectAll(filteredContacts)}
                                                    checked={filteredContacts.length > 0 && selectedContactIds.length === filteredContacts.length}
                                                    className="w-4 h-4 rounded border-slate-600 bg-slate-800 focus:ring-indigo-500 text-indigo-500 cursor-pointer"
                                                />
                                            </th>
                                            <th className="py-4 px-2 w-10"></th>
                                            <th className="py-4 px-4">Name</th>
                                            <th className="py-4 px-4">Email</th>
                                            <th className="py-4 px-4">Custom Variables</th>
                                            <th className="py-4 px-4 w-32">Group</th>
                                            <th className="py-4 px-4 text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="text-sm divide-y divide-white/5">
                                        {filteredContacts.map(contact => {
                                            const groupInfo = groups.find(g => g.id === contact.group_id);
                                            const isSelected = selectedContactIds.includes(contact.id);
                                            return (
                                                <tr
                                                    key={contact.id}
                                                    draggable
                                                    onDragStart={(e) => handleDragStart(e, contact.id)}
                                                    className={`transition-colors group cursor-grab active:cursor-grabbing ${isSelected ? 'bg-indigo-500/10' : 'hover:bg-indigo-500/5'}`}
                                                >
                                                    <td className="py-4 pl-6 pr-2" onClick={(e) => e.stopPropagation()}>
                                                        <input
                                                            type="checkbox"
                                                            onChange={() => toggleContactSelect(contact.id)}
                                                            checked={isSelected}
                                                            className="w-4 h-4 rounded border-slate-600 bg-slate-800 focus:ring-indigo-500 text-indigo-500 cursor-pointer"
                                                        />
                                                    </td>
                                                    <td className="py-4 px-2 text-slate-600 group-hover:text-indigo-400">
                                                        <svg className="w-5 h-5 mx-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8h16M4 16h16" /></svg>
                                                    </td>
                                                    <td className="py-4 px-4 font-semibold text-slate-200">{contact.name}</td>
                                                    <td className="py-4 px-4 text-slate-400 font-medium">{contact.email}</td>
                                                    <td className="py-4 px-4 flex items-center gap-2">
                                                        <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold bg-purple-500/10 text-purple-400 border border-purple-500/20 shadow-sm">
                                                            {contact.pronoun}
                                                        </span>
                                                        <span className="text-slate-400 font-mono text-xs bg-white/5 px-2.5 py-1 rounded-md border border-white/5">"{contact.custom_name}"</span>
                                                    </td>
                                                    <td className="py-4 px-4">
                                                        {groupInfo ? (
                                                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-500/10 text-blue-400 border border-blue-500/20 shadow-sm whitespace-nowrap overflow-hidden text-ellipsis max-w-[120px]">{groupInfo.name}</span>
                                                        ) : (
                                                            <span className="text-slate-600 text-[10px] font-bold uppercase tracking-widest whitespace-nowrap">All Contacts</span>
                                                        )}
                                                    </td>
                                                    <td className="py-4 px-4 text-right">

                                                        {/* Edit Action */}
                                                        <button
                                                            onClick={() => {
                                                                setEditingContact(contact);
                                                                setContactForm({
                                                                    name: contact.name,
                                                                    email: contact.email,
                                                                    custom_name: contact.custom_name || '',
                                                                    pronoun: contact.pronoun || 'Dear',
                                                                    group_id: contact.group_id === null ? '' : contact.group_id
                                                                });
                                                            }}
                                                            className="text-slate-500 hover:text-indigo-400 font-bold transition-colors opacity-0 group-hover:opacity-100 bg-white/5 p-1.5 rounded mr-2"
                                                        >
                                                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                                                        </button>

                                                        <button onClick={() => handleDeleteContact(contact.id)} className="text-slate-500 hover:text-red-400 font-bold transition-colors opacity-0 group-hover:opacity-100 bg-white/5 p-1.5 rounded">
                                                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </div>
                </div>
            </main >

            {/* Modals */}
            {
                showGroupModal && (
                    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                        <div className="bg-[#151824] border border-white/10 rounded-2xl shadow-2xl max-w-sm w-full p-6">
                            <h3 className="text-xl font-bold text-white mb-4 tracking-tight">Create Folder</h3>
                            <input
                                type="text"
                                value={newGroupName}
                                onChange={(e) => setNewGroupName(e.target.value)}
                                className="w-full bg-[#0B0D14] border border-white/10 rounded-lg px-4 py-3 text-white outline-none focus:border-indigo-500 font-medium mb-4"
                                placeholder="e.g. Family Members"
                                autoFocus
                            />
                            <div className="flex gap-3">
                                <button onClick={() => setShowGroupModal(false)} className="flex-1 px-4 py-2.5 rounded-lg font-bold text-slate-300 hover:bg-white/5 transition-colors">Cancel</button>
                                <button onClick={handleCreateGroup} className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2.5 rounded-lg font-bold transition-colors shadow-lg">Save</button>
                            </div>
                        </div>
                    </div>
                )
            }

            {
                (showManualModal || editingContact) && (
                    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                        <div className="bg-[#151824] border border-white/10 rounded-2xl shadow-2xl max-w-md w-full p-6 flex flex-col">
                            <div className="flex justify-between items-center mb-6">
                                <h3 className="text-xl font-bold text-white tracking-tight">{editingContact ? 'Edit Contact' : 'Add Manual Contact'}</h3>
                                <button
                                    onClick={() => { setShowManualModal(false); setEditingContact(null); }}
                                    className="text-slate-500 hover:text-white bg-white/5 hover:bg-white/10 p-1.5 rounded-lg transition-colors"
                                >
                                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                </button>
                            </div>
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Full Name</label>
                                    <input type="text" value={contactForm.name} onChange={e => setContactForm({ ...contactForm, name: e.target.value })} className="w-full bg-[#0B0D14] border border-white/10 rounded-lg px-4 py-2 text-white outline-none focus:border-indigo-500 font-medium" placeholder="E.g. John Doe" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Email <span className="text-red-400">*</span></label>
                                    <input type="email" value={contactForm.email} onChange={e => setContactForm({ ...contactForm, email: e.target.value })} className="w-full bg-[#0B0D14] border border-white/10 rounded-lg px-4 py-2 text-white outline-none focus:border-indigo-500 font-medium" placeholder="john@example.com" />
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Custom Name</label>
                                        <input type="text" value={contactForm.custom_name} onChange={e => setContactForm({ ...contactForm, custom_name: e.target.value })} className="w-full bg-[#0B0D14] border border-white/10 rounded-lg px-4 py-2 text-white outline-none focus:border-indigo-500 font-medium" placeholder="Johnny" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Pronoun</label>
                                        <input type="text" value={contactForm.pronoun} onChange={e => setContactForm({ ...contactForm, pronoun: e.target.value })} className="w-full bg-[#0B0D14] border border-white/10 rounded-lg px-4 py-2 text-white outline-none focus:border-indigo-500 font-medium" placeholder="Dear" />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Folder / Group</label>
                                    <select
                                        value={contactForm.group_id}
                                        onChange={e => setContactForm({ ...contactForm, group_id: e.target.value })}
                                        className="w-full bg-[#0B0D14] border border-white/10 rounded-lg px-4 py-2.5 text-white outline-none focus:border-indigo-500 font-medium appearance-none"
                                    >
                                        <option value="">No Folder (All Contacts)</option>
                                        {groups.map(g => (
                                            <option key={g.id} value={g.id.toString()}>{g.name}</option>
                                        ))}
                                    </select>
                                </div>
                                <button
                                    onClick={handleSaveContact}
                                    className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 rounded-xl transition-all shadow-[0_0_15px_rgba(99,102,241,0.2)] mt-2"
                                >
                                    {editingContact ? 'Save Changes' : 'Save Contact'}
                                </button>
                            </div>
                        </div>
                    </div>
                )
            }
        </div >
    );
}
