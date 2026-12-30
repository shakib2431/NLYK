import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { backendBaseUrl } from '@/services/backend';
import { Check, Eye, EyeOff, Pin, RefreshCw, Trash2 } from 'lucide-react';

const SECTIONS = [
  ['stories', 'STORIES'],
  ['comments', 'COMMENTS'],
  ['discussions', 'DISCUSSIONS'],
  ['reports', 'REPORTS'],
  ['prompts', 'PROMPTS'],
];

function AdminPrivateImage({ storyId }) {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let objectUrl;
    let active = true;
    const headers = {
      'X-Admin-Session': localStorage.getItem('nalayak_admin_session') || '',
    };
    fetch(`${backendBaseUrl()}/api/community/admin/stories/${storyId}/photo`, { headers })
      .then((response) => {
        if (!response.ok) throw new Error('photo_unavailable');
        return response.blob();
      })
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        if (active) setSrc(objectUrl);
        else URL.revokeObjectURL(objectUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [storyId]);

  if (failed) return <p className="text-[10px] text-zinc-500">PRIVATE PHOTO UNAVAILABLE</p>;
  if (!src) return <div className="aspect-video animate-pulse bg-zinc-800" aria-label="Loading private photo" />;
  return <img src={src} alt="Private customer story photo for moderation" className="max-h-96 w-full object-contain bg-black" />;
}

