import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../lib/api';
import { useAppStore } from '../store/useAppStore';

// ---- AUTH ----
export function useCurrentUser() {
  const setUser = useAppStore((s) => s.setUser);
  const clearUser = useAppStore((s) => s.clearUser);

  return useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      const data = await apiRequest('/api/auth/me');
      if (data?.user) setUser(data.user);
      else clearUser();
      return data?.user || null;
    },
    staleTime: 60_000,
    retry: false,
  });
}

export function useLogin() {
  const qc = useQueryClient();
  const setUser = useAppStore((s) => s.setUser);
  return useMutation({
    mutationFn: (body) => apiRequest('/api/auth/login', { method: 'POST', body }),
    onSuccess: (data) => {
      setUser(data.user);
      qc.invalidateQueries({ queryKey: ['auth', 'me'] });
      qc.invalidateQueries({ queryKey: ['posts'] });
    },
  });
}

export function useRegister() {
  const qc = useQueryClient();
  const setUser = useAppStore((s) => s.setUser);
  return useMutation({
    mutationFn: (body) => apiRequest('/api/auth/register', { method: 'POST', body }),
    onSuccess: (data) => {
      setUser(data.user);
      qc.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  const clearUser = useAppStore((s) => s.clearUser);
  return useMutation({
    mutationFn: () => apiRequest('/api/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      clearUser();
      qc.clear();
    },
  });
}

export function useAuthorProfile(username) {
  return useQuery({
    queryKey: ['author', username],
    queryFn: () => apiRequest(`/api/auth/users/${username}`),
    enabled: Boolean(username),
  });
}

export function useToggleFollow(username) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId) => apiRequest(`/api/auth/users/${userId}/follow`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['author', username] });
    },
  });
}

// ---- POSTS & RECOMMENDATIONS ----
export function usePosts({ page = 1, tag = '', q = '', sort = 'latest' } = {}) {
  return useQuery({
    queryKey: ['posts', { page, tag, q, sort }],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), sort });
      if (tag) params.set('tag', tag);
      if (q) params.set('q', q);
      return apiRequest(`/api/posts?${params.toString()}`);
    },
  });
}

export function useForYouFeed(enabled = true) {
  return useQuery({
    queryKey: ['recommendations', 'for-you'],
    queryFn: () => apiRequest('/api/recommendations/for-you'),
    enabled,
  });
}

export function useSemanticSearch(q) {
  return useQuery({
    queryKey: ['recommendations', 'semantic', q],
    queryFn: () => apiRequest(`/api/recommendations/semantic-search?q=${encodeURIComponent(q)}`),
    enabled: Boolean(q && q.trim().length >= 3),
  });
}

export function useTrendingTags() {
  return useQuery({
    queryKey: ['tags', 'trending'],
    queryFn: () => apiRequest('/api/recommendations/trending-tags'),
    staleTime: 120_000,
  });
}

export function usePost(slugOrId) {
  return useQuery({
    queryKey: ['post', slugOrId],
    queryFn: () => apiRequest(`/api/posts/${slugOrId}`),
    enabled: Boolean(slugOrId),
  });
}

export function useMyPosts(enabled = true) {
  return useQuery({
    queryKey: ['posts', 'mine'],
    queryFn: () => apiRequest('/api/posts/mine'),
    enabled,
  });
}

export function useBookmarks() {
  return useQuery({
    queryKey: ['posts', 'bookmarks'],
    queryFn: () => apiRequest('/api/posts/bookmarks'),
  });
}

export function useRelatedPosts(postId) {
  return useQuery({
    queryKey: ['recommendations', 'related', postId],
    queryFn: () => apiRequest(`/api/recommendations/related/${postId}`),
    enabled: Boolean(postId),
  });
}

export function useSavePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }) =>
      id
        ? apiRequest(`/api/posts/${id}`, { method: 'PUT', body: data })
        : apiRequest('/api/posts', { method: 'POST', body: data }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['posts'] });
      qc.invalidateQueries({ queryKey: ['post'] });
      qc.invalidateQueries({ queryKey: ['recommendations'] });
    },
  });
}

