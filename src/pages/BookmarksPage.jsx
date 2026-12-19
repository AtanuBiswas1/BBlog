import { Bookmark } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useBookmarks } from '../hooks/useQueries';
import { PostCard } from '../components/blog/PostCard';
import { Skeleton, EmptyState } from '../components/ui/Feedback';
import { Button } from '../components/ui/Button';

export function BookmarksPage() {
  const { data, isLoading } = useBookmarks();
  const navigate = useNavigate();
  const posts = data?.posts || [];

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="font-serif text-3xl font-semibold text-[#141413] dark:text-[#F2F0EC]">
          Saved Library
        </h1>
        <p className="text-sm text-[#5C5A55] dark:text-[#A3A098] mt-1">
          Essays bookmarked for later reading
        </p>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[340px]" />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title="No saved articles yet"
          description="Bookmark interesting stories while reading to keep them handy here."
          action={<Button onClick={() => navigate('/')}>Explore Stories</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {posts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      )}
    </div>
  );
}