export default function AdminCommunity({ adminFetch, adminKey }) {
  const [section, setSection] = useState('stories');
  const [queue, setQueue] = useState({ stories: [], comments: [], discussions: [], reports: [], prompts: [], counts: {} });
  const [loading, setLoading] = useState(true);
  const [promptId, setPromptId] = useState('');
  const [promptTitle, setPromptTitle] = useState('');
  const [promptBody, setPromptBody] = useState('');
  const [choiceText, setChoiceText] = useState('');
  const [promptStatus, setPromptStatus] = useState('active');
  const [savingPrompt, setSavingPrompt] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await adminFetch('/api/community/admin/queue', adminKey);
      setQueue(result);
    } catch (error) {
      toast.error(`Could not load community moderation: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }, [adminFetch, adminKey]);

  useEffect(() => {
    load();
  }, [load]);

  const moderate = async (kind, id, status, pinned) => {
    const payload = { status };
    if (pinned !== undefined) payload.pinned = pinned;
    try {
      await adminFetch(`/api/community/admin/${kind}/${encodeURIComponent(id)}`, adminKey, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      toast.success(`Community ${kind.slice(0, -1)} updated.`);
      await load();
    } catch (error) {
      toast.error(`Could not update community content: ${error.message}`);
    }
  };

  const moderateReport = async (report, status) => {
    try {
      await adminFetch(`/api/community/admin/reports/${encodeURIComponent(report.id)}`, adminKey, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      toast.success(status === 'resolved' ? 'Report resolved.' : 'Report dismissed.');
      await load();
    } catch (error) {
      toast.error(`Could not update report: ${error.message}`);
    }
  };

  const editPrompt = (prompt) => {
    setPromptId(prompt.id);
    setPromptTitle(prompt.title);
    setPromptBody(prompt.body);
    setChoiceText((prompt.design_choices || []).map((choice) => `${choice.id} | ${choice.label}`).join('\n'));
    setPromptStatus(prompt.status);
    setSection('prompts');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const savePrompt = async (event) => {
    event.preventDefault();
    setSavingPrompt(true);
    const designChoices = choiceText
      .split('\n')
      .map((line) => {
        const [id, ...labels] = line.split('|');
        return { id: id.trim(), label: labels.join('|').trim() };
      })
      .filter((choice) => choice.id && choice.label);
    try {
      await adminFetch(
        promptId ? `/api/community/admin/prompts/${encodeURIComponent(promptId)}` : '/api/community/admin/prompts',
        adminKey,
        {
          method: promptId ? 'PATCH' : 'POST',
          body: JSON.stringify({
            title: promptTitle,
            body: promptBody,
            design_choices: designChoices,
            status: promptStatus,
          }),
        }
      );
      toast.success(promptId ? 'Weekly prompt updated.' : 'Weekly prompt created.');
      setPromptId('');
      setPromptTitle('');
      setPromptBody('');
      setChoiceText('');
      setPromptStatus('active');
      await load();
    } catch (error) {
      toast.error(`Could not save weekly prompt: ${error.message}`);
    } finally {
      setSavingPrompt(false);
    }
  };

  const deletePrompt = async (prompt) => {
    if (!window.confirm(`Delete the prompt “${prompt.title}”?`)) return;
    try {
      await adminFetch(`/api/community/admin/prompts/${encodeURIComponent(prompt.id)}`, adminKey, { method: 'DELETE' });
      toast.success('Prompt deleted.');
      if (prompt.id === promptId) {
        setPromptId('');
        setPromptTitle('');
        setPromptBody('');
        setChoiceText('');
      }
      await load();
    } catch (error) {
      toast.error(`Could not delete prompt: ${error.message}`);
    }
  };

  return (
    <section className="space-y-6" data-testid="admin-community-panel">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-mono tracking-[0.25em] text-rose-400">THE WRONG CROWD</p>
          <h2 className="mt-2 font-display text-2xl font-black uppercase text-white">Community moderation</h2>
          <p className="mt-2 max-w-2xl text-xs leading-relaxed text-zinc-400">Review real member submissions before publication. Uploaded photos stay private until a story is approved.</p>
        </div>
        <button onClick={load} className="flex min-h-10 items-center gap-2 border border-zinc-700 px-3 text-[10px] font-mono tracking-widest text-zinc-300 hover:border-white hover:text-white">
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> REFRESH
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          ['JOINS TODAY', queue.counts.joins_today],
          ['JOINS · 7 DAYS', queue.counts.joins_7d],
          ['JOINS · 30 DAYS', queue.counts.joins_30d],
          ['STORIES PENDING', queue.counts.stories_pending],
          ['STORIES LIVE', queue.counts.stories_approved],
        ].map(([label, count]) => (
          <div key={label} className="border border-zinc-800 bg-zinc-900/50 p-4">
            <p className="text-[9px] font-mono tracking-widest text-zinc-500">{label}</p>
            <p className="mt-2 font-display text-2xl font-bold text-white">{count ?? '—'}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-1 overflow-x-auto border-b border-zinc-800" role="tablist" aria-label="Community moderation sections">
        {SECTIONS.map(([id, label]) => {
          const pending = id === 'stories'
            ? queue.stories.filter((item) => item.status === 'pending').length
            : id === 'comments'
              ? queue.comments.filter((item) => item.status === 'pending' || item.flagged).length
              : id === 'discussions'
                ? queue.discussions.filter((item) => item.status === 'pending').length
                : id === 'reports'
                  ? queue.reports.length
                  : null;
          return (
            <button key={id} role="tab" aria-selected={section === id} onClick={() => setSection(id)} className={`flex min-h-11 items-center gap-2 px-4 text-[10px] font-mono tracking-widest ${section === id ? 'border-b-2 border-white text-white' : 'text-zinc-500 hover:text-white'}`}>
              {label} {pending !== null && <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[9px]">{pending}</span>}
            </button>
          );
        })}
      </div>

      {loading && !queue.stories.length && <p className="py-12 text-center text-xs font-mono text-zinc-500">LOADING COMMUNITY QUEUE…</p>}

      {section === 'stories' && (
        <div className="space-y-4">
          {queue.stories.map((story) => (
            <article key={story.id} className="grid gap-5 border border-zinc-800 bg-zinc-900/40 p-4 md:grid-cols-[minmax(0,1fr)_280px] md:p-6">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`px-2 py-1 text-[9px] font-mono uppercase ${story.status === 'approved' ? 'bg-emerald-900/40 text-emerald-300' : story.status === 'pending' ? 'bg-amber-900/40 text-amber-300' : 'bg-zinc-800 text-zinc-400'}`}>{story.status}</span>
                  {story.consent_publication && <span className="text-[9px] font-mono uppercase text-zinc-500">PUBLICATION CONSENT</span>}
                  {story.photo_path && <span className="text-[9px] font-mono uppercase text-amber-300">IMAGE REVIEW REQUIRED</span>}
                </div>
                <h3 className="mt-3 font-display text-xl font-bold uppercase text-white">{story.display_name}{story.city ? ` · ${story.city}` : ''}</h3>
                <p className="mt-1 text-[10px] font-mono text-zinc-500">{new Date(story.created_at).toLocaleString()} · MEMBER {story.member_id}</p>
                <div className="mt-4 space-y-3 text-sm leading-relaxed text-zinc-300">
                  <p><strong className="block text-[9px] font-mono uppercase tracking-widest text-zinc-500">When were they first called nalayak?</strong>{story.when_called}</p>
                  <p><strong className="block text-[9px] font-mono uppercase tracking-widest text-zinc-500">What did they do next?</strong>{story.what_next}</p>
                  <p><strong className="block text-[9px] font-mono uppercase tracking-widest text-zinc-500">What are they building now?</strong>{story.building_now}</p>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">{story.tags.map((tag) => <span key={tag} className="border border-zinc-700 px-2 py-1 text-[9px] uppercase text-zinc-400">{tag}</span>)}</div>
                <ModerationActions status={story.status} onApprove={() => moderate('stories', story.id, 'approved')} onReject={() => moderate('stories', story.id, 'rejected')} onHide={() => moderate('stories', story.id, 'hidden')} />
              </div>
              {story.photo_path && <AdminPrivateImage storyId={story.id} />}
            </article>
          ))}
          {!queue.stories.length && <EmptyAdminQueue label="No community stories have been submitted yet." />}
        </div>
      )}

      {section === 'comments' && (
        <div className="space-y-3">
          {queue.comments.map((comment) => (
            <article key={comment.id} className="border border-zinc-800 bg-zinc-900/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs font-bold text-white">{comment.display_name} <span className="font-normal text-zinc-500">· {comment.target_type} · {comment.status}</span></p>
                {comment.flagged && <span className="text-[9px] font-mono text-amber-300">FLAGGED</span>}
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm text-zinc-300">{comment.body}</p>
              <ModerationActions status={comment.status} onApprove={() => moderate('comments', comment.id, 'approved')} onReject={() => moderate('comments', comment.id, 'rejected')} onHide={() => moderate('comments', comment.id, 'hidden')} />
            </article>
          ))}
          {!queue.comments.length && <EmptyAdminQueue label="No comments in the moderation queue." />}
        </div>
      )}

      {section === 'discussions' && (
        <div className="space-y-3">
          {queue.discussions.map((discussion) => (
            <article key={discussion.id} className="border border-zinc-800 bg-zinc-900/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs font-bold uppercase text-white">{discussion.kind} · {discussion.display_name} · {discussion.status}</p>
                <button onClick={() => moderate('discussions', discussion.id, discussion.status, !discussion.pinned)} className="flex min-h-9 items-center gap-2 border border-zinc-700 px-3 text-[9px] font-mono text-zinc-300 hover:text-white"><Pin size={12} /> {discussion.pinned ? 'UNPIN' : 'PIN'}</button>
              </div>
              <h3 className="mt-3 font-display text-lg font-bold uppercase text-white">{discussion.title}</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-400">{discussion.body}</p>
              <ModerationActions status={discussion.status} onApprove={() => moderate('discussions', discussion.id, 'approved')} onReject={() => moderate('discussions', discussion.id, 'rejected')} onHide={() => moderate('discussions', discussion.id, 'hidden')} />
            </article>
          ))}
          {!queue.discussions.length && <EmptyAdminQueue label="No community discussions yet." />}
        </div>
      )}

      {section === 'reports' && (
        <div className="space-y-3">
          {queue.reports.map((report) => (
            <article key={report.id} className="border border-zinc-800 bg-zinc-900/40 p-4">
              <p className="text-[10px] font-mono uppercase tracking-widest text-rose-300">{report.reason} · {report.target_type} · reported by {report.reporter_name}</p>
              <p className="mt-2 text-xs text-zinc-500">{report.created_at} · target {report.target_id}</p>
              {report.target_excerpt && <p className="mt-3 whitespace-pre-wrap border-l border-zinc-700 pl-3 text-sm text-zinc-300">{report.target_excerpt}</p>}
              {report.details && <p className="mt-2 text-xs text-zinc-400">Reporter note: {report.details}</p>}
              <div className="mt-4 flex gap-2">
                <button onClick={() => moderateReport(report, 'resolved')} className="flex min-h-10 items-center gap-2 bg-emerald-800 px-3 text-[9px] font-mono text-white"><Check size={12} /> RESOLVE</button>
                <button onClick={() => moderateReport(report, 'dismissed')} className="flex min-h-10 items-center gap-2 border border-zinc-700 px-3 text-[9px] font-mono text-zinc-300">DISMISS</button>
              </div>
            </article>
          ))}
          {!queue.reports.length && <EmptyAdminQueue label="No open community reports." />}
        </div>
      )}

      {section === 'prompts' && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <form onSubmit={savePrompt} className="space-y-4 border border-zinc-800 bg-zinc-900/40 p-5">
            <h3 className="font-display text-lg font-bold uppercase text-white">{promptId ? 'Edit weekly prompt' : 'Create weekly prompt'}</h3>
            <label className="block space-y-2 text-[10px] font-mono uppercase tracking-widest text-zinc-400">Title
              <input value={promptTitle} onChange={(event) => setPromptTitle(event.target.value)} required minLength="5" maxLength="120" className="w-full border border-zinc-700 bg-black px-3 py-3 text-sm text-white" />
            </label>
            <label className="block space-y-2 text-[10px] font-mono uppercase tracking-widest text-zinc-400">Prompt
              <textarea value={promptBody} onChange={(event) => setPromptBody(event.target.value)} required minLength="10" maxLength="1000" rows="4" className="w-full border border-zinc-700 bg-black px-3 py-3 text-sm text-white" />
            </label>
            <label className="block space-y-2 text-[10px] font-mono uppercase tracking-widest text-zinc-400">Design vote choices · one per line: id | label
              <textarea value={choiceText} onChange={(event) => setChoiceText(event.target.value)} rows="3" placeholder={'red | Red print\nblack | Black print'} className="w-full border border-zinc-700 bg-black px-3 py-3 text-sm text-white" />
            </label>
            <label className="block space-y-2 text-[10px] font-mono uppercase tracking-widest text-zinc-400">Status
              <select value={promptStatus} onChange={(event) => setPromptStatus(event.target.value)} className="w-full border border-zinc-700 bg-black px-3 py-3 text-sm text-white">
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </select>
            </label>
            <div className="flex gap-2">
              <button disabled={savingPrompt} className="min-h-10 bg-white px-4 text-[10px] font-mono font-bold uppercase text-black">{savingPrompt ? 'SAVING…' : promptId ? 'SAVE CHANGES' : 'PUBLISH PROMPT'}</button>
              {promptId && <button type="button" onClick={() => { setPromptId(''); setPromptTitle(''); setPromptBody(''); setChoiceText(''); setPromptStatus('active'); }} className="min-h-10 border border-zinc-700 px-4 text-[10px] font-mono uppercase text-zinc-300">CANCEL</button>}
            </div>
          </form>
          <div className="space-y-3">
            {queue.prompts.map((prompt) => (
              <article key={prompt.id} className="border border-zinc-800 bg-zinc-900/40 p-4">
                <p className="text-[9px] font-mono uppercase tracking-widest text-rose-300">{prompt.status}</p>
                <h3 className="mt-2 font-display text-lg font-bold uppercase text-white">{prompt.title}</h3>
                <p className="mt-2 text-sm text-zinc-400">{prompt.body}</p>
                {prompt.design_choices?.length > 0 && <p className="mt-3 text-[10px] text-zinc-500">{prompt.design_choices.map((choice) => choice.label).join(' · ')}</p>}
                <div className="mt-4 flex gap-2">
                  <button onClick={() => editPrompt(prompt)} className="min-h-9 border border-zinc-700 px-3 text-[9px] font-mono text-zinc-300">EDIT</button>
                  <button onClick={() => deletePrompt(prompt)} className="flex min-h-9 items-center gap-2 border border-rose-900 px-3 text-[9px] font-mono text-rose-300"><Trash2 size={12} /> DELETE</button>
                </div>
              </article>
            ))}
            {!queue.prompts.length && <EmptyAdminQueue label="No weekly prompts. Create the first one." />}
          </div>
        </div>
      )}
    </section>
  );
}

function ModerationActions({ status, onApprove, onReject, onHide }) {
  return (
    <div className="mt-5 flex flex-wrap gap-2 border-t border-zinc-800 pt-4">
      {status !== 'approved' && <button onClick={onApprove} className="flex min-h-10 items-center gap-2 bg-white px-3 text-[9px] font-mono font-bold text-black"><Check size={12} /> APPROVE</button>}
      {status !== 'rejected' && <button onClick={onReject} className="min-h-10 border border-rose-900 px-3 text-[9px] font-mono text-rose-300">REJECT</button>}
      {status !== 'hidden' && <button onClick={onHide} className="flex min-h-10 items-center gap-2 border border-zinc-700 px-3 text-[9px] font-mono text-zinc-300"><EyeOff size={12} /> HIDE</button>}
      {status === 'approved' && <span className="flex items-center gap-2 text-[9px] font-mono text-emerald-300"><Eye size={12} /> LIVE</span>}
    </div>
  );
}

function EmptyAdminQueue({ label }) {
  return <p className="border border-dashed border-zinc-800 px-5 py-12 text-center text-xs font-mono text-zinc-500">{label}</p>;
}