export function useDeletePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => apiRequest(`/api/posts/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['posts'] });
      qc.invalidateQueries({ queryKey: ['analytics'] });
    },
  });
}

export function useToggleLike(slugOrId) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (postId) => apiRequest(`/api/posts/${postId}/like`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['post', slugOrId] });
      qc.invalidateQueries({ queryKey: ['posts'] });
    },
  });
}

export function useToggleBookmark(slugOrId) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (postId) => apiRequest(`/api/posts/${postId}/bookmark`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['post', slugOrId] });
      qc.invalidateQueries({ queryKey: ['posts', 'bookmarks'] });
    },
  });
}

// ---- COMMENTS ----
export function useComments(postId) {
  return useQuery({
    queryKey: ['comments', postId],
    queryFn: () => apiRequest(`/api/comments/post/${postId}`),
    enabled: Boolean(postId),
  });
}

export function useAddComment(postId) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body) => apiRequest(`/api/comments/post/${postId}`, { method: 'POST', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['comments', postId] });
      qc.invalidateQueries({ queryKey: ['post'] });
    },
  });
}

// ---- ANALYTICS ----
export function useAnalyticsDashboard(days = 30) {
  return useQuery({
    queryKey: ['analytics', 'dashboard', days],
    queryFn: () => apiRequest(`/api/analytics/dashboard?days=${days}`),
  });
}

export function useAiGrowthInsights() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (days) => apiRequest('/api/analytics/ai-insights', { method: 'POST', body: { days } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['auth', 'me'] }),
  });
}

// ---- BILLING ----
export function usePlans() {
  return useQuery({
    queryKey: ['billing', 'plans'],
    queryFn: () => apiRequest('/api/billing/plans'),
  });
}

export function useSubscription(enabled = true) {
  return useQuery({
    queryKey: ['billing', 'subscription'],
    queryFn: () => apiRequest('/api/billing/subscription'),
    enabled,
  });
}

export function useCheckout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body) => apiRequest('/api/billing/checkout', { method: 'POST', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['billing'] });
      qc.invalidateQueries({ queryKey: ['auth', 'me'] });
      qc.invalidateQueries({ queryKey: ['post'] });
    },
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (body) => apiRequest('/api/auth/change-password', { method: 'POST', body }),
  });
}

// ---- ADMIN ----
export function useAdminOverview(enabled = true) {
  return useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: () => apiRequest('/api/admin/overview'),
    enabled,
  });
}

export function useAdminUsers(q = '', enabled = true) {
  return useQuery({
    queryKey: ['admin', 'users', q],
    queryFn: () => apiRequest(`/api/admin/users?q=${encodeURIComponent(q)}`),
    enabled,
  });
}

export function useAdminUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }) => apiRequest(`/api/admin/users/${id}`, { method: 'PATCH', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin'] });
      qc.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
  });
}

export function useAdminPosts(enabled = true) {
  return useQuery({
    queryKey: ['admin', 'posts'],
    queryFn: () => apiRequest('/api/admin/posts'),
    enabled,
  });
}

export function useAdminUpdatePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }) => apiRequest(`/api/admin/posts/${id}`, { method: 'PATCH', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin'] });
      qc.invalidateQueries({ queryKey: ['posts'] });
    },
  });
}

export function useAdminDeletePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => apiRequest(`/api/admin/posts/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin'] });
      qc.invalidateQueries({ queryKey: ['posts'] });
    },
  });
}

export function useAdminComments(status = '', enabled = true) {
  return useQuery({
    queryKey: ['admin', 'comments', status],
    queryFn: () => apiRequest(`/api/admin/comments?status=${encodeURIComponent(status)}`),
    enabled,
  });
}

export function useAdminModerateComment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, moderation_status }) =>
      apiRequest(`/api/admin/comments/${id}`, { method: 'PATCH', body: { moderation_status } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin'] });
      qc.invalidateQueries({ queryKey: ['comments'] });
    },
  });
}

export function useAdminPayments(enabled = true) {
  return useQuery({
    queryKey: ['admin', 'payments'],
    queryFn: () => apiRequest('/api/admin/payments'),
    enabled,
  });
}
