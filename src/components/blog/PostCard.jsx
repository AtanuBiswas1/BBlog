import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { Avatar } from '../ui/Card';

export function PostCard({ post }) {
  const publishedDate = post.published_at
    ? new Date(post.published_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    : 'Draft';

  return (
    <article className="group flex flex-col h-full bg-white dark:bg-[#141518] border border-[#E6E2DA] dark:border-[#24262C] rounded-xl overflow-hidden transition-colors hover:border-[#C5BFB3] dark:hover:border-[#3A3D47]">
      <Link to={`/post/${post.slug}`} className="block aspect-[16/10] overflow-hidden bg-[#F2EFE9] dark:bg-[#1C1E23]">
        {post.featured_image_url ? (
          <img
            src={post.featured_image_url}
            alt={post.title}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="h-full w-full flex items-end p-5 bg-gradient-to-br from-[#F4F0E8] to-[#E8E2D6] dark:from-[#1A1C21] dark:to-[#121316]">
            <span className="font-serif italic text-2xl text-[#9C9588] dark:text-[#4A4D57] select-none">
              {post.tags?.[0] || 'Essay'}
            </span>
          </div>
        )}
      </Link>

      <div className="p-5 flex-1 flex flex-col">
        <div className="flex items-center justify-between gap-2 text-[11.5px] font-medium text-[#8A867E] mb-2.5">
          <div className="flex items-center gap-2">
            {post.tags?.[0] && (
              <span className="uppercase tracking-wider text-[#C2410C] font-semibold">
                {post.tags[0]}
              </span>
            )}
            {post.is_premium && (
              <span className="inline-flex items-center gap-1 text-[#9A3412] dark:text-[#FDBA74]">
                · <Lock className="h-3 w-3" /> Member
              </span>
            )}
          </div>
          <span className="font-mono tabular-nums">{post.reading_time_mins || 1}m read</span>
        </div>

        <Link to={`/post/${post.slug}`} className="block flex-1">
          <h3 className="font-serif font-semibold text-[21px] leading-[1.28] tracking-[-0.015em] text-[#141413] dark:text-[#F2F0EC] group-hover:text-[#C2410C] dark:group-hover:text-[#FB923C] transition-colors line-clamp-2">
            {post.title}
          </h3>
          {post.excerpt && (
            <p className="mt-2 text-[13.5px] leading-relaxed text-[#5C5A55] dark:text-[#A3A098] line-clamp-2">
              {post.excerpt}
            </p>
          )}
        </Link>

        <div className="mt-5 pt-3.5 border-t border-[#F0EDE6] dark:border-[#22242A] flex items-center justify-between">
          <Link to={`/author/${post.author_username || 'atanu'}`} className="flex items-center gap-2 group/author">
            <Avatar src={post.author_avatar} name={post.author_name || 'Author'} size="sm" />
            <div className="text-xs">
              <span className="font-medium text-[#292826] dark:text-[#E4E2DD] group-hover/author:underline">
                {post.author_name || 'Author'}
              </span>
              <span className="text-[#8A867E] ml-1.5">{publishedDate}</span>
            </div>
          </Link>

          <div className="text-[11px] font-mono tabular-nums text-[#8A867E] flex items-center gap-2.5">
            <span>{post.views_count || 0} views</span>
            <span>·</span>
            <span>{post.likes_count || 0} likes</span>
          </div>
        </div>
      </div>
    </article>
  );
}
