/** What the app says about each plan. Prices come from the server; the ones here are shown until it answers. */
export const FREE_PLAN = {
  name: 'Free plan',
  price: 0,
  features: ['10 disease scans', 'Chat and calls with vets', 'Health records and vaccination schedule', 'Heat alerts and medicine marketplace']
};

export const PAID_PLANS = [
  {
    id: 'monthly_300',
    name: 'Monthly Pro',
    price: 300,
    days: 30,
    features: ['Unlimited disease scans', 'Everything in the free plan', 'No automatic renewal']
  },
  {
    id: 'yearly_3000',
    name: 'Yearly Pro',
    price: 3000,
    days: 365,
    features: ['Unlimited disease scans all year', 'Everything in the free plan', 'One payment for the whole year']
  }
];

export const planName = (id) => (PAID_PLANS.find((plan) => plan.id === id) || PAID_PLANS[0]).name;

export const formatPrice = (price) => `Rs. ${String(price).replace(/\B(?=(\d{3})+$)/g, ',')}`;

/** The plans on sale, at the server's prices. */
export const plansOnSale = (serverPlans) => {
  if (!serverPlans) return PAID_PLANS;
  return PAID_PLANS.flatMap((plan) => {
    const found = serverPlans.find(({ id }) => id === plan.id);
    return found ? [{ ...plan, ...found }] : [];
  });
};
