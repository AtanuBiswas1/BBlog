import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  Shield,
  Users,
  FileText,
  MessageSquareWarning,
  CreditCard,
  Search,
  KeyRound,
  Trash2,
  Check,
  X,
} from 'lucide-react';
import {
  useAdminOverview,
  useAdminUsers,
  useAdminUpdateUser,
  useAdminPosts,
  useAdminUpdatePost,
  useAdminDeletePost,
  useAdminComments,
  useAdminModerateComment,
  useAdminPayments,
} from '../hooks/useQueries';
import { useAppStore } from '../store/useAppStore';
import { Card, Badge } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal, Skeleton } from '../components/ui/Feedback';

export function AdminDashboardPage() {
  const addToast = useAppStore((s) => s.addToast);
  const [tab, setTab] = useState('overview'); // 'overview' | 'users' | 'posts' | 'moderation' | 'payments'
  const [userQuery, setUserQuery] = useState('');
  const [commentFilter, setCommentFilter] = useState('');

  // Password reset modal for any user
  const [pwUser, setPwUser] = useState(null);
  const [newPw, setNewPw] = useState('');

  const overviewQuery = useAdminOverview(tab === 'overview');
  const usersQuery = useAdminUsers(userQuery, tab === 'users');
  const postsQuery = useAdminPosts(tab === 'posts');
  const commentsQuery = useAdminComments(commentFilter, tab === 'moderation');
  const paymentsQuery = useAdminPayments(tab === 'payments');

  const updateUser = useAdminUpdateUser();
  const updatePost = useAdminUpdatePost();
  const deletePost = useAdminDeletePost();
  const moderateComment = useAdminModerateComment();

  const counts = overviewQuery.data?.counts;
  const trend = overviewQuery.data?.trend || [];

  const handleRoleChange = async (userId, role) => {
    try {
      await updateUser.mutateAsync({ id: userId, role });
      addToast(`User role updated to ${role}`, 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handlePlanChange = async (userId, plan_id) => {
    try {
      await updateUser.mutateAsync({ id: userId, plan_id });
      addToast(`Plan updated to ${plan_id}`, 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleAdminResetPassword = async (e) => {
    e.preventDefault();
    if (!pwUser || newPw.length < 6) {
      return addToast('Password must be at least 6 characters', 'error');
    }
    try {
      await updateUser.mutateAsync({ id: pwUser.id, new_password: newPw });
      addToast(`Password reset for ${pwUser.email}`, 'success');
      setPwUser(null);
      setNewPw('');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[#E6E2DA] dark:border-[#24262C]">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.16em] text-[#C2410C] mb-1.5 inline-flex items-center gap-1.5">
            <Shield className="h-3.5 w-3.5" />
            Platform Administration
          </p>
          <h1 className="font-serif text-3xl font-semibold text-[#141413] dark:text-[#F2F0EC]">
            Admin Control Center
          </h1>
          <p className="text-sm text-[#5C5A55] dark:text-[#A3A098] mt-1">
            Manage platform users, passwords, subscriptions, content moderation, and revenue.
          </p>
        </div>

        <Link to="/dashboard">
          <Button variant="outline" size="sm">
            View My Creator Analytics
          </Button>
        </Link>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-[#E6E2DA] dark:border-[#24262C]">
        {[
          { id: 'overview', label: 'Overview', icon: Shield },
          { id: 'users', label: 'Users & Passwords', icon: Users },
          { id: 'posts', label: 'All Essays', icon: FileText },
          { id: 'moderation', label: 'Comment Moderation', icon: MessageSquareWarning },
          { id: 'payments', label: 'Payments', icon: CreditCard },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium border-b-2 transition shrink-0 ${
              tab === id
                ? 'border-[#C2410C] text-[#141413] dark:text-white'
                : 'border-transparent text-[#8A867E] hover:text-[#141413] dark:hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-6">
          {overviewQuery.isLoading ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <Skeleton key={n} className="h-24" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
              {[
                { label: 'Total Users', value: counts?.total_users || 0 },
                { label: 'Pro Members', value: counts?.pro_subscribers || 0 },
                { label: 'Published', value: counts?.published_posts || 0 },
                { label: 'Total Views', value: counts?.total_views || 0 },
                { label: 'Pending Mods', value: counts?.pending_comments || 0 },
                {
                  label: 'Revenue (USD)',
                  value: `$${((counts?.revenue_usd_cents || 0) / 100).toFixed(0)}`,
                },
              ].map((kpi) => (
                <Card key={kpi.label} className="p-4">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#8A867E]">
                    {kpi.label}
                  </div>
                  <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#141413] dark:text-[#F2F0EC]">
                    {kpi.value}
                  </div>
                </Card>
              ))}
            </div>
          )}

          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-serif font-semibold text-lg text-[#141413] dark:text-[#F2F0EC]">
                14-Day Platform Views &amp; Signups
              </h2>
              <span className="text-xs font-mono text-[#8A867E]">
                AI Credits used this month: {counts?.ai_credits_this_month || 0}
              </span>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6E2DA" opacity={0.4} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: '#8A867E', fontFamily: 'JetBrains Mono' }}
                    tickFormatter={(d) => d.slice(5)}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#8A867E', fontFamily: 'JetBrains Mono' }} />
                  <Tooltip />
                  <Bar dataKey="views" name="Views" fill="#C2410C" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="new_users" name="New Users" fill="#5C5A55" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: USERS & PASSWORDS */}
      {tab === 'users' && (
        <Card className="overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E6E2DA] dark:border-[#24262C] flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif font-semibold text-lg">All Users</h2>
            <div className="relative w-full sm:w-64">
              <Search className="h-4 w-4 text-[#8A867E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={userQuery}
                onChange={(e) => setUserQuery(e.target.value)}
                placeholder="Filter by name or email..."
                className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-[#DCD7CD] dark:border-[#2C2E35] bg-[#FAF8F5] dark:bg-[#0F1013] text-xs"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FAF8F5] dark:bg-[#101114] text-[11px] font-mono uppercase text-[#8A867E]">
                <tr>
                  <th className="px-6 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Essays</th>
                  <th className="px-4 py-3">AI Used</th>
                  <th className="px-4 py-3">Security</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6] dark:divide-[#22242A]">
                {(usersQuery.data?.users || []).map((u) => (
                  <tr key={u.id}>
                    <td className="px-6 py-3.5">
                      <div className="font-medium text-[#141413] dark:text-[#F2F0EC]">{u.name}</div>
                      <div className="text-xs font-mono text-[#8A867E]">{u.email}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.id, e.target.value)}
                        className="rounded-md border border-[#DCD7CD] dark:border-[#2C2E35] bg-white dark:bg-[#0F1013] px-2 py-1 text-xs"
                      >
                        <option value="user">user</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                    <td className="px-4 py-3.5">
                      <select
                        value={u.plan_id}
                        onChange={(e) => handlePlanChange(u.id, e.target.value)}
                        className="rounded-md border border-[#DCD7CD] dark:border-[#2C2E35] bg-white dark:bg-[#0F1013] px-2 py-1 text-xs"
                      >
                        <option value="free">free</option>
                        <option value="pro_monthly">pro_monthly</option>
                        <option value="pro_yearly">pro_yearly</option>
                      </select>
                    </td>
                    <td className="px-4 py-3.5 font-mono tabular-nums">{u.posts_count}</td>
                    <td className="px-4 py-3.5 font-mono tabular-nums">{u.ai_credits_used}</td>
                    <td className="px-4 py-3.5">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setPwUser(u);
                          setNewPw('');
                        }}
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        Reset Password
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* TAB 3: ALL POSTS */}
      {tab === 'posts' && (
        <Card className="overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E6E2DA] dark:border-[#24262C]">
            <h2 className="font-serif font-semibold text-lg">All Platform Essays</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FAF8F5] dark:bg-[#101114] text-[11px] font-mono uppercase text-[#8A867E]">
                <tr>
                  <th className="px-6 py-3">Title</th>
                  <th className="px-4 py-3">Author</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Paywall</th>
                  <th className="px-4 py-3">Views</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6] dark:divide-[#22242A]">
                {(postsQuery.data?.posts || []).map((p) => (
                  <tr key={p.id}>
                    <td className="px-6 py-3.5 max-w-xs">
                      <Link
                        to={`/post/${p.slug}`}
                        className="font-medium hover:text-[#C2410C] line-clamp-1"
                      >
                        {p.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#5C5A55] dark:text-[#A3A098]">
                      {p.author_name}
                    </td>
                    <td className="px-4 py-3.5">
                      <select
                        value={p.status}
                        onChange={(e) => updatePost.mutate({ id: p.id, status: e.target.value })}
                        className="rounded-md border border-[#DCD7CD] dark:border-[#2C2E35] bg-white dark:bg-[#0F1013] px-2 py-1 text-xs"
                      >
                        <option value="published">published</option>
                        <option value="draft">draft</option>
                        <option value="archived">archived</option>
                      </select>
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        onClick={() => updatePost.mutate({ id: p.id, is_premium: !p.is_premium })}
                        className="text-xs font-mono"
                      >
                        <Badge variant={p.is_premium ? 'amber' : 'default'}>
                          {p.is_premium ? 'Member' : 'Free'}
                        </Badge>
                      </button>
                    </td>
                    <td className="px-4 py-3.5 font-mono tabular-nums">{p.views_count}</td>
                    <td className="px-4 py-3.5">
                      <button
                        onClick={() => {
                          if (window.confirm('Delete this post permanently?')) deletePost.mutate(p.id);
                        }}
                        className="text-[#8A867E] hover:text-[#B91C1C] p-1"
                        title="Delete post"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* TAB 4: MODERATION */}
      {tab === 'moderation' && (
        <Card className="overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E6E2DA] dark:border-[#24262C] flex items-center justify-between">
            <h2 className="font-serif font-semibold text-lg">Comment Moderation Queue</h2>
            <select
              value={commentFilter}
              onChange={(e) => setCommentFilter(e.target.value)}
              className="rounded-lg border border-[#DCD7CD] dark:border-[#2C2E35] bg-white dark:bg-[#0F1013] px-3 py-1.5 text-xs"
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending Review</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
          <div className="divide-y divide-[#F0EDE6] dark:divide-[#22242A]">
            {(commentsQuery.data?.comments || []).length === 0 ? (
              <p className="p-8 text-center text-sm text-[#8A867E]">No comments found.</p>
            ) : (
              (commentsQuery.data?.comments || []).map((c) => (
                <div key={c.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold">{c.author_name}</span>
                      <span className="text-[#8A867E]">on</span>
                      <Link to={`/post/${c.post_slug}`} className="text-[#C2410C] hover:underline">
                        {c.post_title}
                      </Link>
                      <Badge
                        variant={
                          c.moderation_status === 'approved'
                            ? 'emerald'
                            : c.moderation_status === 'pending'
                            ? 'amber'
                            : 'rose'
                        }
                      >
                        {c.moderation_status}
                      </Badge>
                    </div>
                    <p className="text-sm text-[#292826] dark:text-[#DDDAD3]">{c.body}</p>
                    {c.moderation_reason && (
                      <p className="text-xs text-[#8A867E]">AI note: {c.moderation_reason}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => moderateComment.mutate({ id: c.id, moderation_status: 'approved' })}
                    >
                      <Check className="h-3.5 w-3.5 text-[#065F46]" /> Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => moderateComment.mutate({ id: c.id, moderation_status: 'rejected' })}
                    >
                      <X className="h-3.5 w-3.5 text-[#B91C1C]" /> Reject
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      {/* TAB 5: PAYMENTS */}
      {tab === 'payments' && (
        <Card className="overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E6E2DA] dark:border-[#24262C]">
            <h2 className="font-serif font-semibold text-lg">Platform Payments</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FAF8F5] dark:bg-[#101114] text-[11px] font-mono uppercase text-[#8A867E]">
                <tr>
                  <th className="px-6 py-3">User</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Gateway</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6] dark:divide-[#22242A]">
                {(paymentsQuery.data?.payments || []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-8 text-center text-[#8A867E]">
                      No payment transactions recorded yet.
                    </td>
                  </tr>
                ) : (
                  (paymentsQuery.data?.payments || []).map((pay) => (
                    <tr key={pay.id}>
                      <td className="px-6 py-3.5">
                        <div className="font-medium">{pay.user_name}</div>
                        <div className="text-xs font-mono text-[#8A867E]">{pay.user_email}</div>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs">{pay.plan_id}</td>
                      <td className="px-4 py-3.5 uppercase text-xs font-mono text-[#8A867E]">
                        {pay.gateway}
                      </td>
                      <td className="px-4 py-3.5 font-mono">
                        {pay.currency === 'INR' ? `₹${pay.amount / 100}` : `$${pay.amount / 100}`}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-[#8A867E]">
                        {new Date(pay.created_at).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant="emerald">{pay.status}</Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Admin Password Reset Modal */}
      <Modal
        open={Boolean(pwUser)}
        onClose={() => setPwUser(null)}
        title={`Reset Password — ${pwUser?.email || ''}`}
      >
        <form onSubmit={handleAdminResetPassword} className="space-y-4">
          <Input
            label="New Password"
            type="password"
            placeholder="Minimum 6 characters"
            value={newPw}
            onChange={(e) => setNewPw(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setPwUser(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={updateUser.isPending}>
              Set New Password
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
