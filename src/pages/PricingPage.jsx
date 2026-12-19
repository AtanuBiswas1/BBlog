import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, CreditCard, ShieldCheck } from 'lucide-react';
import { usePlans, useSubscription, useCheckout } from '../hooks/useQueries';
import { useAppStore } from '../store/useAppStore';
import { apiRequest } from '../lib/api';
import { Card, Badge } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Feedback';

export function PricingPage() {
  const user = useAppStore((s) => s.user);
  const addToast = useAppStore((s) => s.addToast);
  const navigate = useNavigate();

  const [currency, setCurrency] = useState('USD');
  const [gateway, setGateway] = useState('demo');
  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const [payMethod, setPayMethod] = useState('card');
  const [upiId, setUpiId] = useState('atanu@okaxis');

  const { data: plansData } = usePlans();
  const { data: subData } = useSubscription(Boolean(user));
  const checkoutMutation = useCheckout();

  const plans = plansData?.plans || [];
  const gateways = plansData?.available_gateways || { demo: true };
  const activeSub = subData?.subscription;
  const aiUsed = subData?.ai_credits_used || 0;
  const payments = subData?.payments || [];

  const formatPrice = (plan) => {
    if (plan.id === 'free') return currency === 'INR' ? '₹0' : '$0';
    if (currency === 'INR') return `₹${Math.round(plan.price_inr / 100)}`;
    return `$${Math.round(plan.price_usd / 100)}`;
  };

  const handleSubscribe = async (plan) => {
    if (!user) {
      addToast('Sign in first to select a plan', 'info');
      return navigate('/login');
    }

    // Open interactive checkout modal for paid plans in sandbox/demo mode
    if (gateway === 'demo' && plan.id !== 'free') {
      setCheckoutPlan(plan);
      return;
    }

    await executeCheckout(plan.id);
  };

  const executeCheckout = async (planId) => {
    try {
      const res = await checkoutMutation.mutateAsync({ plan_id: planId, gateway });
      if (res.mode === 'stripe' && res.checkout_url) {
        window.location.href = res.checkout_url;
        return;
      }
      if (res.mode === 'razorpay' && window.Razorpay) {
        const rzp = new window.Razorpay({
          key: res.key_id,
          amount: res.amount,
          currency: res.currency,
          order_id: res.order_id,
          name: 'BBlog Membership',
          handler: async (response) => {
            await apiRequest('/api/billing/razorpay/verify', {
              method: 'POST',
              body: { ...response, plan_id: planId },
            });
            addToast('Payment verified!', 'success');
          },
        });
        rzp.open();
        return;
      }
      setCheckoutPlan(null);
      addToast(`Membership updated to ${planId}!`, 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 space-y-10">
      <div className="text-center max-w-2xl mx-auto">
        <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#C2410C] mb-3">
          BBlog Membership
        </p>
        <h1 className="font-serif text-4xl sm:text-5xl font-semibold tracking-[-0.025em] text-[#141413] dark:text-[#F2F0EC]">
          Support independent writing.
        </h1>
        <p className="mt-3 text-[#5C5A55] dark:text-[#A3A098]">
          Read member-only essays, listen to audio editions, and unlock the full creator analytics and co-writing suite.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
          <div className="inline-flex rounded-lg border border-[#DCD7CD] dark:border-[#2C2E35] p-0.5 bg-white dark:bg-[#141518]">
            {['USD', 'INR'].map((c) => (
              <button
                key={c}
                onClick={() => setCurrency(c)}
                className={`px-3 py-1 rounded-md text-xs font-mono font-medium transition ${
                  currency === c
                    ? 'bg-[#141413] text-white dark:bg-[#F2F0EC] dark:text-[#141413]'
                    : 'text-[#5C5A55] dark:text-[#A3A098]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-2 text-xs">
            <CreditCard className="h-4 w-4 text-[#8A867E]" />
            <select
              value={gateway}
              onChange={(e) => setGateway(e.target.value)}
              className="rounded-lg border border-[#DCD7CD] dark:border-[#2C2E35] bg-white dark:bg-[#141518] px-3 py-1.5 text-xs font-medium"
            >
              <option value="demo">Sandbox Checkout (Instant)</option>
              {gateways.stripe && <option value="stripe">Stripe</option>}
              {gateways.razorpay && <option value="razorpay">Razorpay (UPI / Cards)</option>}
            </select>
          </div>
        </div>
      </div>

      {user && activeSub && (
        <Card className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-[#141413] dark:text-[#F2F0EC]">
                Active Plan: {activeSub.plan_name || activeSub.plan_id}
              </span>
              <Badge variant="emerald">{activeSub.status}</Badge>
            </div>
            <p className="text-xs font-mono text-[#8A867E] mt-1">
              Monthly AI credits: {aiUsed} / {activeSub.ai_credits_monthly || 20}
            </p>
          </div>
          <div className="w-full sm:w-64 h-2 rounded-full bg-[#EFECE5] dark:bg-[#22242A] overflow-hidden">
            <div
              className="h-full bg-[#C2410C] rounded-full transition-all"
              style={{
                width: `${Math.min(100, Math.round((aiUsed / (activeSub.ai_credits_monthly || 20)) * 100))}%`,
              }}
            />
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {plans.map((plan) => {
          const isCurrent = activeSub?.plan_id === plan.id;
          const isFeatured = plan.id === 'pro_monthly';
          return (
            <Card
              key={plan.id}
              className={`p-7 flex flex-col justify-between ${
                isFeatured ? 'border-[#141413] dark:border-[#F2F0EC] ring-1 ring-[#141413] dark:ring-[#F2F0EC]' : ''
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="font-serif font-semibold text-xl text-[#141413] dark:text-[#F2F0EC]">
                    {plan.name}
                  </h3>
                  {isFeatured && <Badge variant="amber">Recommended</Badge>}
                </div>
                <p className="mt-2 text-sm text-[#5C5A55] dark:text-[#A3A098]">{plan.description}</p>

                <div className="mt-6 flex items-baseline gap-1">
                  <span className="font-mono text-4xl font-semibold tabular-nums text-[#141413] dark:text-[#F2F0EC]">
                    {formatPrice(plan)}
                  </span>
                  {plan.billing_interval !== 'free' && (
                    <span className="text-xs font-mono text-[#8A867E]">/{plan.billing_interval}</span>
                  )}
                </div>

                <ul className="mt-6 space-y-3">
                  {(plan.features || []).map((f, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-sm text-[#4B4944] dark:text-[#C8C5BD]">
                      <Check className="h-4 w-4 text-[#C2410C] shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Button
                className="w-full mt-8"
                variant={isCurrent ? 'outline' : isFeatured ? 'primary' : 'secondary'}
                disabled={isCurrent}
                loading={checkoutMutation.isPending}
                onClick={() => handleSubscribe(plan)}
              >
                {isCurrent ? 'Current Plan' : `Select ${plan.name}`}
              </Button>
            </Card>
          );
        })}
      </div>

      {payments.length > 0 && (
        <Card className="overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E6E2DA] dark:border-[#24262C]">
            <h3 className="font-serif font-semibold text-base text-[#141413] dark:text-[#F2F0EC]">
              Billing History
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FAF8F5] dark:bg-[#101114] text-[11px] font-mono uppercase text-[#8A867E]">
                <tr>
                  <th className="px-6 py-3">Date</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Gateway</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6] dark:divide-[#22242A]">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-6 py-3 font-mono text-xs text-[#5C5A55]">
                      {new Date(p.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 font-medium">{p.plan_id}</td>
                    <td className="px-4 py-3 uppercase text-xs font-mono text-[#8A867E]">{p.gateway}</td>
                    <td className="px-4 py-3 font-mono">
                      {p.currency === 'INR' ? `₹${p.amount / 100}` : `$${p.amount / 100}`}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="emerald">{p.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <Modal
        open={Boolean(checkoutPlan)}
        onClose={() => setCheckoutPlan(null)}
        title={`Checkout — ${checkoutPlan?.name || ''}`}
      >
        {checkoutPlan && (
          <div className="space-y-5">
            <div className="p-4 rounded-xl bg-[#FAF8F5] dark:bg-[#0F1013] border border-[#E6E2DA] dark:border-[#24262C] flex items-center justify-between">
              <div>
                <div className="font-serif font-semibold text-base">{checkoutPlan.name}</div>
                <div className="text-xs text-[#8A867E]">
                  {checkoutPlan.ai_credits_monthly} AI credits / month
                </div>
              </div>
              <div className="font-mono text-2xl font-semibold">{formatPrice(checkoutPlan)}</div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {[
                ['card', 'Test Card (Visa)'],
                ['upi', 'UPI (Razorpay Sim)'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPayMethod(id)}
                  className={`py-2 px-3 rounded-lg text-xs font-medium border transition ${
                    payMethod === id
                      ? 'border-[#141413] bg-[#141413] text-white dark:border-[#F2F0EC] dark:bg-[#F2F0EC] dark:text-[#141413]'
                      : 'border-[#DCD7CD] dark:border-[#2C2E35]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {payMethod === 'card' ? (
              <div className="space-y-3">
                <Input label="Card Number" defaultValue="4242 •••• •••• 4242" readOnly />
                <div className="grid grid-cols-2 gap-3">
                  <Input label="Expiry" defaultValue="12/28" readOnly />
                  <Input label="CVC" defaultValue="424" readOnly />
                </div>
              </div>
            ) : (
              <Input
                label="UPI ID"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="name@bank"
              />
            )}

            <div className="flex items-center gap-2 text-xs text-[#8A867E]">
              <ShieldCheck className="h-4 w-4 text-[#065F46] dark:text-[#6EE7B7]" />
              Sandbox payment records transaction in Neon Postgres &amp; activates Pro immediately.
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setCheckoutPlan(null)}>
                Cancel
              </Button>
              <Button
                variant="accent"
                loading={checkoutMutation.isPending}
                onClick={() => executeCheckout(checkoutPlan.id)}
              >
                Pay {formatPrice(checkoutPlan)} &amp; Activate
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
