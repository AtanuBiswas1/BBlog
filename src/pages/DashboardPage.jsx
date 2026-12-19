import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  Plus,
  Edit3,
  Wand2,
} from 'lucide-react';
import { useAnalyticsDashboard, useAiGrowthInsights } from '../hooks/useQueries';
import { useAppStore } from '../store/useAppStore';
import { Card, Badge } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Feedback';

function GrowthBadge({ pct }) {
  const positive = pct >= 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[11px] font-mono font-medium px-1.5 py-0.5 rounded ${
        positive
          ? 'bg-[#ECFDF5] text-[#065F46] dark:bg-[#0D261F] dark:text-[#6EE7B7]'
          : 'bg-[#FEF2F2] text-[#991B1B] dark:bg-[#2B1416] dark:text-[#FCA5A5]'
      }`}
    >
      {positive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {positive ? `+${pct}%` : `${pct}%`}
    </span>
  );
}

export function DashboardPage() {
  const [days, setDays] = useState(30);
  const navigate = useNavigate();
  const addToast = useAppStore((s) => s.addToast);
  const theme = useAppStore((s) => s.theme);

  const { data, isLoading } = useAnalyticsDashboard(days);
  const insightsMutation = useAiGrowthInsights();

  const kpis = data?.kpis;
  const timeseries = data?.timeseries || [];
  const articles = data?.articles || [];
  const referrers = data?.referrers || [];
  const insights = insightsMutation.data?.insights;

  const handleRunInsights = async () => {
    try {
      await insightsMutation.mutateAsync(days);
      addToast('Growth analysis updated', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[#E6E2DA] dark:border-[#24262C]">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.16em] text-[#C2410C] mb-1.5">
            Audience &amp; Revenue
          </p>
          <h1 className="font-serif text-3xl font-semibold text-[#141413] dark:text-[#F2F0EC]">
            Creator Analytics
          </h1>
        </div>

        <div className="flex items-center gap-2">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium border transition ${
                days === d
                  ? 'bg-[#141413] text-[#FAF8F5] border-[#141413] dark:bg-[#F2F0EC] dark:text-[#141413]'
                  : 'bg-white dark:bg-[#141518] border-[#DCD7CD] dark:border-[#2C2E35] text-[#5C5A55] dark:text-[#A3A098]'
              }`}
            >
              {d}d
            </button>
          ))}
          <Button size="sm" onClick={() => navigate('/write')}>
            <Plus className="h-3.5 w-3.5" />
            New Essay
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((n) => (
            <Skeleton key={n} className="h-24" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {[
            { label: 'Views', value: kpis?.views || 0, growth: kpis?.views_growth_pct },
            { label: 'Likes', value: kpis?.likes || 0, growth: kpis?.likes_growth_pct },
            { label: 'Comments', value: kpis?.comments || 0, growth: kpis?.comments_growth_pct },
            { label: 'Saved', value: kpis?.bookmarks || 0, growth: kpis?.bookmarks_growth_pct },
            { label: 'Followers', value: kpis?.followers || 0, growth: null },
          ].map(({ label, value, growth }) => (
            <Card key={label} className="p-5">
              <div className="text-xs font-medium uppercase tracking-wider text-[#8A867E]">
                {label}
              </div>
              <div className="mt-2.5 flex items-baseline justify-between gap-2">
                <span className="font-mono text-2xl font-semibold tabular-nums text-[#141413] dark:text-[#F2F0EC]">
                  {value.toLocaleString()}
                </span>
                {growth !== null && growth !== undefined && <GrowthBadge pct={growth} />}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Chart + Advisor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-8 p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-serif font-semibold text-lg text-[#141413] dark:text-[#F2F0EC]">
              Readership Trend
            </h2>
            <span className="text-xs font-mono text-[#8A867E]">
              {kpis?.unique_views || 0} unique readers
            </span>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timeseries}>
                <defs>
                  <linearGradient id="viewsWarm" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#C2410C" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#C2410C" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6E2DA" opacity={0.5} />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 11, fill: '#8A867E', fontFamily: 'JetBrains Mono' }}
                  tickFormatter={(d) => d.slice(5)}
                />
                <YAxis tick={{ fontSize: 11, fill: '#8A867E', fontFamily: 'JetBrains Mono' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E6E2DA',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="views"
                  name="Views"
                  stroke="#C2410C"
                  strokeWidth={2}
                  fill="url(#viewsWarm)"
                />
                <Area
                  type="monotone"
                  dataKey="likes"
                  name="Likes"
                  stroke={theme === 'dark' ? '#E6E2DA' : '#141413'}
                  strokeWidth={1.75}
                  fill="transparent"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-4 p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-serif font-semibold text-lg text-[#141413] dark:text-[#F2F0EC] flex items-center gap-2 mb-3">
              <Wand2 className="h-4 w-4 text-[#C2410C]" />
              Editorial Advisor
            </h2>

            {!insights ? (
              <p className="text-sm text-[#5C5A55] dark:text-[#A3A098] leading-relaxed">
                Analyze readership velocity, read completion, and top-performing topics to plan your next essay.
              </p>
            ) : (
              <div className="space-y-4 text-xs">
                <p className="text-sm text-[#292826] dark:text-[#E4E2DD] leading-relaxed">
                  {insights.summary}
                </p>
                <div>
                  <h4 className="font-mono uppercase tracking-wider text-[10px] text-[#8A867E] mb-1.5">
                    Recommendations
                  </h4>
                  <ul className="space-y-1.5 list-disc pl-4 text-[#5C5A55] dark:text-[#A3A098]">
                    {(insights.recommendations || []).map((rec, i) => (
                      <li key={i}>{rec}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="font-mono uppercase tracking-wider text-[10px] text-[#8A867E] mb-1.5">
                    Suggested Topics
                  </h4>
                  <div className="space-y-1.5">
                    {(insights.next_topic_ideas || []).map((idea, i) => (
                      <div
                        key={i}
                        className="p-2.5 rounded-lg bg-[#FAF8F5] dark:bg-[#0F1013] border border-[#E6E2DA] dark:border-[#24262C] font-medium"
                      >
                        {idea}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <Button className="w-full mt-5" onClick={handleRunInsights} loading={insightsMutation.isPending}>
            {insights ? 'Refresh Analysis' : 'Analyze Performance'}
          </Button>
        </Card>
      </div>

      {/* Article Performance Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-9 overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E6E2DA] dark:border-[#24262C]">
            <h2 className="font-serif font-semibold text-lg text-[#141413] dark:text-[#F2F0EC]">
              Essays Breakdown
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FAF8F5] dark:bg-[#101114] text-[11px] font-mono uppercase text-[#8A867E]">
                <tr>
                  <th className="px-6 py-3">Essay</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Views</th>
                  <th className="px-4 py-3">7d Growth</th>
                  <th className="px-4 py-3">Likes</th>
                  <th className="px-4 py-3">Read %</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6] dark:divide-[#22242A]">
                {articles.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-8 text-center text-[#8A867E]">
                      Publish your first essay to view metrics.
                    </td>
                  </tr>
                ) : (
                  articles.map((a) => (
                    <tr key={a.id} className="hover:bg-[#FAF8F5]/70 dark:hover:bg-[#191B20]">
                      <td className="px-6 py-4 max-w-xs">
                        <Link
                          to={`/post/${a.slug}`}
                          className="font-medium text-[#141413] dark:text-[#F2F0EC] hover:text-[#C2410C] line-clamp-1"
                        >
                          {a.title}
                        </Link>
                      </td>
                      <td className="px-4 py-4">
                        <Badge variant={a.status === 'published' ? 'emerald' : 'default'}>
                          {a.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-4 font-mono tabular-nums">{a.views_count}</td>
                      <td className="px-4 py-4">
                        <GrowthBadge pct={a.growth_7d_pct} />
                      </td>
                      <td className="px-4 py-4 font-mono tabular-nums">{a.likes_count}</td>
                      <td className="px-4 py-4 font-mono tabular-nums">{a.completion_rate}%</td>
                      <td className="px-4 py-4">
                        <button
                          onClick={() => navigate(`/edit/${a.id}`)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#C2410C] hover:underline"
                        >
                          <Edit3 className="h-3.5 w-3.5" /> Edit
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="lg:col-span-3 p-6">
          <h2 className="font-serif font-semibold text-lg text-[#141413] dark:text-[#F2F0EC] mb-4">
            Referrers
          </h2>
          {referrers.length === 0 ? (
            <p className="text-xs text-[#8A867E]">Referrer data appears as readers visit your essays.</p>
          ) : (
            <div className="space-y-3">
              {referrers.map((r) => {
                let label = r.source;
                try {
                  if (r.source.startsWith('http')) {
                    const u = new URL(r.source);
                    label = u.pathname === '/' ? u.host : `${u.host}${u.pathname}`;
                  }
                } catch {
                  // Keep original string
                }
                return (
                  <div key={r.source} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-[#5C5A55] dark:text-[#A3A098] max-w-[170px]" title={r.source}>
                      {label}
                    </span>
                    <span className="font-mono font-medium tabular-nums shrink-0">{r.count}</span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
