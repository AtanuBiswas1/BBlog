import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Users, BookOpen, Globe, Edit3, KeyRound, Upload } from 'lucide-react';
import { useAuthorProfile, useToggleFollow, useChangePassword, useMyPosts } from '../hooks/useQueries';
import { useAppStore } from '../store/useAppStore';
import { apiRequest } from '../lib/api';
import { useQueryClient } from '@tanstack/react-query';
import { Avatar, Badge, Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { PostCard } from '../components/blog/PostCard';
import { Modal, Skeleton, EmptyState } from '../components/ui/Feedback';
import { Input, Textarea } from '../components/ui/Input';

export function AuthorProfilePage() {
  const { username } = useParams();
  const currentUser = useAppStore((s) => s.user);
  const setUser = useAppStore((s) => s.setUser);
  const addToast = useAppStore((s) => s.addToast);
  const qc = useQueryClient();

  const { data, isLoading } = useAuthorProfile(username);
  const followMutation = useToggleFollow(username);
  const changePasswordMutation = useChangePassword();
  const myPostsQuery = useMyPosts(Boolean(currentUser));

  const [tab, setTab] = useState('published');
  const [editOpen, setEditOpen] = useState(false);
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [pwOpen, setPwOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 space-y-6">
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const author = data?.author;
  const posts = data?.posts || [];
  const isMe = Boolean(currentUser && author && currentUser.id === author.id);
  const drafts = isMe ? (myPostsQuery.data?.posts || []).filter((p) => p.status !== 'published') : [];

  if (!author) {
    return <div className="py-20 text-center text-[#8A867E]">Author not found.</div>;
  }

  const openEdit = () => {
    setName(author.name || '');
    setBio(author.bio || '');
    setWebsiteUrl(author.website_url || '');
    setAvatarUrl(author.avatar_url || '');
    setEditOpen(true);
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const saved = await apiRequest('/api/posts/upload', {
        method: 'POST',
        body: formData,
        isFormData: true,
      });
      setAvatarUrl(saved.url);
      addToast('Avatar uploaded — click Save Changes to apply', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest('/api/auth/me', {
        method: 'PATCH',
        body: { name, bio, website_url: websiteUrl, avatar_url: avatarUrl },
      });
      setUser(res.user);
      qc.invalidateQueries({ queryKey: ['author', username] });
      setEditOpen(false);
      addToast('Profile updated', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      return addToast('New password must be at least 6 characters', 'error');
    }
    if (newPassword !== confirmPassword) {
      return addToast('New passwords do not match', 'error');
    }
    try {
      await changePasswordMutation.mutateAsync({
        current_password: currentPassword,
        new_password: newPassword,
      });
      addToast('Password changed successfully', 'success');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwOpen(false);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
      <Card className="p-6 sm:p-8 mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-start gap-5">
            <Avatar src={author.avatar_url} name={author.name} size="xl" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#141413] dark:text-[#F2F0EC]">
                  {author.name}
                </h1>
                {author.plan_id !== 'free' && <Badge variant="amber">Pro</Badge>}
                {isMe && currentUser?.role === 'admin' && <Badge variant="indigo">Admin</Badge>}
              </div>
              <p className="text-xs font-mono text-[#8A867E]">@{author.username}</p>
              {author.bio && (
                <p className="mt-2 text-sm text-[#5C5A55] dark:text-[#A3A098] max-w-xl">
                  {author.bio}
                </p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-[#8A867E]">
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5" />
                  <strong className="text-[#141413] dark:text-[#F2F0EC] font-mono">
                    {author.followers_count}
                  </strong>{' '}
                  followers
                </span>
                <span>
                  <strong className="text-[#141413] dark:text-[#F2F0EC] font-mono">
                    {author.posts_count}
                  </strong>{' '}
                  published essays
                </span>
                {author.website_url && (
                  <a
                    href={author.website_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#C2410C] hover:underline"
                  >
                    <Globe className="h-3.5 w-3.5" /> Website
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {isMe ? (
              <>
                <Button variant="outline" size="sm" onClick={openEdit}>
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit Profile
                </Button>
                <Button variant="outline" size="sm" onClick={() => setPwOpen(true)}>
                  <KeyRound className="h-3.5 w-3.5" />
                  Change Password
                </Button>
              </>
            ) : (
              <Button
                variant={author.is_following ? 'outline' : 'primary'}
                loading={followMutation.isPending}
                onClick={() =>
                  currentUser
                    ? followMutation.mutate(author.id)
                    : addToast('Sign in to follow authors', 'info')
                }
              >
                {author.is_following ? 'Following' : 'Follow'}
              </Button>
            )}
          </div>
        </div>
      </Card>

      <div className="flex items-center gap-6 border-b border-[#E6E2DA] dark:border-[#24262C] mb-6">
        <button
          onClick={() => setTab('published')}
          className={`pb-2.5 text-sm font-medium border-b-2 transition ${
            tab === 'published'
              ? 'border-[#141413] dark:border-[#F2F0EC] text-[#141413] dark:text-white'
              : 'border-transparent text-[#8A867E]'
          }`}
        >
          Published ({posts.length})
        </button>
        {isMe && (
          <button
            onClick={() => setTab('drafts')}
            className={`pb-2.5 text-sm font-medium border-b-2 transition ${
              tab === 'drafts'
                ? 'border-[#141413] dark:border-[#F2F0EC] text-[#141413] dark:text-white'
                : 'border-transparent text-[#8A867E]'
            }`}
          >
            Drafts &amp; Archived ({drafts.length})
          </button>
        )}
      </div>

      {(tab === 'published' ? posts : drafts).length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={tab === 'published' ? 'No published essays yet' : 'No drafts saved'}
          description={
            tab === 'published'
              ? 'Essays published by this author will appear here.'
              : 'Save an essay as Draft in the editor to continue working on it later.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {(tab === 'published' ? posts : drafts).map((p) => (
            <PostCard
              key={p.id}
              post={{
                ...p,
                author_name: author.name,
                author_username: author.username,
                author_avatar: author.avatar_url,
              }}
            />
          ))}
        </div>
      )}

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Profile">
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="flex items-center gap-4">
            <Avatar src={avatarUrl} name={name || author.name} size="lg" />
            <label className="cursor-pointer inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#DCD7CD] dark:border-[#2C2E35] text-xs font-medium hover:bg-[#FAF8F5] dark:hover:bg-[#1C1E22]">
              <Upload className="h-3.5 w-3.5" />
              {avatarUploading ? 'Uploading...' : 'Upload Avatar'}
              <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
            </label>
          </div>
          <Input label="Display Name" value={name} onChange={(e) => setName(e.target.value)} required />
          <Textarea label="Bio" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
          <Input
            label="Website URL"
            placeholder="https://yoursite.dev"
            value={websiteUrl}
            onChange={(e) => setWebsiteUrl(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={pwOpen} onClose={() => setPwOpen(false)} title="Change Password">
        <form onSubmit={handleChangePassword} className="space-y-4">
          <Input
            label="Current Password"
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
          <Input
            label="New Password"
            type="password"
            placeholder="Minimum 6 characters"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
          <Input
            label="Confirm New Password"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setPwOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={changePasswordMutation.isPending}>
              Update Password
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
