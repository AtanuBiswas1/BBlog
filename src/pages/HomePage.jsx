import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, BookOpen, ArrowUpRight, Lock } from 'lucide-react';
import {
  usePosts,
  useForYouFeed,
  useSemanticSearch,
  useTrendingTags,
} from '../hooks/useQueries';
import { useAppStore } from '../store/useAppStore';
import { PostCard } from '../components/blog/PostCard';
import { Avatar } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Skeleton, EmptyState } from '../components/ui/Feedback';

export function HomePage() {
  const user = useAppStore((s) => s.user);
  const navigate = useNavigate();

  const [tab, setTab] = useState('for_you'); // 'for_you' | 'trending' | 'latest'
  const [selectedTag, setSelectedTag] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [semanticMode, setSemanticMode] = useState(false);
  const [page, setPage] = useState(1);

  const { data: tagsData } = useTrendingTags();
  const forYouQuery = useForYouFeed(tab === 'for_you' && !activeQuery && !selectedTag);
  const postsQuery = usePosts({
    page,
    tag: selectedTag,
    q: !semanticMode ? activeQuery : '',
    sort: tab === 'trending' ? 'trending' : 'latest',
  });
  const semanticQuery = useSemanticSearch(semanticMode ? activeQuery : '');

  const isSemanticActive = semanticMode && activeQuery.trim().length >= 3;
  const isForYouActive = tab === 'for_you' && !activeQuery && !selectedTag;

  const activeData = isSemanticActive
    ? semanticQuery.data
    : isForYouActive
    ? forYouQuery.data
    : postsQuery.data;

  const isLoading = isSemanticActive
    ? semanticQuery.isLoading
    : isForYouActive
    ? forYouQuery.isLoading
    : postsQuery.isLoading;

  const posts = activeData?.posts || [];
  const pagination = !isForYouActive && !isSemanticActive ? postsQuery.data?.pagination : null;

  const showFeatured = page === 1 && !activeQuery && !selectedTag && posts.length > 1;
  const leadPost = showFeatured ? posts[0] : null;
  const gridPosts = showFeatured ? posts.slice(1) : posts;

  const handleSearch = (e) => {
    e.preventDefault();
    setPage(1);
    setActiveQuery(searchInput.trim());
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 animate-fade-up">
      {/* Editorial Masthead */}
      <section className="pb-8 border-b border-[#E6E2DA] dark:border-[#22242A] mb-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#C2410C] mb-3">
              The BBlog Journal
            </p>
            <h1 className="font-serif text-4xl sm:text-[52px] font-semibold tracking-[-0.025em] leading-[1.08] text-[#141413] dark:text-[#F2F0EC]">
              Essays on engineering, craft, and modern software.
            </h1>
            <p className="mt-3 text-base text-[#5C5A55] dark:text-[#A3A098] leading-relaxed">
              Thoughtful writing from independent builders—paired with reader analytics and quiet, research-first tools.
            </p>
          </div>

          <form onSubmit={handleSearch} className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <div className="relative w-full sm:w-64">
              <Search className="h-4 w-4 text-[#8A867E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={semanticMode ? 'Search by meaning...' : 'Search essays...'}
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#DCD7CD] dark:border-[#2C2E35] bg-white dark:bg-[#141518] text-sm focus:outline-none focus:border-[#141413] dark:focus:border-[#F2F0EC]"
              />
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setSemanticMode(!semanticMode)}
                className={`flex-1 sm:flex-initial px-3 py-2 rounded-lg text-xs font-medium border transition ${
                  semanticMode
                    ? 'bg-[#FFF4ED] border-[#FDBA74] text-[#9A3412] dark:bg-[#2D1A12] dark:border-[#5C2D16] dark:text-[#FDBA74]'
                    : 'bg-white dark:bg-[#141518] border-[#DCD7CD] dark:border-[#2C2E35] text-[#5C5A55] dark:text-[#A3A098]'
                }`}
              >
                Semantic
              </button>
              <Button type="submit" size="md" className="flex-1 sm:flex-initial">
                Search
              </Button>
            </div>
          </form>
        </div>

        {/* Minimal Navigation Tabs & Topic Filter Strip */}
        <div className="mt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-6 border-b border-transparent">
            {[
              { id: 'for_you', label: 'Recommended' },
              { id: 'trending', label: 'Trending' },
              { id: 'latest', label: 'Latest' },
            ].map(({ id, label }) => (
              <button
                key={id}
                onClick={() => {
                  setTab(id);
                  setPage(1);
                }}
                className={`pb-1.5 text-sm font-medium transition border-b-2 ${
                  tab === id
                    ? 'border-[#141413] dark:border-[#F2F0EC] text-[#141413] dark:text-white'
                    : 'border-transparent text-[#8A867E] hover:text-[#141413] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tagsData?.tags?.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {tagsData.tags.slice(0, 8).map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    setSelectedTag(selectedTag === t.slug ? '' : t.slug);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition shrink-0 ${
                    selectedTag === t.slug
                      ? 'bg-[#141413] text-[#FAF8F5] dark:bg-[#F2F0EC] dark:text-[#141413]'
                      : 'bg-[#F2EFE9] dark:bg-[#1A1C21] text-[#5C5A55] dark:text-[#A3A098] hover:text-[#141413] dark:hover:text-white'
                  }`}
                >
                  {t.name}
                </button>
              ))}
              {(activeQuery || selectedTag) && (
                <button
                  onClick={() => {
                    setSearchInput('');
                    setActiveQuery('');
                    setSelectedTag('');
                    setPage(1);
                  }}
                  className="px-2.5 py-1 text-xs font-medium text-[#C2410C] hover:underline shrink-0"
                >
                  Clear
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Main Content */}
      {isLoading ? (
        <div className="space-y-8">
          <Skeleton className="h-[340px]" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} className="h-[320px]" />
            ))}
          </div>
        </div>
      ) : posts.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No essays match that query"
          description="Try resetting your filters or publish a new story."
          action={
            <Button onClick={() => navigate(user ? '/write' : '/signup')}>
              Write a Story
            </Button>
          }
        />
      ) : (
        <div className="space-y-10">
          {/* Lead Editorial Feature */}
          {leadPost && (
            <article className="group grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 bg-white dark:bg-[#141518] border border-[#E6E2DA] dark:border-[#24262C] rounded-xl overflow-hidden p-4 sm:p-6">
              <Link
                to={`/post/${leadPost.slug}`}
                className="lg:col-span-7 block aspect-[16/10] rounded-lg overflow-hidden bg-[#F2EFE9] dark:bg-[#1C1E23]"
              >
                {leadPost.featured_image_url ? (
                  <img
                    src={leadPost.featured_image_url}
                    alt={leadPost.title}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                  />
                ) : (
                  <div className="h-full w-full flex items-end p-8 bg-gradient-to-br from-[#F4F0E8] to-[#E6DFD1] dark:from-[#1B1D23] dark:to-[#121316]">
                    <span className="font-serif italic text-4xl text-[#9C9588] dark:text-[#4A4D57]">
                      Featured Essay
                    </span>
                  </div>
                )}
              </Link>

              <div className="lg:col-span-5 flex flex-col justify-between py-1">
                <div>
                  <div className="flex items-center gap-2 text-xs font-medium text-[#8A867E] mb-3">
                    <span className="uppercase tracking-wider text-[#C2410C] font-semibold">
                      {leadPost.tags?.[0] || 'Featured'}
                    </span>
                    {leadPost.is_premium && (
                      <span className="inline-flex items-center gap-1 text-[#9A3412] dark:text-[#FDBA74]">
                        · <Lock className="h-3 w-3" /> Member
                      </span>
                    )}
                    <span>·</span>
                    <span className="font-mono tabular-nums">{leadPost.reading_time_mins || 1}m read</span>
                  </div>

                  <Link to={`/post/${leadPost.slug}`}>
                    <h2 className="font-serif text-2xl sm:text-3xl font-semibold tracking-[-0.02em] leading-[1.18] text-[#141413] dark:text-[#F2F0EC] group-hover:text-[#C2410C] dark:group-hover:text-[#FB923C] transition-colors">
                      {leadPost.title}
                    </h2>
                  </Link>

                  {leadPost.excerpt && (
                    <p className="mt-3 text-[15px] leading-relaxed text-[#5C5A55] dark:text-[#A3A098] line-clamp-3">
                      {leadPost.excerpt}
                    </p>
                  )}
                </div>

                <div className="mt-6 pt-4 border-t border-[#F0EDE6] dark:border-[#22242A] flex items-center justify-between">
                  <Link to={`/author/${leadPost.author_username || 'atanu'}`} className="flex items-center gap-2.5">
                    <Avatar src={leadPost.author_avatar} name={leadPost.author_name || 'Author'} size="sm" />
                    <div className="text-xs">
                      <div className="font-medium text-[#141413] dark:text-[#F2F0EC]">
                        {leadPost.author_name}
                      </div>
                      <div className="text-[#8A867E]">
                        {leadPost.published_at
                          ? new Date(leadPost.published_at).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })
                          : 'Draft'}
                      </div>
                    </div>
                  </Link>

                  <Link
                    to={`/post/${leadPost.slug}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#141413] dark:text-[#F2F0EC] hover:text-[#C2410C] transition"
                  >
                    Read essay <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </article>
          )}

          {/* Story Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {gridPosts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>

          {pagination && pagination.totalPages > 1 && (
            <div className="pt-6 flex items-center justify-center gap-3">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <span className="text-xs font-mono text-[#8A867E]">
                Page {pagination.page} / {pagination.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
