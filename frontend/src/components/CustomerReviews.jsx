import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Star,
  ExternalLink,
  ShieldCheck,
  ArrowUpRight,
  ArrowDown,
  ArrowRight,
  X,
  MessageSquarePlus,
  CheckCircle2,
  ChevronDown,
  User,
  Shirt,
  Mail,
  FileText,
  PenLine,
} from 'lucide-react';
import { Reveal } from '@/components/Reveal';
import SafeImg from '@/components/SafeImg';
import { useLiveCatalog } from '@/services/catalog';
import { backendBaseUrl } from '@/services/backend';

export default function CustomerReviews() {
  const { products } = useLiveCatalog();
  const [reviewsList, setReviewsList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);
  const [visibleCount, setVisibleCount] = useState(6);
  const [sortBy, setSortBy] = useState('newest');

  const [meta, setMeta] = useState({
    sourceMode: 'community',
    isLiveGoogle: false,
    googleConfigured: false,
    attribution: 'NALAYAK Verified Dispatches',
    disclaimer: 'VERIFIED CUSTOMER & ATELIER DISPATCHES',
    placeName: 'NALAYAK STUDIOS',
    googleMapsUrl: null,
    rating: null,
    userRatingsTotal: null,
  });

  const [activeCategory, setActiveCategory] = useState('all');
  const [selectedReview, setSelectedReview] = useState(null);
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [customPieceInput, setCustomPieceInput] = useState(false);

  const [feedbackForm, setFeedbackForm] = useState({
    name: '',
    email: '',
    piece: 'General Atelier Experience',
    customPiece: '',
    rating: 5,
    highlight: '',
    quote: '',
  });

  // Re-usable review fetching logic from persistent backend API
  const fetchReviews = useCallback(() => {
    const apiBase = backendBaseUrl();
    setLoading(true);
    setFetchError(null);

    fetch(`${apiBase}/api/reviews`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP error ${res.status}`);
        return res.json();
      })
      .then((data) => {
        const list = Array.isArray(data?.reviews) ? data.reviews : [];
        setReviewsList(
          list.filter((review) => review.source !== 'google' || Boolean(data?.is_live_google))
        );
        setMeta({
          sourceMode: data?.source_mode || 'community',
          isLiveGoogle: Boolean(data?.is_live_google),
          googleConfigured: Boolean(data?.google_configured),
          attribution: data?.attribution || 'NALAYAK Verified Dispatches',
          disclaimer: data?.disclaimer || 'VERIFIED CUSTOMER & ATELIER DISPATCHES',
          placeName: data?.place_name || 'NALAYAK STUDIOS',
          googleMapsUrl: data?.google_maps_url || null,
          rating: data?.rating,
          userRatingsTotal: data?.user_ratings_total,
        });
      })
      .catch((err) => {
        console.warn('Customer reviews fetch error:', err);
        setFetchError('Unable to load reviews right now.');
        setReviewsList([]);
        setMeta({
          sourceMode: 'community',
          isLiveGoogle: false,
          googleConfigured: false,
          attribution: 'NALAYAK Verified Dispatches',
          disclaimer: 'VERIFIED CUSTOMER & ATELIER DISPATCHES',
          placeName: 'NALAYAK STUDIOS',
          googleMapsUrl: null,
          rating: null,
          userRatingsTotal: null,
        });
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  // Determine whether a review is genuinely associated with a specific product
  const isProductReview = useCallback((rev) => {
    // Google reviews are NEVER forced into product variants
    if (rev.source === 'google') return false;
    if (!rev.piece) return false;
    const pieceLower = rev.piece.toLowerCase();
    if (pieceLower.includes('general') || pieceLower.includes('atelier experience')) {
      return false;
    }
    // Check if review has an image or matches a catalog product with images
    if (rev.image || rev.photo_url || rev.photo) return true;
    if (rev.productSlug || rev.product_slug) return true;
    const found = products.find(
      (p) => p.name.toLowerCase() === pieceLower || p.slug.toLowerCase() === pieceLower
    );
    return Boolean(found && found.images && found.images.length > 0);
  }, [products]);

  // Resolve best genuine product image for product-specific reviews
  const getProductImage = useCallback((rev) => {
    if (rev.image) return rev.image;
    if (rev.photo_url) return rev.photo_url;
    if (rev.photo) return rev.photo;

    const slug = rev.productSlug || rev.product_slug;
    if (slug) {
      const found = products.find((p) => p.slug === slug);
      if (found && found.images && found.images[0]) return found.images[0];
    }

    if (rev.piece) {
      const match = products.find(
        (p) => p.name.toLowerCase() === rev.piece.toLowerCase() || p.slug === rev.piece.toLowerCase()
      );
      if (match && match.images && match.images[0]) return match.images[0];
    }

    return null;
  }, [products]);

  // Resolve product URL for product-specific review
  const getProductUrl = useCallback((rev) => {
    if (rev.source === 'google') return null;
    const slug = rev.productSlug || rev.product_slug;
    if (slug) return products.some((product) => product.slug === slug) ? `/product/${slug}` : null;

    if (rev.piece) {
      const found = products.find(
        (p) =>
          p.name.toLowerCase() === rev.piece.toLowerCase() ||
          p.slug.toLowerCase().includes(rev.piece.toLowerCase().replace(/\s+/g, '-'))
      );
      if (found) return `/product/${found.slug}`;
    }
    return null;
  }, [products]);

  // Compute available categories dynamically from genuine loaded reviews
  const categories = useMemo(() => {
    const list = [{ id: 'all', label: 'All reviews' }];
    const hasProductReviews = reviewsList.some((r) => isProductReview(r));
    const hasGoogleReviews = reviewsList.some((r) => r.source === 'google');
    const has5Star = reviewsList.some((r) => Number(r.rating) === 5);

    if (hasProductReviews) {
      list.push({ id: 'product', label: 'Product reviews' });
    }
    if (hasGoogleReviews || meta.isLiveGoogle) {
      list.push({ id: 'google', label: 'Google reviews' });
    }
    if (has5Star) {
      list.push({ id: '5star', label: '5-star reviews' });
    }
    return list;
  }, [reviewsList, meta.isLiveGoogle, isProductReview]);

  // Filter reviews based on active category
  const filteredReviews = useMemo(() => {
    if (activeCategory === 'all') return reviewsList;
    if (activeCategory === 'product') {
      return reviewsList.filter((r) => isProductReview(r));
    }
    if (activeCategory === 'google') {
      return reviewsList.filter((r) => r.source === 'google');
    }
    if (activeCategory === '5star') {
      return reviewsList.filter((r) => Number(r.rating) === 5);
    }
    return reviewsList.filter((r) => r.category === activeCategory);
  }, [reviewsList, activeCategory, isProductReview]);

  // Sliced reviews for "Load More" pagination
  const sortedReviews = useMemo(() => {
    const sorted = [...filteredReviews];
    if (sortBy === 'highest') {
      sorted.sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0));
    } else if (sortBy === 'lowest') {
      sorted.sort((a, b) => Number(a.rating || 0) - Number(b.rating || 0));
    } else {
      const getTimestamp = (review) => Date.parse(review.created_at || review.publish_time || review.date || '') || 0;
      sorted.sort((a, b) => getTimestamp(b) - getTimestamp(a));
    }
    return sorted;
  }, [filteredReviews, sortBy]);
  const displayedReviews = useMemo(() => sortedReviews.slice(0, visibleCount), [sortedReviews, visibleCount]);
  const ratingBreakdown = useMemo(() => {
    const ratedReviews = reviewsList.filter((review) => Number(review.rating) > 0);
    const ratings = [5, 4, 3, 2, 1].map((star) => ({
      star,
      count: ratedReviews.filter((review) => Math.round(Number(review.rating)) === star).length,
    }));
    const total = ratings.reduce((sum, rating) => sum + rating.count, 0);
    const average = total
      ? (ratedReviews.reduce((sum, review) => sum + Number(review.rating), 0) / ratedReviews.length).toFixed(1)
      : null;
    return { ratings, total, average };
  }, [reviewsList]);
  const summaryRating = meta.isLiveGoogle && Number(meta.rating) > 0
    ? Number(meta.rating)
    : Number(ratingBreakdown.average) || null;
  const summaryReviewCount = meta.isLiveGoogle
    ? Number(meta.userRatingsTotal) || reviewsList.length
    : reviewsList.length;

  if (loading || reviewsList.length === 0) return null;

  // Reset pagination when category changes
  const handleCategoryChange = (catId) => {
    setActiveCategory(catId);
    setVisibleCount(6);
  };

  // Handle escape key to close modals
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSelectedReview(null);
        setIsFeedbackModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [products]);

  const handleFeedbackSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');

    const cleanName = feedbackForm.name.trim();
    const resolvedPiece = customPieceInput
      ? feedbackForm.customPiece.trim()
      : feedbackForm.piece.trim();
    const cleanHighlight = feedbackForm.highlight.trim();
    const cleanQuote = feedbackForm.quote.trim();
    const cleanEmail = feedbackForm.email.trim();

    // Frontend validation
    if (!cleanName || cleanName.length < 2) {
      setSubmitError('Please enter your name or initials (at least 2 characters).');
      return;
    }
    if (!cleanQuote || cleanQuote.length < 10) {
      setSubmitError('Please write at least 10 characters of feedback.');
      return;
    }

    setSubmitting(true);
    const apiBase = backendBaseUrl();

    try {
      const res = await fetch(`${apiBase}/api/reviews/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail || undefined,
          piece: resolvedPiece || 'General Atelier Experience',
          rating: Number(feedbackForm.rating) || 5,
          highlight: cleanHighlight || undefined,
          quote: cleanQuote,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Submission failed. Please check your inputs and try again.');
      }

      setFeedbackSubmitted(true);
      fetchReviews();

      setTimeout(() => {
        setFeedbackSubmitted(false);
        setIsFeedbackModalOpen(false);
        setFeedbackForm({
          name: '',
          email: '',
          piece: 'General Atelier Experience',
          customPiece: '',
          rating: 5,
          highlight: '',
          quote: '',
        });
        setCustomPieceInput(false);
        fetchReviews();
      }, 2000);
    } catch (err) {
      setSubmitError(err.message || 'Network error submitting review. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      className="border-t border-line bg-paper px-4 py-12 md:px-8 md:py-12"
      data-testid="customer-reviews-section"
      aria-label="Customer reviews and ratings"
    >
      <div className="mx-auto max-w-[1440px]">
        <div className="mb-6 flex flex-col gap-5 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-2 text-xs font-semibold tracking-[0.16em] text-smoke uppercase">Customer feedback</p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
              Customer reviews
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-smoke">
              Honest feedback on the fit, feel and quality of NALAYAK pieces.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSubmitError('');
              setIsFeedbackModalOpen(true);
            }}
            className="inline-flex w-fit items-center justify-center gap-2 border border-ink bg-ink px-5 py-3 text-sm font-semibold text-paper transition-colors hover:bg-neutral-700"
          >
            <MessageSquarePlus size={16} />
            <span>Write a review</span>
          </button>
        </div>

        <div className="grid gap-8 border border-line bg-white p-5 sm:p-7 lg:grid-cols-[minmax(220px,0.8fr)_minmax(320px,1.2fr)]">
          <div className="flex items-center gap-5">
            <p className="font-display text-5xl font-bold leading-none text-ink sm:text-6xl">
              {loading ? '—' : summaryRating ? summaryRating.toFixed(1) : '—'}
            </p>
            <div>
              <div className="flex items-center gap-1 text-amber-600" aria-label={summaryRating ? `${summaryRating.toFixed(1)} out of 5 stars` : 'No ratings yet'}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    size={17}
                    className={summaryRating && star <= Math.floor(summaryRating) ? 'fill-current' : 'text-neutral-300'}
                  />
                ))}
              </div>
              <p className="mt-1 text-sm text-smoke">
                {loading
                  ? 'Loading ratings'
                  : meta.isLiveGoogle
                  ? `Based on ${summaryReviewCount} Google reviews`
                  : `Based on ${summaryReviewCount} customer reviews`}
              </p>
            </div>
          </div>

          <div className="space-y-2" role="group" aria-label="Rating breakdown from reviews shown">
            {ratingBreakdown.ratings.map(({ star, count }) => {
              const percentage = ratingBreakdown.total ? (count / ratingBreakdown.total) * 100 : 0;
              return (
                <div key={star} className="flex items-center gap-3 text-sm">
                  <span className="w-10 shrink-0 text-right text-smoke">{star} star</span>
                  <div
                    className="h-2 flex-1 overflow-hidden bg-neutral-200"
                    role="img"
                    aria-label={`${count} of ${ratingBreakdown.total} shown reviews rated ${star} stars`}
                  >
                    <div className="h-full bg-amber-600" style={{ width: `${percentage}%` }} />
                  </div>
                  <span className="w-6 text-right text-xs text-smoke">{count}</span>
                </div>
              );
            })}
            <p className="pt-1 text-xs text-smoke">
              {ratingBreakdown.total
                ? `Breakdown across ${ratingBreakdown.total} available ratings`
                : 'No ratings to break down yet'}
            </p>
          </div>
        </div>

        <div className="mb-5 mt-6 flex flex-col gap-4 border-b border-line pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="no-scrollbar flex max-w-full items-center gap-5 overflow-x-auto" role="tablist" aria-label="Filter reviews">
            {categories.map((c) => {
              const active = activeCategory === c.id;
              const count =
                c.id === 'all'
                  ? reviewsList.length
                  : c.id === 'product'
                  ? reviewsList.filter((r) => isProductReview(r)).length
                  : c.id === 'google'
                  ? reviewsList.filter((r) => r.source === 'google').length
                  : c.id === '5star'
                  ? reviewsList.filter((r) => Number(r.rating) === 5).length
                  : reviewsList.filter((r) => r.category === c.id).length;

              return (
                <button
                  key={c.id}
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleCategoryChange(c.id)}
                  data-testid={`reviews-filter-${c.id}`}
                  className={`relative shrink-0 py-2 text-sm transition-colors ${
                    active
                      ? 'font-semibold text-ink after:absolute after:inset-x-0 after:bottom-[-13px] after:h-[2px] after:bg-ink'
                      : 'text-smoke hover:text-ink'
                  }`}
                >
                  {c.label}
                  <span className="ml-1.5 text-xs text-smoke">({count})</span>
                </button>
              );
            })}
          </div>
          <label className="flex shrink-0 items-center gap-2 text-sm text-smoke">
            Sort by
            <select
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
              className="border border-line bg-white px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-ink"
              aria-label="Sort reviews"
            >
              <option value="newest">Most recent</option>
              <option value="highest">Highest rating</option>
              <option value="lowest">Lowest rating</option>
            </select>
          </label>
      </div>

      {/* ── 3. REVIEWS GRID OR RESTRAINED EMPTY / LOADING STATE ── */}
      {loading ? (
        /* Loading Skeleton State */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7 items-stretch">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="border border-line bg-white/60 p-6 animate-pulse flex flex-col justify-between h-[380px]"
            >
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-neutral-200" />
                  <div className="space-y-1.5 flex-grow">
                    <div className="h-3 bg-neutral-200 rounded w-24" />
                    <div className="h-2.5 bg-neutral-100 rounded w-32" />
                  </div>
                </div>
                <div className="h-4 bg-neutral-200 rounded w-3/4" />
                <div className="space-y-2">
                  <div className="h-3 bg-neutral-100 rounded w-full" />
                  <div className="h-3 bg-neutral-100 rounded w-5/6" />
                </div>
              </div>
              <div className="h-8 bg-neutral-200 rounded-full w-28 mt-4" />
            </div>
          ))}
        </div>
      ) : filteredReviews.length === 0 ? (
        /* Restrained, Authentic Empty State */
        <div className="text-center border border-dashed border-line p-8 bg-white/50 max-w-2xl mx-auto">
          <div className="w-12 h-12 mx-auto border border-line bg-ink/5 flex items-center justify-center mb-4">
            <span className="font-serif text-ink text-xl">✦</span>
          </div>
          <h3 className="font-display font-semibold text-xl tracking-tight text-ink mb-2">
            {fetchError ? 'Reviews are temporarily unavailable' : 'No reviews yet'}
          </h3>
          <p className="text-sm text-smoke max-w-md mx-auto mb-6 leading-relaxed">
            {fetchError
              ? 'We could not load reviews just now. Please try again later.'
              : 'Be the first to share your experience with a NALAYAK piece.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setSubmitError('');
              setIsFeedbackModalOpen(true);
            }}
            className="px-5 py-2.5 bg-ink text-paper text-xs uppercase tracking-widest font-bold hover:bg-neutral-800 transition-colors shadow-sm inline-flex items-center gap-2"
          >
            <MessageSquarePlus size={13} />
            <span>Write the first review</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 md:gap-5 xl:grid-cols-3">
          {displayedReviews.map((review, index) => {
            const hasProduct = isProductReview(review);
            const imageSrc = hasProduct ? getProductImage(review) : null;
            const productLink = hasProduct ? getProductUrl(review) : null;
            const isGoogle = review.source === 'google';

            return (
              <Reveal key={review.id} delay={0.04 + (index % 3) * 0.06} className="h-full">
                <article
                  className="group relative flex h-full flex-col overflow-hidden border border-line bg-white transition-shadow duration-300 hover:shadow-lg focus-within:ring-2 focus-within:ring-ink"
                  data-testid={`review-card-${review.id}`}
                >
                  {hasProduct && imageSrc && (
                    <div className="relative aspect-[16/10] overflow-hidden bg-neutral-100">
                      <SafeImg
                        id={imageSrc}
                        w={900}
                        alt={`${review.author} review for ${review.piece}`}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        onError={(event) => {
                          event.currentTarget.style.display = 'none';
                        }}
                      />
                      <span className="absolute left-4 top-4 bg-ink px-2.5 py-1.5 text-[9px] font-semibold tracking-[0.18em] text-paper uppercase">
                        PRODUCT REVIEW
                      </span>
                      {review.is_verified_buyer && (
                        <span className="absolute right-4 top-4 inline-flex items-center gap-1.5 bg-paper px-2.5 py-1.5 text-[9px] font-semibold tracking-[0.12em] text-ink uppercase">
                          <ShieldCheck size={11} />
                          VERIFIED BUYER
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex flex-1 flex-col p-5 sm:p-6">
                    <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
                      <div className="flex min-w-0 items-center gap-3">
                        {review.avatar_url ? (
                          <SafeImg
                            id={review.avatar_url}
                            w={100}
                            alt={review.author}
                            className="h-10 w-10 shrink-0 border border-line object-cover"
                            onError={(event) => {
                              event.currentTarget.style.display = 'none';
                            }}
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center bg-ink font-display text-xs font-black text-paper">
                            {review.initials || review.author?.slice(0, 2).toUpperCase() || 'NV'}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h3 className="truncate font-display text-sm font-black uppercase tracking-tight text-ink">
                            {review.author}
                          </h3>
                          <p className="mt-1 truncate text-[10px] font-sans font-medium tracking-wide text-smoke uppercase">
                            {review.location || (isGoogle ? 'Google review' : 'NALAYAK customer')} · {review.date || 'Recent'}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 text-[9px] font-semibold tracking-[0.14em] text-smoke uppercase">
                        {review.is_verified_buyer ? 'VERIFIED BUYER' : isGoogle ? 'GOOGLE' : 'CUSTOMER'}
                      </span>
                    </div>

                    <div className="mt-4 flex items-center gap-1" aria-label={`${Number(review.rating) || 0} out of 5 stars`}>
                      {[...Array(5)].map((_, starIndex) => (
                        <Star
                          key={starIndex}
                          size={13}
                          className={starIndex < (Number(review.rating) || 0) ? 'fill-amber-600 text-amber-600' : 'text-neutral-300'}
                        />
                      ))}
                      <span className="ml-1.5 text-[10px] font-sans font-semibold text-smoke">
                        {Number(review.rating) ? `${Number(review.rating)}.0` : 'UNRATED'}
                      </span>
                    </div>

                    {review.highlight && (
                      <h4 className="mt-4 font-display text-lg font-black uppercase leading-tight tracking-tight text-ink">
                        “{review.highlight}”
                      </h4>
                    )}
                    <blockquote className="mt-3 text-sm leading-relaxed text-neutral-700">
                      “{review.quote}”
                    </blockquote>

                    <div className="mt-auto flex min-h-9 items-center justify-between gap-3 border-t border-line pt-4">
                      {productLink ? (
                        <Link to={productLink} className="inline-flex min-w-0 items-center gap-1.5 text-[10px] font-bold tracking-[0.12em] text-ink uppercase hover:underline">
                          <Shirt size={12} className="shrink-0" />
                          <span className="truncate">{review.piece}</span>
                          <ArrowUpRight size={11} className="shrink-0" />
                        </Link>
                      ) : (
                        <span className="text-xs text-smoke">
                          {isGoogle ? 'Google review' : review.is_verified_buyer ? 'Verified purchase' : 'Customer review'}
                        </span>
                      )}

                      {isGoogle && (review.attribution_url || meta.googleMapsUrl) ? (
                        <a
                          href={review.attribution_url || meta.googleMapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-ink hover:underline"
                        >
                          MAPS <ExternalLink size={10} />
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setSelectedReview(review)}
                          aria-label={`Read full review by ${review.author}`}
                          className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-ink hover:underline"
                        >
                          Read review <ArrowRight size={11} />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>
      )}

      {/* ── 4. PAGINATION / LOAD MORE INTERACTION ── */}
      {filteredReviews.length > visibleCount && (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + 6)}
            className="px-6 py-3 border border-ink bg-ink text-paper text-xs uppercase tracking-widest font-bold hover:bg-neutral-800 transition-colors shadow-sm flex items-center gap-2"
          >
            <span>Load more reviews ({visibleCount} of {filteredReviews.length})</span>
            <ArrowDown size={13} />
          </button>
        </div>
      )}

      {/* ── 5. BRAND ETHOS STRIP & COMMUNITY SUBMISSION BANNER ── */}
      <div className="mt-8 flex flex-col items-center justify-between gap-4 border-t border-line pt-6 text-sm md:flex-row">
        <div className="flex items-center gap-3">
          <span className="text-ink" aria-hidden="true">★</span>
          <p className="text-smoke">
            Have a NALAYAK piece? Share your experience with other shoppers.
          </p>
        </div>

        <div className="flex items-center gap-4">
          {meta.isLiveGoogle && meta.googleMapsUrl ? (
            <a
              href={meta.googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sm font-semibold text-ink hover:underline"
            >
              <span>Review us on Google</span>
              <ExternalLink size={11} />
            </a>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSubmitError('');
                setIsFeedbackModalOpen(true);
              }}
              className="inline-flex items-center gap-1 text-sm font-semibold text-ink hover:underline"
            >
              <span>Write a review →</span>
            </button>
          )}

          <Link
            to="/new-arrivals"
            className="inline-flex items-center gap-1 text-sm font-semibold text-ink hover:underline"
          >
            <span>EXPLORE NEW ARRIVALS →</span>
          </Link>
        </div>
      </div>

      {/* ── 6. MODAL: DETAILED REVIEW INSPECTION ── */}
      {selectedReview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Detailed review from ${selectedReview.author}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedReview(null);
          }}
        >
          <div className="relative w-full max-w-2xl bg-white border border-ink shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-line bg-paper">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 bg-ink" />
                <span className="text-[10px] font-mono tracking-[0.25em] text-ink uppercase font-bold">
                  {selectedReview.source === 'google' ? 'Google Maps review' : 'Customer review'}
                </span>
                {selectedReview.batch && (
                  <span className="text-[10px] font-mono text-smoke uppercase tracking-wider">
                    · {selectedReview.batch}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSelectedReview(null)}
                className="p-1.5 hover:bg-neutral-100 text-ink transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 md:p-8 max-h-[80vh] overflow-y-auto">
              <div className="flex items-center gap-1 mb-2">
                {[...Array(5)].map((_, i) => (
                  <Star
                    key={i}
                    size={14}
                    className={i < (selectedReview.rating || 5) ? 'fill-ink text-ink' : 'text-line'}
                  />
                ))}
                <span className="text-xs font-mono font-bold ml-1.5 text-ink">
                  {(selectedReview.rating || 5)}.0 / 5.0
                </span>
              </div>

              {selectedReview.highlight && (
                <h3 className="font-display font-black uppercase text-xl sm:text-2xl text-ink tracking-tight leading-tight mb-2">
                  “{selectedReview.highlight}”
                </h3>
              )}

              {selectedReview.piece && (
                <p className="text-xs font-mono text-smoke uppercase tracking-wider mb-3">
                  PIECE: <strong className="text-ink">{selectedReview.piece}</strong>
                  {selectedReview.variant && ` · ${selectedReview.variant}`}
                </p>
              )}

              {/* Full Unabridged Review */}
              <div className="p-4 sm:p-5 bg-paper border border-line/60 mb-6">
                <p className="text-xs font-mono tracking-widest text-smoke uppercase mb-2">
                  Full review
                </p>
                <blockquote className="text-sm sm:text-base text-ink leading-relaxed font-sans font-normal">
                  “{selectedReview.quote}”
                </blockquote>
              </div>

              {/* Reviewer Meta Row */}
              <div className="flex items-center justify-between pt-4 border-t border-line">
                <div className="flex items-center gap-3">
                  {selectedReview.avatar_url ? (
                    <img
                      src={selectedReview.avatar_url}
                      alt={selectedReview.author}
                      className="w-10 h-10 rounded-full object-cover border border-line"
                      onError={(e) => {
                        e.target.style.display = 'none';
                      }}
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-ink text-paper font-display font-bold flex items-center justify-center text-xs">
                      {selectedReview.initials || 'NV'}
                    </div>
                  )}
                  <div>
                    <p className="font-display font-extrabold text-sm uppercase text-ink tracking-tight">
                      {selectedReview.author}
                    </p>
                    <p className="text-[11px] font-sans text-smoke">
                      {selectedReview.is_verified_buyer ? 'Verified buyer' : 'Customer review'} · {selectedReview.date || 'Recent'}
                    </p>
                  </div>
                </div>

                {/* Shop Button if product linked */}
                {getProductUrl(selectedReview) ? (
                  <Link
                    to={getProductUrl(selectedReview)}
                    onClick={() => setSelectedReview(null)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-ink text-paper text-xs uppercase font-bold tracking-widest hover:bg-neutral-800 transition-colors shadow-sm"
                  >
                    <span>SHOP PIECE</span>
                    <ArrowUpRight size={13} />
                  </Link>
                ) : (
                  <Link
                    to="/new-arrivals"
                    onClick={() => setSelectedReview(null)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-ink text-paper text-xs uppercase font-bold tracking-widest hover:bg-neutral-800 transition-colors shadow-sm"
                  >
                    <span>VIEW PIECES</span>
                    <ArrowUpRight size={13} />
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Review submission modal */}
      {isFeedbackModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Submit a customer review"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsFeedbackModalOpen(false);
          }}
        >
          <div className="relative w-full max-w-4xl max-h-[min(94vh,630px)] bg-white border border-line overflow-hidden flex flex-col md:flex-row my-auto animate-in fade-in zoom-in-95 duration-200">
            {/* ── LEFT COLUMN: STREETWEAR HERO BANNER WITH BRANDED MODEL ── */}
            <div className="relative hidden md:block md:w-[280px] lg:w-[320px] flex-shrink-0 bg-neutral-900 overflow-hidden select-none">
              <img
                src="/reviews-modal-banner.jpg"
                alt="NALAYAK Streetwear Fit"
                className="w-full h-full object-cover object-top scale-[1.02]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/25 pointer-events-none" />

              {/* Tagged Hotspot Badge on the Model's T-shirt */}
              <div className="absolute bottom-[22%] left-[16%] z-20 group/tag cursor-default">
                <div className="flex items-center gap-1.5 px-2.5 py-1 bg-ink/90 backdrop-blur-md border border-paper/60 text-white shadow-xl">
                  <span className="w-1.5 h-1.5 bg-paper" />
                  <span className="text-[9px] font-mono tracking-widest font-black uppercase text-white">
                    ✦ NALAYAK COMPASS TEE
                  </span>
                </div>
              </div>

              {/* Subtle Atelier Coordinates at bottom */}
              <div className="absolute bottom-3 left-4 right-4 z-10 flex items-center justify-between text-[8px] font-mono tracking-widest text-white/50 uppercase">
                <span>INDIA CRAFTED ATELIER</span>
                <span>HEAVYWEIGHT 240 GSM</span>
              </div>
            </div>

            {/* ── RIGHT COLUMN: EDITORIAL SUBMISSION FORM (COMPACT & SCROLLABLE IF SCREEN IS SHORT) ── */}
            <div className="p-4 sm:p-5 md:p-6 lg:p-7 flex-1 flex flex-col justify-between relative bg-white overflow-y-auto max-h-[min(94vh,630px)]">
              {/* Close Button */}
              <button
                type="button"
                onClick={() => setIsFeedbackModalOpen(false)}
                className="absolute top-3.5 right-3.5 sm:top-4 sm:right-4 p-1.5 hover:bg-neutral-100 text-neutral-800 transition-colors z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                aria-label="Close"
              >
                <X size={18} />
              </button>

              {feedbackSubmitted ? (
                <div className="py-12 text-center my-auto animate-in fade-in">
                  <div className="w-14 h-14 bg-paper text-rust flex items-center justify-center mx-auto mb-3 border border-rust">
                    <CheckCircle2 size={32} />
                  </div>
                  <h4 className="font-display font-black text-lg sm:text-xl uppercase tracking-tight text-neutral-900 mb-1.5">
                    Thank you for your review
                  </h4>
                  <p className="text-xs sm:text-sm text-neutral-600 max-w-sm mx-auto leading-relaxed">
                    Our team will review your submission before it appears on the site.
                  </p>
                </div>
              ) : (
                <>
                  {/* Modal Header */}
                  <div className="pb-2.5 mb-3 border-b border-neutral-200/70 pr-8">
                    <p className="text-[9px] font-mono tracking-[0.25em] text-neutral-500 uppercase font-semibold">
                      NALAYAK CUSTOMER REVIEW
                    </p>
                    <h3 className="font-display font-black text-xl sm:text-2xl lg:text-[26px] uppercase tracking-tight text-neutral-950 leading-[1.0] mt-0.5 mb-1">
                      WRITE A REVIEW
                    </h3>
                    <p className="text-[11px] text-neutral-500 font-sans leading-tight">
                      Your feedback helps other shoppers choose with confidence.
                    </p>
                  </div>

                  <form onSubmit={handleFeedbackSubmit} className="space-y-2.5 sm:space-y-3">
                    {submitError && (
                      <div className="p-2.5 bg-red-50 border border-red-200 text-red-600 text-[11px] font-mono rounded">
                        {submitError}
                      </div>
                    )}

                    {/* Row 1: Name & Piece */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                      <div>
                        <label className="block text-[9px] font-mono tracking-wider uppercase text-neutral-600 font-semibold mb-0.5">
                          YOUR NAME / INITIALS *
                        </label>
                        <div className="relative flex items-center">
                          <User size={13} className="absolute left-2.5 text-neutral-400 pointer-events-none" />
                          <input
                            type="text"
                            required
                            value={feedbackForm.name}
                            onChange={(e) => setFeedbackForm({ ...feedbackForm, name: e.target.value })}
                            placeholder="e.g. Aryan K."
                            className="w-full pl-8 pr-2.5 py-1.5 sm:py-2 bg-neutral-50/80 border border-neutral-200 text-xs font-sans text-neutral-900 rounded focus:bg-white focus:border-neutral-900 focus:outline-none transition-colors"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[9px] font-mono tracking-wider uppercase text-neutral-600 font-semibold mb-0.5">
                          PRODUCT OR EXPERIENCE *
                        </label>
                        {!customPieceInput ? (
                          <div className="relative flex items-center">
                            <Shirt size={13} className="absolute left-2.5 text-neutral-400 pointer-events-none" />
                            <select
                              value={feedbackForm.piece}
                              onChange={(e) => {
                                if (e.target.value === '__custom__') {
                                  setCustomPieceInput(true);
                                  setFeedbackForm({ ...feedbackForm, piece: '' });
                                } else {
                                  setFeedbackForm({ ...feedbackForm, piece: e.target.value });
                                }
                              }}
                              className="w-full pl-8 pr-7 py-1.5 sm:py-2 bg-neutral-50/80 border border-neutral-200 text-xs font-sans text-neutral-900 rounded focus:bg-white focus:border-neutral-900 focus:outline-none appearance-none transition-colors truncate"
                            >
                              <option value="General Atelier Experience">General Atelier Experience / Brand</option>
                              {products.map((p) => (
                                <option key={p.id} value={p.name}>
                                  {p.name}
                                </option>
                              ))}
                              <option value="__custom__">+ Other / Enter Custom Piece</option>
                            </select>
                            <ChevronDown size={13} className="absolute right-2.5 pointer-events-none text-neutral-400" />
                          </div>
                        ) : (
                          <div className="flex gap-1">
                            <div className="relative flex-grow flex items-center">
                              <Shirt size={13} className="absolute left-2.5 text-neutral-400 pointer-events-none" />
                              <input
                                type="text"
                                value={feedbackForm.customPiece}
                                onChange={(e) => setFeedbackForm({ ...feedbackForm, customPiece: e.target.value })}
                                placeholder="e.g. Vintage Wash Cargo"
                                className="w-full pl-8 pr-2 py-1.5 sm:py-2 bg-neutral-50/80 border border-neutral-200 text-xs font-sans text-neutral-900 rounded focus:bg-white focus:border-neutral-900 focus:outline-none transition-colors"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setCustomPieceInput(false);
                                setFeedbackForm({ ...feedbackForm, piece: 'General Atelier Experience' });
                              }}
                              className="px-2 border border-neutral-200 text-[9px] font-mono uppercase text-neutral-500 hover:text-neutral-900 rounded"
                            >
                              List
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Row 2: Order Email */}
                    <div>
                      <label className="block text-[9px] font-mono tracking-wider uppercase text-neutral-600 font-semibold mb-0.5">
                        YOUR ORDER EMAIL (OPTIONAL — VERIFIES BUYER STATUS)
                      </label>
                      <div className="relative flex items-center">
                        <Mail size={13} className="absolute left-2.5 text-neutral-400 pointer-events-none" />
                        <input
                          type="email"
                          value={feedbackForm.email}
                          onChange={(e) => setFeedbackForm({ ...feedbackForm, email: e.target.value })}
                          placeholder="e.g. yourname@gmail.com"
                          className="w-full pl-8 pr-2.5 py-1.5 sm:py-2 bg-neutral-50/80 border border-neutral-200 text-xs font-sans text-neutral-900 rounded focus:bg-white focus:border-neutral-900 focus:outline-none transition-colors"
                        />
                      </div>
                      <p className="text-[9px] text-neutral-400 mt-0.5 font-sans leading-tight">
                        If you purchased from NALAYAK, enter your checkout email to automatically earn the ✦ VERIFIED BUYER badge.
                      </p>
                    </div>

                    {/* Row 3: Star Rating */}
                    <div className="flex items-center justify-between gap-3 pt-0.5">
                      <div className="flex items-center gap-2.5">
                        <span className="text-[9px] font-mono tracking-wider uppercase text-neutral-600 font-semibold">
                          RATING *
                        </span>
                        <div className="flex items-center gap-0.5" role="group" aria-label="Rating selection">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setFeedbackForm({ ...feedbackForm, rating: star })}
                              className="p-0.5 hover:scale-110 transition-transform focus:outline-none"
                              aria-label={`Select ${star} stars`}
                            >
                              <Star
                                size={19}
                                className={star <= feedbackForm.rating ? 'fill-neutral-950 text-neutral-950' : 'text-neutral-300'}
                              />
                            </button>
                          ))}
                        </div>
                      </div>

                      <span className="px-2 py-0.5 border border-ink bg-paper text-ink font-mono font-black text-[11px] tracking-wider">
                        {feedbackForm.rating}.0 STARS
                      </span>
                    </div>

                    {/* Row 4: Headline */}
                    <div>
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="block text-[9px] font-mono tracking-wider uppercase text-neutral-600 font-semibold">
                          HEADLINE / SUMMARY (OPTIONAL)
                        </label>
                        <span className="text-[9px] font-mono text-neutral-400">
                          {feedbackForm.highlight.length}/100
                        </span>
                      </div>
                      <div className="relative flex items-center">
                        <FileText size={13} className="absolute left-2.5 text-neutral-400 pointer-events-none" />
                        <input
                          type="text"
                          maxLength={100}
                          value={feedbackForm.highlight}
                          onChange={(e) => setFeedbackForm({ ...feedbackForm, highlight: e.target.value })}
                          placeholder="e.g. Heavyweight boxy drape holds shape in humidity"
                          className="w-full pl-8 pr-12 py-1.5 sm:py-2 bg-neutral-50/80 border border-neutral-200 text-xs font-sans text-neutral-900 rounded focus:bg-white focus:border-neutral-900 focus:outline-none transition-colors"
                        />
                      </div>
                    </div>

                    {/* Row 5: Verbatim Feedback */}
                    <div>
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="block text-[9px] font-mono tracking-wider uppercase text-neutral-600 font-semibold">
                          YOUR REVIEW *
                        </label>
                        <span className="text-[9px] font-mono text-neutral-400">
                          {feedbackForm.quote.length}/500
                        </span>
                      </div>
                      <div className="relative">
                        <PenLine size={13} className="absolute left-2.5 top-2.5 text-neutral-400 pointer-events-none" />
                        <textarea
                          rows={2}
                          required
                          maxLength={500}
                          value={feedbackForm.quote}
                          onChange={(e) => setFeedbackForm({ ...feedbackForm, quote: e.target.value })}
                          placeholder="Tell us about the fabric drape, collar rib, washes, packaging, or your overall NALAYAK experience..."
                          className="w-full pl-8 pr-12 py-1.5 sm:py-2 bg-neutral-50/80 border border-neutral-200 text-xs font-sans text-neutral-900 rounded focus:bg-white focus:border-neutral-900 focus:outline-none transition-colors leading-relaxed resize-none h-[64px]"
                        />
                      </div>
                    </div>

                    {/* Bottom Action Bar */}
                    <div className="pt-2 flex items-center justify-between gap-3 border-t border-neutral-100">
                      <div className="flex items-center gap-1.5 text-neutral-500">
                        <ShieldCheck size={14} className="text-neutral-700 flex-shrink-0" />
                        <span className="text-[10px] font-sans leading-tight">
                          Submissions are reviewed before they appear publicly.
                        </span>
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="px-5 py-2 bg-ink text-paper text-[11px] font-mono font-bold uppercase tracking-wider hover:bg-charcoal transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 flex-shrink-0"
                      >
                        {submitting ? (
                          <>
                            <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            <span>PUBLISHING...</span>
                          </>
                        ) : (
                          <>
                            <span>SUBMIT REVIEW</span>
                            <ArrowRight size={13} />
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      </div>
    </section>
  );
}
