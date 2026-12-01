import { Link } from 'react-router-dom';
import { ArrowUpRight, Building2, Users, ReceiptText, HandCoins, ArrowRight } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWorkspace } from '../lib/workspace';
import { aggregatorName, earned, money, today, totals } from '../lib/domain';
import { Badge, Empty, PageHeading, Stats } from '../components/ui';
import { Activity } from './Operations';
export function Overview() {
  const { db, profile } = useWorkspace();
  const admin = profile.role === 'admin';
  const own = db.aggregators.find((a) => a.profile_id === profile.id);
  const team = db.aggregators.filter((a) => a.parent_aggregator_id === own?.id);
  const t = totals(db);
  const onboarded = db.facilities.filter((f) => f.onboarding_status === 'Onboarded').length;
  const now = new Date(today() + 'T12:00:00');
  const series = Array.from({ length: 6 }, (_, i) => {
    const month = new Date(Date.UTC(now.getFullYear(), now.getMonth() - 5 + i, 1));
    const prefix = month.toISOString().slice(0, 7);
    return {
      month: month.toLocaleDateString('en-NG', { month: 'short', timeZone: 'UTC' }),
      facilities: db.facilities.filter((f) => f.registered_at.startsWith(prefix)).length,
      earnings: db.commissions
        .filter((c) => c.created_at.startsWith(prefix))
        .reduce((n, c) => n + earned(db, c), 0),
    };
  });
  const performance = db.performance
    .map((p) => ({
      ...p,
      name: aggregatorName(db, p.aggregator_id).split(' ')[0],
      facilities: Number(p.facilities),
    }))
    .sort((a, b) => b.facilities - a.facilities)
    .slice(0, 6);
  return (
    <>
      <PageHeading
        title={`Welcome back, ${profile.full_name.split(' ')[0]}`}
        description={
          admin
            ? 'Here’s what’s happening across your Health ID partner network.'
            : 'Your partnerships, progress and earnings, all in one place.'
        }
        actions={
          <span className="date-pill">
            {now.toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' })}
          </span>
        }
      />
      <section className="welcome-banner">
        <div>
          <span className="eyebrow">YOUR NETWORK. A HEALTHIER FUTURE.</span>
          <h2>Every connection brings care closer.</h2>
          <p>Keep your partners moving and turn introductions into lasting impact.</p>
        </div>
        <Link className="button secondary" to="/facilities?add=1">
          Register a facility <ArrowUpRight size={17} />
        </Link>
      </section>
      <div className="section-label">
        <h2>Network at a glance</h2>
        <span>All-time performance</span>
      </div>
      <Stats
        items={[
          ...(admin
            ? [
                {
                  label: 'Total aggregators',
                  value: db.aggregators.length,
                  hint: `${db.aggregators.filter((a) => a.status === 'active').length} active partners`,
                },
              ]
            : profile.role === 'master'
              ? [
                  {
                    label: 'Team members',
                    value: team.length,
                    hint: `${team.filter((a) => a.status === 'active').length} active agents`,
                  },
                ]
              : []),
          {
            label: admin ? 'Registered facilities' : 'My network’s facilities',
            value: db.facilities.length,
            hint: 'Across all onboarding stages',
          },
          {
            label: 'Successfully onboarded',
            value: onboarded,
            hint: db.facilities.length
              ? `${Math.round((onboarded / db.facilities.length) * 100)}% conversion`
              : 'Ready for your first onboarding',
          },
          {
            label: 'Total commissions',
            value: money(t.earned),
            hint: 'Recorded earnings, including adjustments',
          },
        ]}
      />
      <div className="quick-actions">
        {[
          [Building2, 'Add a facility', 'Start a new onboarding', '/facilities?add=1'],
          ...(profile.role !== 'field'
            ? [
                [
                  Users,
                  admin ? 'Add an aggregator' : 'Add an agent',
                  'Grow your partner network',
                  '/aggregators?add=1',
                ],
              ]
            : []),
          ...(admin
            ? [
                [
                  ReceiptText,
                  'Record transaction',
                  'Calculate eligible commissions',
                  '/commissions?add=1',
                ],
                [HandCoins, 'Record payment', 'Keep payment records up to date', '/payments?add=1'],
              ]
            : []),
        ].map(([Icon, title, desc, to]) => {
          const I = Icon as typeof Users;
          return (
            <Link key={String(title)} to={String(to)}>
              <span className="action-icon">
                <I size={20} />
              </span>
              <div>
                <strong>{String(title)}</strong>
                <small>{String(desc)}</small>
              </div>
              <ArrowUpRight size={17} />
            </Link>
          );
        })}
      </div>
      <div className="overview-grid">
        <section className="card chart-card">
          <div className="section-title">
            <div>
              <h2>Facility registrations</h2>
              <small>New connections over the last 6 months</small>
            </div>
            <Badge>Monthly</Badge>
          </div>
          {db.facilities.length ? (
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={series} margin={{ top: 15, right: 15, bottom: 0, left: -20 }}>
                  <CartesianGrid vertical={false} stroke="#edf0f4" />
                  <XAxis
                    dataKey="month"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fill: '#8993a4' }}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fill: '#8993a4' }}
                  />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="facilities"
                    name="Registrations"
                    stroke="#1F4FD8"
                    strokeWidth={2.5}
                    fill="#eef3ff"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty
              title="Your network starts here"
              description="Register a facility to start tracking your onboarding progress."
            />
          )}
        </section>
        <section className="card earnings-summary">
          <div className="section-title">
            <h2>Earnings summary</h2>
            <HandCoins size={20} />
          </div>
          <p>Outstanding balance</p>
          <strong>{money(t.outstanding)}</strong>
          <div>
            <span>Total recorded earnings</span>
            <b>{money(t.earned)}</b>
          </div>
          <div>
            <span>Total recorded payments</span>
            <b>{money(t.paid)}</b>
          </div>
          {!admin && (
            <>
              <div>
                <span>Direct commissions</span>
                <b>{money(t.direct)}</b>
              </div>
              {profile.role === 'master' && (
                <div>
                  <span>Team override earnings</span>
                  <b>{money(t.override)}</b>
                </div>
              )}
            </>
          )}
          <Link to="/commissions">
            View earnings <ArrowRight size={16} />
          </Link>
        </section>
      </div>
      <div className="overview-grid equal">
        <section className="card chart-card">
          <div className="section-title">
            <h2>Commission earnings</h2>
            <span className="muted">NGN · 6 months</span>
          </div>
          {db.commissions.length ? (
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={series} margin={{ left: 0, right: 15 }}>
                  <CartesianGrid vertical={false} stroke="#edf0f4" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} />
                  <YAxis
                    tickFormatter={(v) =>
                      new Intl.NumberFormat('en', { notation: 'compact' }).format(v)
                    }
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip formatter={(v) => money(v)} />
                  <Bar dataKey="earnings" fill="#1F4FD8" radius={[5, 5, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty
              title="Earnings will appear here"
              description="Commissions are generated from qualifying transactions."
            />
          )}
        </section>
        <section className="card chart-card">
          <div className="section-title">
            <h2>{admin ? 'Aggregator' : 'Network'} performance</h2>
            <span className="muted">Facilities registered</span>
          </div>
          {performance.some((p) => p.facilities > 0) ? (
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={performance} layout="vertical" margin={{ left: 5, right: 25 }}>
                  <XAxis type="number" allowDecimals={false} hide />
                  <YAxis
                    type="category"
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    width={85}
                  />
                  <Tooltip />
                  <Bar dataKey="facilities" fill="#7c9af0" radius={[0, 4, 4, 0]} maxBarSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty
              title="Room to grow"
              description="Partner activity will build your performance picture."
            />
          )}
        </section>
      </div>
      <Activity />
    </>
  );
}
