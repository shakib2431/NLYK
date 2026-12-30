import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Camera,
  Check,
  Heart,
  MessageCircle,
  Pin,
  Send,
  ShieldAlert,
  Trash2,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';
import { backendBaseUrl } from '@/services/backend';
import { trackEvent } from '@/services/analytics';
import { useSeo } from '@/hooks/useSeo';
import './Community.css';

const API = `${backendBaseUrl()}/api/community`;
const TAGS = [
  ['self-expression', 'SELF-EXPRESSION'],
  ['school', 'SCHOOL'],
  ['work', 'WORK'],
  ['family', 'FAMILY'],
  ['identity', 'IDENTITY'],
  ['mental-health', 'MENTAL HEALTH'],
  ['creativity', 'CREATIVITY'],
  ['community', 'COMMUNITY'],
  ['other', 'OTHER'],
];

async function communityRequest(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const response = await fetch(`${API}${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    const detail = data?.detail || data?.error?.message || 'Something went wrong. Please try again.';
    throw new Error(typeof detail === 'string' ? detail.replace(/_/g, ' ') : 'Something went wrong.');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('The community service returned an invalid response.');
  }
  return data;
}

function MentionText({ comment }) {
  const mentions = new Map((comment.mentions || []).map((mention) => [mention.username.toLowerCase(), mention.member_id]));
  const chunks = comment.body.split(/(@[a-z0-9_]{3,30})/gi);
  return chunks.map((chunk, index) => {
    if (!chunk.startsWith('@')) return chunk;
    const memberId = mentions.get(chunk.slice(1).toLowerCase());
    if (!memberId) return chunk;
    return (
      <Link
        key={`${chunk}-${index}`}
        to={`/community/profile/${memberId}`}
        onClick={() => trackEvent('mention_click')}
        className="font-bold text-[#C81E28] underline underline-offset-2"
      >
        {chunk}
      </Link>
    );
  });
}

function useCommunityUser() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    let active = true;
    fetch(`${backendBaseUrl()}/api/auth/me`, { credentials: 'include' })
      .then(async (response) => {
        if (!response.ok) return null;
        const result = await response.json();
        return result.authenticated && result.member ? result.member : null;
      })
      .then(async (member) => {
        if (!active) return;
        setUser(member);
        if (member) {
          try {
            const result = await communityRequest('/me');
            if (active) setProfile(result.profile);
          } catch (error) {
            if (!String(error.message).includes('join community first')) {
              console.error('Unable to load community profile:', error);
            }
          }
        }
      })
      .catch((error) => {
        console.error('Unable to check community account:', error);
      });
    return () => {
      active = false;
    };
  }, []);

  const join = useCallback(async () => {
    if (!user) {
      toast.error('Sign in to your free NALAYAK account to join.');
      return null;
    }
    const result = await communityRequest('/join', {
      method: 'POST',
      body: JSON.stringify({
        display_name: user.name || user.email?.split('@')[0] || 'Wrong Crowd member',
        city: user.city || '',
      }),
    });
    setProfile(result.profile);
    if (result.created) trackEvent('community_join');
    toast.success(result.created ? 'You’re in. Welcome to The Wrong Crowd.' : 'You’re already part of The Wrong Crowd.');
    return result.profile;
  }, [user]);

  return { user, profile, join };
}

function Button({ children, className = '', ...props }) {
  return (
    <button
      {...props}
      className={`inline-flex min-h-11 items-center justify-center gap-2 bg-[#C81E28] px-5 py-3 text-[11px] font-bold uppercase tracking-[0.16em] text-white transition hover:bg-[#a91620] disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

function JoinPrompt({ user, profile, join }) {
  const [joining, setJoining] = useState(false);

  if (profile) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-4 border border-[#dedbd5] bg-white p-5">
        <div>
          <p className="text-[10px] font-bold tracking-[0.18em] text-[#6E6C68]">YOU’RE PART OF THE CROWD</p>
          <p className="mt-1 font-display text-xl font-bold uppercase">{profile.display_name}</p>
        </div>
        <Link to={`/community/profile/${profile.member_id}`} className="text-xs font-bold uppercase tracking-widest underline underline-offset-4">
          YOUR PROFILE
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start justify-between gap-4 border border-[#dedbd5] bg-white p-5 sm:flex-row sm:items-center">
      <div>
        <p className="text-[10px] font-bold tracking-[0.18em] text-[#6E6C68]">FREE TO JOIN. OPEN TO EVERYONE.</p>
        <p className="mt-1 font-display text-xl font-bold uppercase">Your people are already here.</p>
      </div>
      {user ? (
        <Button
          disabled={joining}
          onClick={async () => {
            setJoining(true);
            try {
              await join();
            } catch (error) {
              toast.error(error.message);
            } finally {
              setJoining(false);
            }
          }}
        >
          {joining ? 'JOINING…' : 'JOIN THE CROWD'}
        </Button>
      ) : (
        <Link to="/account" className="inline-flex min-h-11 items-center justify-center bg-[#C81E28] px-5 py-3 text-[11px] font-bold uppercase tracking-[0.16em] text-white hover:bg-[#a91620]">
          SIGN IN TO JOIN
        </Link>
      )}
    </div>
  );
}

function CommunityHome({ user, profile, join }) {
  useSeo(
    'The Wrong Crowd Community',
    'They called us nalayak. Look at us now. Read real stories, find your people, and join The Wrong Crowd.'
  );
  const [stats, setStats] = useState(null);
  const [communityError, setCommunityError] = useState('');
  const [stories, setStories] = useState([]);
  const [storiesError, setStoriesError] = useState('');
  const [discussions, setDiscussions] = useState([]);
  const [prompts, setPrompts] = useState({ current: null, archive: [] });
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [tag, setTag] = useState('');
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [city, setCity] = useState('');
  const [cityInput, setCityInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [discussionOpen, setDiscussionOpen] = useState(false);

  const loadStories = useCallback(async ({ nextPage = 1, append = false } = {}) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(nextPage), limit: '12' });
      if (tag) params.set('tag', tag);
      if (search) params.set('search', search);
      if (city) params.set('city', city);
      const result = await communityRequest(`/stories?${params}`);
      if (!Array.isArray(result.stories)) {
        throw new Error('The community stories response is invalid.');
      }
      setStoriesError('');
      setStories((current) => append ? [...current, ...result.stories] : result.stories);
      setHasMore(result.has_more);
      setPage(nextPage);
    } catch (error) {
      setStoriesError(error.message);
    } finally {
      setLoading(false);
    }
  }, [city, search, tag]);

  useEffect(() => {
    let active = true;
    Promise.all([
      communityRequest('/stats'),
      communityRequest('/prompts'),
      communityRequest('/discussions?limit=6'),
    ])
      .then(([nextStats, nextPrompts, nextDiscussions]) => {
        if (!active) return;
        if (
          !Number.isFinite(nextStats.members) ||
          !Number.isFinite(nextStats.stories) ||
          !Array.isArray(nextPrompts.archive) ||
          !Array.isArray(nextDiscussions.discussions)
        ) {
          throw new Error('The community service returned incomplete data.');
        }
        setCommunityError('');
        setStats(nextStats);
        setPrompts(nextPrompts);
        setDiscussions(nextDiscussions.discussions);
      })
      .catch((error) => {
        if (active) {
          setCommunityError(error.message);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    loadStories();
  }, [loadStories]);

  const submitStory = async (event) => {
    event.preventDefault();
    if (!profile) {
      toast.error('Join The Wrong Crowd before sharing your story.');
      return;
    }
    const form = event.currentTarget;
    const data = new FormData(form);
    setSubmitting(true);
    try {
      let photoId = null;
      const photo = data.get('photo');
      if (photo instanceof File && photo.size > 0) {
        const upload = new FormData();
        upload.append('file', photo);
        const uploaded = await communityRequest('/upload', { method: 'POST', body: upload });
        photoId = uploaded.photo_id;
      }
      const result = await communityRequest('/stories', {
        method: 'POST',
        body: JSON.stringify({
          display_name: data.get('display_name'),
          city: data.get('city'),
          when_called: data.get('when_called'),
          what_next: data.get('what_next'),
          building_now: data.get('building_now'),
          tags: data.getAll('tags'),
          photo_id: photoId,
          consent_publication: data.get('consent_publication') === 'on',
        }),
      });
      trackEvent('story_submit');
      toast.success(result.message);
      form.reset();
      setFormOpen(false);
    } catch (error) {
      toast.error(`Could not submit your story: ${error.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const submitDiscussion = async (event) => {
    event.preventDefault();
    if (!profile) {
      toast.error('Join The Wrong Crowd before starting a discussion.');
      return;
    }
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      const result = await communityRequest('/discussions', {
        method: 'POST',
        body: JSON.stringify({
          kind: data.get('kind'),
          title: data.get('title'),
          body: data.get('body'),
          tags: [],
        }),
      });
      trackEvent('discussion_create');
      toast.success(result.status === 'pending' ? 'Your first discussion is in the moderation queue.' : 'Discussion posted.');
      form.reset();
      setDiscussionOpen(false);
      const next = await communityRequest('/discussions?limit=6');
      setDiscussions(next.discussions);
    } catch (error) {
      toast.error(`Could not create discussion: ${error.message}`);
    }
  };

  const vote = async (choiceId) => {
    if (!profile) {
      toast.error('Join The Wrong Crowd to vote on designs.');
      return;
    }
    try {
      await communityRequest(`/prompts/${prompts.current.id}/vote`, {
        method: 'POST',
        body: JSON.stringify({ choice_id: choiceId }),
      });
      trackEvent('design_vote');
      const next = await communityRequest('/prompts');
      setPrompts(next);
      toast.success('Your design vote is in.');
    } catch (error) {
      toast.error(`Could not record your vote: ${error.message}`);
    }
  };

  return (
    <main className="min-h-screen bg-[#F4F2EE] text-[#121212]" data-testid="community-home">
      <section className="bg-[#121212] px-4 py-16 text-white sm:py-24">
        <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[1.4fr_0.6fr] lg:items-end">
          <div>
            <p className="mb-5 text-[10px] font-bold tracking-[0.3em] text-[#C81E28]">NALAYAK COMMUNITY</p>
            <h1 className="max-w-4xl font-display text-5xl font-black uppercase leading-[0.92] tracking-tight sm:text-7xl lg:text-8xl">
              THE WRONG<br />CROWD.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-white/75 sm:text-2xl">They called us nalayak. Look at us now.</p>
            <a href="#share-story" className="mt-8 inline-flex min-h-12 items-center gap-3 bg-[#C81E28] px-6 text-xs font-bold uppercase tracking-[0.18em] hover:bg-[#a91620]">
              JOIN FREE <ArrowRight size={16} />
            </a>
          </div>
          <div className="grid grid-cols-2 gap-3 border-t border-white/20 pt-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
            <div>
              <p className="font-display text-4xl font-bold">{stats?.members?.toLocaleString('en-IN') || '—'}</p>
              <p className="mt-1 text-[10px] tracking-[0.2em] text-white/55">IN THE CROWD</p>
            </div>
            <div>
              <p className="font-display text-4xl font-bold">{stats?.stories?.toLocaleString('en-IN') || '—'}</p>
              <p className="mt-1 text-[10px] tracking-[0.2em] text-white/55">STORIES SHARED</p>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-16 px-4 py-10 sm:space-y-20 sm:py-16">
        {communityError && (
          <p role="status" className="border border-[#C81E28]/30 bg-white px-5 py-4 text-sm text-[#6E6C68]">
            Some community features are temporarily unavailable. Please try again later.
          </p>
        )}
        <section id="share-story" className="scroll-mt-8 space-y-5">
          <JoinPrompt user={user} profile={profile} join={join} />
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-[10px] font-bold tracking-[0.25em] text-[#C81E28]">YOUR STORY MATTERS</p>
              <h2 className="mt-2 font-display text-3xl font-black uppercase sm:text-4xl">Share your story.</h2>
            </div>
            <Button onClick={() => setFormOpen((open) => !open)}>
              {formOpen ? 'CLOSE FORM' : 'TELL YOUR STORY'}
            </Button>
          </div>
          {formOpen && (
            <form onSubmit={submitStory} className="grid gap-5 border border-[#dedbd5] bg-white p-5 sm:p-8" data-testid="story-submit-form">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-2 text-xs font-bold uppercase tracking-wider">
                  Name
                  <input name="display_name" defaultValue={user?.name || ''} required minLength="2" maxLength="80" className="community-input" />
                </label>
                <label className="space-y-2 text-xs font-bold uppercase tracking-wider">
                  City
                  <input name="city" maxLength="80" className="community-input" />
                </label>
              </div>
              <label className="space-y-2 text-xs font-bold uppercase tracking-wider">
                When were you first called nalayak?
                <textarea name="when_called" required minLength="5" maxLength="500" rows="3" className="community-input resize-y" />
              </label>
              <label className="space-y-2 text-xs font-bold uppercase tracking-wider">
                What did you do next?
                <textarea name="what_next" required minLength="5" maxLength="1200" rows="3" className="community-input resize-y" />
              </label>
              <label className="space-y-2 text-xs font-bold uppercase tracking-wider">
                What are you building now?
                <textarea name="building_now" required minLength="5" maxLength="1200" rows="3" className="community-input resize-y" />
              </label>
              <fieldset className="space-y-3">
                <legend className="text-xs font-bold uppercase tracking-wider">Pick up to five tags</legend>
                <div className="flex flex-wrap gap-2">
                  {TAGS.map(([value, label]) => (
                    <label key={value} className="cursor-pointer">
                      <input
                        name="tags"
                        type="checkbox"
                        value={value}
                        className="peer sr-only"
                        onChange={(event) => {
                          const selected = event.currentTarget.form.querySelectorAll('input[name="tags"]:checked');
                          if (selected.length > 5) {
                            event.currentTarget.checked = false;
                            toast.error('Choose up to five tags.');
                          }
                        }}
                      />
                      <span className="inline-flex min-h-9 items-center border border-[#dedbd5] px-3 text-[10px] font-bold tracking-wider peer-checked:border-[#C81E28] peer-checked:bg-[#C81E28] peer-checked:text-white">{label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="flex cursor-pointer items-center gap-3 text-xs">
                <Camera size={18} aria-hidden="true" />
                <span>Optional photo · JPG, PNG or WebP · max 8 MB</span>
                <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" className="block max-w-full text-xs file:mr-3 file:border-0 file:bg-[#121212] file:px-3 file:py-2 file:text-white" />
              </label>
              <label className="flex items-start gap-3 text-xs leading-relaxed text-[#6E6C68]">
                <input name="consent_publication" type="checkbox" required className="mt-0.5 accent-[#C81E28]" />
                <span>I consent to this story being published in The Wrong Crowd and being considered for the NALAYAK homepage or social media. I have not included private information about anyone else.</span>
              </label>
              <Button type="submit" disabled={submitting || !profile} className="w-full sm:w-fit">
                {submitting ? 'SENDING…' : 'SUBMIT FOR REVIEW'} <Send size={14} />
              </Button>
              {!profile && <p className="text-xs text-[#6E6C68]">Join the free community above before submitting.</p>}
            </form>
          )}
        </section>

        <section className="space-y-6" aria-labelledby="story-wall-title">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p className="text-[10px] font-bold tracking-[0.25em] text-[#C81E28]">REAL PEOPLE. REAL STORIES.</p>
              <h2 id="story-wall-title" className="mt-2 font-display text-3xl font-black uppercase sm:text-4xl">The story wall.</h2>
            </div>
            <form
              className="flex w-full max-w-lg gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                setSearch(searchInput.trim());
                setCity(cityInput.trim());
              }}
            >
              <label htmlFor="community-search" className="sr-only">Search stories</label>
              <input id="community-search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search stories or cities" className="community-input min-w-0 flex-1" />
              <label htmlFor="community-city" className="sr-only">Filter stories by city</label>
              <input id="community-city" value={cityInput} onChange={(event) => setCityInput(event.target.value)} placeholder="City" className="community-input min-w-0 w-28" />
              <Button type="submit">SEARCH</Button>
            </form>
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Filter stories by topic">
            <button onClick={() => setTag('')} className={`min-h-10 border px-4 text-[10px] font-bold tracking-widest ${!tag ? 'border-[#121212] bg-[#121212] text-white' : 'border-[#dedbd5] bg-white'}`}>ALL STORIES</button>
            {TAGS.map(([value, label]) => (
              <button key={value} onClick={() => setTag(value)} className={`min-h-10 border px-4 text-[10px] font-bold tracking-widest ${tag === value ? 'border-[#121212] bg-[#121212] text-white' : 'border-[#dedbd5] bg-white'}`}>{label}</button>
            ))}
          </div>
          {stories.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {stories.map((story) => <StoryCard key={story.id} story={story} />)}
            </div>
          ) : (
            <div className="border border-dashed border-[#c9c5bd] px-5 py-12 text-center text-sm text-[#6E6C68]">
              {loading
                ? 'Loading stories…'
                : storiesError
                  ? `Stories are temporarily unavailable. ${storiesError}`
                  : 'No approved stories match this search yet. Be the first to share yours.'}
            </div>
          )}
          {hasMore && (
            <div className="text-center">
              <Button onClick={() => loadStories({ nextPage: page + 1, append: true })} disabled={loading}>
                {loading ? 'LOADING…' : 'LOAD MORE STORIES'} <ArrowRight size={14} />
              </Button>
            </div>
          )}
        </section>

        {prompts.current && (
          <section className="grid gap-8 bg-[#121212] p-6 text-white sm:p-10 lg:grid-cols-[1fr_0.8fr]">
            <div>
              <p className="text-[10px] font-bold tracking-[0.25em] text-[#C81E28]">THIS WEEK’S PROMPT</p>
              <h2 className="mt-3 font-display text-3xl font-black uppercase">{prompts.current.title}</h2>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/70">{prompts.current.body}</p>
              {prompts.current.design_choices?.length > 0 && (
                <div className="mt-6 flex flex-wrap gap-2">
                  {prompts.current.design_choices.map((choice) => (
                    <button key={choice.id} onClick={() => vote(choice.id)} className="min-h-10 border border-white/30 px-4 text-xs font-bold hover:border-[#C81E28] hover:bg-[#C81E28]">
                      {choice.label} <span className="ml-2 text-white/60">{prompts.current.vote_counts?.[choice.id] || 0}</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="mt-7 bg-white p-4 text-[#121212] sm:p-5">
                <CommentThread targetType="prompt" targetId={prompts.current.id} user={user} profile={profile} />
              </div>
            </div>
            <div className="border-t border-white/20 pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
              <p className="text-[10px] font-bold tracking-[0.2em] text-white/50">PAST PROMPTS</p>
              <ul className="mt-4 space-y-3">
                {prompts.archive.slice(0, 4).map((prompt) => (
                  <li key={prompt.id} className="border-b border-white/15 pb-3">
                    <p className="font-display text-lg font-bold uppercase">{prompt.title}</p>
                    <p className="mt-1 text-xs text-white/55">{prompt.body}</p>
                  </li>
                ))}
                {!prompts.archive.length && <li className="text-xs text-white/50">A new prompt lands here every week.</li>}
              </ul>
            </div>
          </section>
        )}

        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold tracking-[0.25em] text-[#C81E28]">IDEAS, QUESTIONS, ALL OF IT</p>
              <h2 className="mt-2 font-display text-3xl font-black uppercase sm:text-4xl">The conversation.</h2>
            </div>
            <Button onClick={() => setDiscussionOpen((open) => !open)}>{discussionOpen ? 'CANCEL' : 'START A DISCUSSION'}</Button>
          </div>
          {discussionOpen && (
            <form onSubmit={submitDiscussion} className="grid gap-4 border border-[#dedbd5] bg-white p-5 sm:grid-cols-2 sm:p-7" data-testid="discussion-form">
              <label className="space-y-2 text-xs font-bold uppercase tracking-wider">Type
                <select name="kind" className="community-input">
                  <option value="question">Question</option>
                  <option value="idea">Idea</option>
                  <option value="advice">Advice</option>
                  <option value="collab">Collab</option>
                </select>
              </label>
              <label className="space-y-2 text-xs font-bold uppercase tracking-wider sm:col-span-2">Title
                <input name="title" required minLength="5" maxLength="120" className="community-input" />
              </label>
              <label className="space-y-2 text-xs font-bold uppercase tracking-wider sm:col-span-2">What’s on your mind?
                <textarea name="body" required minLength="10" maxLength="2000" rows="4" className="community-input resize-y" />
              </label>
              <Button type="submit" className="sm:col-span-2 sm:w-fit">POST DISCUSSION <Send size={14} /></Button>
            </form>
          )}
          <div className="grid gap-3">
            {discussions.map((discussion) => <DiscussionCard key={discussion.id} discussion={discussion} />)}
            {!discussions.length && <p className="border border-dashed border-[#c9c5bd] p-8 text-center text-sm text-[#6E6C68]">{communityError ? 'Discussions are temporarily unavailable.' : 'No discussions yet. Start one for the crowd.'}</p>}
          </div>
        </section>

        <PerksAndRules />
        {user && profile && <NotificationsPanel />}
      </div>
    </main>
  );
}

function StoryCard({ story }) {
  return (
    <article className="flex min-h-full flex-col border border-[#dedbd5] bg-white">
      {story.photo_url && <img src={`${backendBaseUrl()}${story.photo_url}`} alt={`Community story shared by ${story.display_name}`} loading="lazy" className="aspect-[4/3] w-full object-cover" />}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap gap-2">
          {story.tags.map((tag) => <span key={tag} className="bg-[#F4F2EE] px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-[#6E6C68]">{tag.replace(/-/g, ' ')}</span>)}
        </div>
        <p className="mt-4 line-clamp-4 text-sm leading-relaxed text-[#343330]">{story.excerpt}</p>
        <div className="mt-auto flex items-end justify-between gap-3 pt-6">
          <div>
            <Link to={`/community/profile/${story.author_id}`} className="font-display text-lg font-bold uppercase hover:text-[#C81E28]">{story.display_name}</Link>
            {story.city && <p className="mt-1 text-[10px] uppercase tracking-[0.15em] text-[#6E6C68]">{story.city}</p>}
            <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-[#8b8984]">{new Date(story.approved_at || story.created_at).toLocaleDateString()}</p>
          </div>
          <span className="flex items-center gap-1.5 text-xs text-[#6E6C68]"><Heart size={14} /> {story.support_count}</span>
        </div>
        <Link to={`/community/story/${story.slug}`} className="mt-5 inline-flex min-h-10 items-center justify-between border-t border-[#e7e4df] pt-3 text-[10px] font-bold uppercase tracking-[0.16em]">
          READ THEIR STORY <ArrowRight size={14} />
        </Link>
      </div>
    </article>
  );
}

function DiscussionCard({ discussion }) {
  return (
    <article className="border border-[#dedbd5] bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-2 text-[9px] font-bold uppercase tracking-[0.16em] text-[#6E6C68]">
        {discussion.pinned && <Pin size={12} className="text-[#C81E28]" />}
        <span>{discussion.kind}</span>
        <span aria-hidden="true">·</span>
        <Link to={`/community/profile/${discussion.member_id}`} className="hover:text-[#C81E28]">{discussion.display_name}</Link>
      </div>
      <h3 className="mt-3 font-display text-xl font-bold uppercase">{discussion.title}</h3>
      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[#6E6C68]">{discussion.body}</p>
      <Link to={`/community/discussion/${discussion.slug}`} className="mt-4 inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em]">
        JOIN THE THREAD <MessageCircle size={14} />
      </Link>
    </article>
  );
}

function PerksAndRules() {
  const perks = ['Early drop access', 'Member pricing', 'Design vote', 'Founding 500 OG badge'];
  return (
    <section className="grid gap-10 border-y border-[#d8d5cf] py-10 lg:grid-cols-[1.1fr_0.9fr]">
      <div>
        <p className="text-[10px] font-bold tracking-[0.25em] text-[#C81E28]">THE GOOD STUFF</p>
        <h2 className="mt-2 font-display text-3xl font-black uppercase">A crowd with perks.</h2>
        <div className="mt-6 grid gap-2 sm:grid-cols-2">
          {perks.map((perk) => <div key={perk} className="flex min-h-14 items-center gap-3 border border-[#dedbd5] bg-white px-4 text-sm font-bold uppercase"><Check size={16} className="text-[#C81E28]" /> {perk}</div>)}
        </div>
      </div>
      <div>
        <p className="text-[10px] font-bold tracking-[0.25em] text-[#C81E28]">HOUSE RULES</p>
        <h2 className="mt-2 font-display text-3xl font-black uppercase">Keep it real. Keep it kind.</h2>
        <ul className="mt-5 space-y-3 text-sm leading-relaxed text-[#6E6C68]">
          <li>Share your own real story. Hindi, Hinglish, English — all welcome.</li>
          <li>No hate, harassment, spam, or selling. Report anything that crosses the line.</li>
          <li>Respect privacy. Don’t share someone else’s personal information without consent.</li>
          <li>Stories are reviewed before publication. We never invent customer stories.</li>
        </ul>
      </div>
    </section>
  );
}

function CommentThread({ targetType, targetId, user, profile }) {
  const [comments, setComments] = useState([]);
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [editBody, setEditBody] = useState('');
  const [muted, setMuted] = useState(false);

  const refresh = useCallback(async () => {
    const result = await communityRequest(`/comments?target_type=${targetType}&target_id=${encodeURIComponent(targetId)}`);
    setComments(result.comments);
  }, [targetId, targetType]);

  useEffect(() => {
    refresh().catch((error) => toast.error(`Could not load comments: ${error.message}`));
  }, [refresh]);

  useEffect(() => {
    if (!profile) return;
    communityRequest('/me')
      .then((result) => setMuted((result.muted_thread_ids || []).includes(`${targetType}:${targetId}`)))
      .catch((error) => console.error('Unable to load thread preferences:', error));
  }, [profile, targetId, targetType]);

  const submit = async (event) => {
    event.preventDefault();
    if (!profile) {
      toast.error('Join The Wrong Crowd to comment.');
      return;
    }
    try {
      const result = await communityRequest('/comments', {
        method: 'POST',
        body: JSON.stringify({ target_type: targetType, target_id: targetId, parent_id: replyTo?.id || null, body }),
      });
      trackEvent(replyTo ? 'reply_post' : targetType === 'prompt' ? 'prompt_reply' : 'comment_post');
      toast.success(result.message);
      setBody('');
      setReplyTo(null);
      if (result.status === 'approved') await refresh();
    } catch (error) {
      toast.error(`Could not post comment: ${error.message}`);
    }
  };

  const report = async (comment) => {
    if (!user) {
      toast.error('Sign in to report a comment.');
      return;
    }
    try {
      await communityRequest('/reports', {
        method: 'POST',
        body: JSON.stringify({ target_type: 'comment', target_id: comment.id, reason: 'other', details: '' }),
      });
      toast.success('Thanks. The moderation team will review this comment.');
    } catch (error) {
      toast.error(error.message);
    }
  };

  const block = async (memberId) => {
    if (!user || memberId === user.id) return;
    if (!window.confirm('Block this member? Their future activity will be hidden from you.')) return;
    try {
      await communityRequest(`/blocks/${encodeURIComponent(memberId)}`, { method: 'PUT' });
      toast.success('Member blocked.');
      await refresh();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const updateComment = async (commentId) => {
    try {
      await communityRequest(`/comments/${commentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ body: editBody }),
      });
      setEditing(null);
      await refresh();
      toast.success('Comment updated.');
    } catch (error) {
      toast.error(error.message);
    }
  };

  const removeComment = async (commentId) => {
    if (!window.confirm('Delete your comment?')) return;
    try {
      await communityRequest(`/comments/${commentId}`, { method: 'DELETE' });
      setComments((current) => current.filter((comment) => comment.id !== commentId));
      toast.success('Comment deleted.');
    } catch (error) {
      toast.error(error.message);
    }
  };

  const toggleMute = async () => {
    try {
      const thread = `${targetType}:${targetId}`;
      await communityRequest(`/threads/${encodeURIComponent(thread)}/mute`, { method: muted ? 'DELETE' : 'PUT' });
      setMuted((value) => !value);
      toast.success(muted ? 'Thread unmuted.' : 'Thread muted.');
    } catch (error) {
      toast.error(error.message);
    }
  };

  const renderComment = (comment, depth = 0) => {
    const replies = comments.filter((item) => item.parent_id === comment.id);
    const isOwner = user?.id === comment.member_id;
    return (
      <li key={comment.id} className={`border-l border-[#dedbd5] pl-4 ${depth ? 'ml-4 mt-4' : ''}`}>
        <div className="flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-wider text-[#6E6C68]">
          <Link to={`/community/profile/${comment.member_id}`} className="font-bold text-[#121212] hover:text-[#C81E28]">{comment.display_name}</Link>
          <span>{new Date(comment.created_at).toLocaleDateString()}</span>
        </div>
        {editing === comment.id ? (
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <input value={editBody} onChange={(event) => setEditBody(event.target.value)} maxLength="1000" className="community-input" aria-label="Edit comment" />
            <Button onClick={() => updateComment(comment.id)} className="shrink-0">SAVE</Button>
          </div>
        ) : <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed"><MentionText comment={comment} /></p>}
        <div className="mt-2 flex flex-wrap gap-4 text-[10px] font-bold uppercase tracking-wider text-[#6E6C68]">
          {profile && <button onClick={() => setReplyTo(comment)} className="hover:text-[#C81E28]">REPLY</button>}
          {isOwner && <button onClick={() => { setEditing(comment.id); setEditBody(comment.body); }} className="hover:text-[#C81E28]">EDIT</button>}
          {isOwner && <button onClick={() => removeComment(comment.id)} className="hover:text-[#C81E28]">DELETE</button>}
          {user && !isOwner && <button onClick={() => report(comment)} className="hover:text-[#C81E28]">REPORT</button>}
          {user && !isOwner && <button onClick={() => block(comment.member_id)} className="hover:text-[#C81E28]">BLOCK MEMBER</button>}
        </div>
        {replies.length > 0 && <ul className="mt-3 space-y-3">{replies.map((reply) => renderComment(reply, depth + 1))}</ul>}
      </li>
    );
  };

  return (
    <section className="space-y-5" aria-label="Community comments">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#dedbd5] pb-3">
        <h2 className="font-display text-2xl font-black uppercase">The conversation <span className="text-sm font-normal text-[#6E6C68]">({comments.length})</span></h2>
        {profile && <button onClick={toggleMute} className="flex min-h-10 items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[#6E6C68]"><Bell size={14} /> {muted ? 'UNMUTE THREAD' : 'MUTE THREAD'}</button>}
      </div>
      {comments.length > 0 ? <ul className="space-y-5">{comments.filter((comment) => !comment.parent_id).map((comment) => renderComment(comment))}</ul> : <p className="text-sm text-[#6E6C68]">No comments yet. Be kind and start the conversation.</p>}
      {replyTo && <div className="text-xs text-[#6E6C68]">Replying to {replyTo.display_name} <button onClick={() => setReplyTo(null)} className="ml-2 underline">CANCEL</button></div>}
      {profile ? (
        <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
          <label htmlFor="community-comment" className="sr-only">Write a comment</label>
          <input id="community-comment" value={body} onChange={(event) => setBody(event.target.value)} required minLength="2" maxLength="1000" placeholder="Add to the conversation. Use @username to mention a member." className="community-input flex-1" />
          <Button type="submit">POST <Send size={14} /></Button>
        </form>
      ) : (
        <p className="text-sm text-[#6E6C68]"><Link to="/account" className="font-bold underline underline-offset-4">Sign in</Link> and join the free community to comment.</p>
      )}
    </section>
  );
}

function StoryPage({ slug, user, profile, join }) {
  const [story, setStory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [supporting, setSupporting] = useState(false);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setStory(null);
    communityRequest(`/stories/${encodeURIComponent(slug)}`)
      .then((result) => {
        if (active) {
          setStory(result.story);
          trackEvent('story_approved_view');
        }
      })
      .catch((error) => {
        if (active) toast.error(error.message);
      })
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [slug]);
  useSeo(story ? `${story.display_name} — The Wrong Crowd` : 'Community Story', story?.excerpt || 'Read a story from The Wrong Crowd community.', { canonical: `/community/story/${slug}` });

  const support = async () => {
    if (!profile) {
      toast.error('Join The Wrong Crowd to support this story.');
      return;
    }
    setSupporting(true);
    try {
      const result = await communityRequest(`/stories/${story.id}/support`, { method: 'POST' });
      if (!result.already_supported) {
        setStory((current) => ({ ...current, support_count: current.support_count + 1 }));
        trackEvent('story_support');
        toast.success('Your support means a lot.');
      } else toast.info('You’ve already supported this story.');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSupporting(false);
    }
  };

  const reportStory = async () => {
    if (!user) {
      toast.error('Sign in to report a story.');
      return;
    }
    try {
      await communityRequest('/reports', {
        method: 'POST',
        body: JSON.stringify({ target_type: 'story', target_id: story.id, reason: 'other', details: '' }),
      });
      toast.success('Thanks. The moderation team will review this story.');
    } catch (error) {
      toast.error(error.message);
    }
  };

  if (loading) return <LoadingCommunity />;
  if (!story) return <CommunityNotFound />;
  return (
    <main className="min-h-screen bg-[#F4F2EE] px-4 py-10 text-[#121212] sm:py-16">
      <article className="mx-auto max-w-4xl">
        <Link to="/community" className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em]"><ArrowLeft size={14} /> THE WRONG CROWD</Link>
        <div className="mt-8 flex flex-wrap gap-2">{story.tags.map((item) => <span key={item} className="bg-white px-3 py-1 text-[10px] font-bold uppercase tracking-wider">{item.replace(/-/g, ' ')}</span>)}</div>
        <h1 className="mt-5 font-display text-4xl font-black uppercase sm:text-6xl">{story.display_name}’s story</h1>
        <div className="mt-3 flex gap-3 text-xs uppercase tracking-wider text-[#6E6C68]"><span>{story.city}</span><span>{new Date(story.approved_at || story.created_at).toLocaleDateString()}</span></div>
        {story.photo_url && <img src={`${backendBaseUrl()}${story.photo_url}`} alt={`Photo shared by ${story.display_name}`} className="mt-8 max-h-[640px] w-full object-cover" />}
        <div className="mt-8 space-y-7 border-y border-[#d8d5cf] py-8 text-base leading-relaxed sm:text-lg">
          <StoryAnswer title="When were you first called nalayak?" body={story.when_called} />
          <StoryAnswer title="What did you do next?" body={story.what_next} />
          <StoryAnswer title="What are you building now?" body={story.building_now} />
        </div>
        <div className="my-8 flex flex-wrap items-center justify-between gap-4">
          <Link to={`/community/profile/${story.author_id}`} className="text-sm font-bold uppercase underline underline-offset-4">{story.display_name}{story.city ? ` · ${story.city}` : ''}</Link>
          <Button onClick={support} disabled={supporting}><Heart size={15} /> I FEEL THIS · {story.support_count}</Button>
        </div>
        {user && <button onClick={reportStory} className="mb-6 flex min-h-10 items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[#6E6C68]"><ShieldAlert size={14} /> REPORT STORY</button>}
        <div className="mb-12"><JoinPrompt user={user} profile={profile} join={join} /></div>
        <CommentThread targetType="story" targetId={story.id} user={user} profile={profile} />
      </article>
    </main>
  );
}

function StoryAnswer({ title, body }) {
  return <section><h2 className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[#C81E28]">{title}</h2><p>{body}</p></section>;
}

function DiscussionPage({ slug, user, profile, join }) {
  const [discussion, setDiscussion] = useState(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    setLoaded(false);
    setDiscussion(null);
    communityRequest(`/discussions/${encodeURIComponent(slug)}`)
      .then((result) => active && setDiscussion(result.discussion))
      .catch((error) => active && toast.error(error.message))
      .finally(() => active && setLoaded(true));
    return () => { active = false; };
  }, [slug]);
  useSeo(discussion?.title || 'Community Discussion', discussion?.body || 'Join the conversation in The Wrong Crowd.', { canonical: `/community/discussion/${slug}` });
  if (!loaded) return <LoadingCommunity />;
  if (!discussion) return <CommunityNotFound />;
  return (
    <main className="min-h-screen bg-[#F4F2EE] px-4 py-10 text-[#121212] sm:py-16">
      <article className="mx-auto max-w-4xl">
        <Link to="/community" className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em]"><ArrowLeft size={14} /> THE WRONG CROWD</Link>
        <div className="mt-8 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[#C81E28]">{discussion.pinned && <Pin size={12} />} {discussion.kind}</div>
        <h1 className="mt-4 font-display text-4xl font-black uppercase sm:text-6xl">{discussion.title}</h1>
        <p className="mt-4 text-xs uppercase tracking-wider text-[#6E6C68]">Started by <Link to={`/community/profile/${discussion.member_id}`} className="font-bold underline">{discussion.display_name}</Link> · {new Date(discussion.created_at).toLocaleDateString()}</p>
        <p className="mt-8 whitespace-pre-wrap border-y border-[#d8d5cf] py-8 text-lg leading-relaxed">{discussion.body}</p>
        <div className="my-7 flex justify-end">
          <Button
            onClick={async () => {
              if (!profile) { toast.error('Join The Wrong Crowd to support discussions.'); return; }
              try {
                const result = await communityRequest(`/discussions/${discussion.id}/support`, { method: 'POST' });
                if (!result.already_supported) {
                  trackEvent('story_support');
                  setDiscussion((current) => ({ ...current, support_count: (current.support_count || 0) + 1 }));
                } else toast.info('You’ve already supported this discussion.');
              } catch (error) { toast.error(error.message); }
            }}
          >
            <Heart size={15} /> SUPPORT · {discussion.support_count || 0}
          </Button>
        </div>
        {user && (
          <button
            onClick={async () => {
              try {
                await communityRequest('/reports', {
                  method: 'POST',
                  body: JSON.stringify({ target_type: 'discussion', target_id: discussion.id, reason: 'other', details: '' }),
                });
                toast.success('Thanks. The moderation team will review this discussion.');
              } catch (error) { toast.error(error.message); }
            }}
            className="mb-6 flex min-h-10 items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[#6E6C68]"
          >
            <ShieldAlert size={14} /> REPORT DISCUSSION
          </button>
        )}
        <div className="mb-12"><JoinPrompt user={user} profile={profile} join={join} /></div>
        <CommentThread targetType="discussion" targetId={discussion.id} user={user} profile={profile} />
      </article>
    </main>
  );
}

function MemberProfile({ memberId, user }) {
  const [data, setData] = useState(null);
  const [ownStories, setOwnStories] = useState([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    setLoaded(false);
    setData(null);
    setOwnStories([]);
    communityRequest(`/profiles/${encodeURIComponent(memberId)}`)
      .then(async (result) => {
        if (!active) return;
        setData(result);
        if (user?.id === memberId) {
          const own = await communityRequest('/me/stories');
          if (active) setOwnStories(own.stories);
        }
      })
      .catch((error) => active && toast.error(error.message))
      .finally(() => active && setLoaded(true));
    return () => { active = false; };
  }, [memberId, user?.id]);
  useSeo(data?.profile?.display_name ? `${data.profile.display_name} — Community profile` : 'Community profile', 'A member of The Wrong Crowd.');
  if (!loaded) return <LoadingCommunity />;
  if (!data) return <CommunityNotFound />;
  const ownProfile = user?.id === memberId;
  return (
    <main className="min-h-screen bg-[#F4F2EE] px-4 py-10 text-[#121212] sm:py-16">
      <div className="mx-auto max-w-6xl">
        <Link to="/community" className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em]"><ArrowLeft size={14} /> THE WRONG CROWD</Link>
        <section className="mt-8 flex flex-col gap-6 border-b border-[#d8d5cf] pb-8 sm:flex-row sm:items-center">
          {data.profile.avatar_url ? <img src={`${backendBaseUrl()}${data.profile.avatar_url}`} alt="" className="h-24 w-24 rounded-full object-cover" /> : <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#121212] text-white"><UserRound size={36} /></div>}
          <div>
            <h1 className="font-display text-4xl font-black uppercase">{data.profile.display_name}</h1>
            <p className="mt-2 text-xs uppercase tracking-[0.16em] text-[#6E6C68]">@{data.profile.username}{data.profile.city ? ` · ${data.profile.city}` : ''} · MEMBER SINCE {new Date(data.profile.joined_at).toLocaleDateString()}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {data.profile.badges.map((badge) => <span key={badge} className="bg-[#C81E28] px-3 py-1 text-[9px] font-bold uppercase tracking-wider text-white">{badge.replace(/_/g, ' ')}</span>)}
            </div>
          </div>
        </section>
        <div className="grid grid-cols-3 gap-3 py-6 text-center">
          <ProfileCount value={data.story_count} label="STORIES" />
          <ProfileCount value={data.discussion_count} label="DISCUSSIONS" />
          <ProfileCount value={data.supports_received} label="SUPPORT RECEIVED" />
        </div>
        {ownProfile && ownStories.length > 0 && <OwnStoryList stories={ownStories} onChange={setOwnStories} />}
        <section className="mt-8">
          <h2 className="font-display text-2xl font-black uppercase">Stories</h2>
          {data.stories.length ? <div className="mt-4 grid gap-4 md:grid-cols-2">{data.stories.map((story) => <StoryCard key={story.id} story={story} />)}</div> : <p className="mt-3 text-sm text-[#6E6C68]">No published stories yet.</p>}
        </section>
        <section className="mt-10">
          <h2 className="font-display text-2xl font-black uppercase">Discussions</h2>
          <div className="mt-4 grid gap-3">{data.discussions.map((item) => <DiscussionCard key={item.id} discussion={item} />)}</div>
        </section>
      </div>
    </main>
  );
}

function ProfileCount({ value, label }) {
  return <div className="border border-[#dedbd5] bg-white p-4"><p className="font-display text-2xl font-bold">{value}</p><p className="mt-1 text-[9px] tracking-[0.16em] text-[#6E6C68]">{label}</p></div>;
}

function OwnStoryList({ stories, onChange }) {
  const remove = async (story) => {
    if (!window.confirm('Delete your story and its photo from The Wrong Crowd?')) return;
    try {
      await communityRequest(`/stories/${story.id}`, { method: 'DELETE' });
      onChange((current) => current.filter((item) => item.id !== story.id));
      toast.success('Your story was removed.');
    } catch (error) { toast.error(error.message); }
  };
  return (
    <section className="mt-6 border border-[#dedbd5] bg-white p-5">
      <h2 className="font-display text-xl font-bold uppercase">Your published stories</h2>
      <ul className="mt-4 space-y-3">{stories.map((story) => <li key={story.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eee] pt-3"><div>{story.status === 'approved' ? <Link to={`/community/story/${story.slug}`} className="text-sm font-bold underline">{story.excerpt || story.slug}</Link> : <p className="text-sm font-bold">{story.excerpt || 'Your story'}</p>}<p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-[#6E6C68]">{story.status}</p></div><button onClick={() => remove(story)} className="flex min-h-10 items-center gap-2 text-[10px] font-bold uppercase text-[#C81E28]"><Trash2 size={14} /> DELETE STORY</button></li>)}</ul>
    </section>
  );
}

function NotificationsPanel() {
  const [notifications, setNotifications] = useState([]);
  const [sendingDigest, setSendingDigest] = useState(false);
  useEffect(() => {
    communityRequest('/notifications').then((result) => setNotifications(result.notifications)).catch((error) => console.error('Unable to load community notifications:', error));
  }, []);
  const markRead = async (item) => {
    try {
      await communityRequest(`/notifications/${item.id}/read`, { method: 'POST' });
      setNotifications((current) => current.map((notification) => notification.id === item.id ? { ...notification, read: true } : notification));
    } catch (error) { toast.error(error.message); }
  };
  if (!notifications.length) return null;
  return (
    <section className="border border-[#dedbd5] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold uppercase"><Bell size={17} /> Your community activity</h2>
        <Button
          disabled={sendingDigest}
          onClick={async () => {
            setSendingDigest(true);
            try {
              const result = await communityRequest('/notifications/digest', { method: 'POST' });
              toast.success(result.sent ? `Digest sent with ${result.count} unread updates.` : 'You have no unread activity to email.');
            } catch (error) {
              toast.error(`Could not send digest: ${error.message}`);
            } finally {
              setSendingDigest(false);
            }
          }}
          className="min-h-9 px-3 py-2 text-[9px]"
        >
          {sendingDigest ? 'SENDING…' : 'EMAIL UNREAD DIGEST'}
        </Button>
      </div>
      <ul className="mt-4 divide-y divide-[#eee]">{notifications.map((item) => <li key={item.id} className="flex items-start justify-between gap-4 py-3"><div><p className="text-sm">{item.message}</p><p className="mt-1 text-[10px] text-[#6E6C68]">{new Date(item.created_at).toLocaleString()}</p></div>{!item.read && <button onClick={() => markRead(item)} aria-label="Mark notification as read" className="min-h-10 text-[10px] font-bold uppercase text-[#C81E28]">MARK READ</button>}</li>)}</ul>
    </section>
  );
}

function LoadingCommunity() {
  return <main className="min-h-[55vh] bg-[#F4F2EE] px-4 py-20 text-center text-sm text-[#6E6C68]" aria-busy="true">Loading The Wrong Crowd…</main>;
}

function CommunityNotFound() {
  return <main className="min-h-[55vh] bg-[#F4F2EE] px-4 py-20 text-center"><p className="font-display text-3xl font-black uppercase">This story isn’t here.</p><Link to="/community" className="mt-5 inline-block text-sm font-bold underline">Back to the community</Link></main>;
}

export default function Community() {
  const { slug, memberId } = useParams();
  const { pathname } = useLocation();
  const { user, profile, join } = useCommunityUser();
  if (!slug && !memberId) return <CommunityHome user={user} profile={profile} join={join} />;
  if (pathname.startsWith('/community/story/')) return <StoryPage slug={slug} user={user} profile={profile} join={join} />;
  if (pathname.startsWith('/community/discussion/')) return <DiscussionPage slug={slug} user={user} profile={profile} join={join} />;
  return <MemberProfile memberId={memberId} user={user} />;
}
