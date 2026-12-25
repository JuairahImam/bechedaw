import { useApiData } from './hooks';
import type { PaymentGateways, PaymentProvider } from './types';

export function usePaymentGateways(preferred: PaymentProvider) {
  const state = useApiData<{ gateways: PaymentGateways }>('/api/v1/payments/gateways');
  const gateways = state.data?.gateways;
  const selected: PaymentProvider | null = gateways?.[preferred]?.configured
    ? preferred
    : gateways?.STRIPE.configured ? 'STRIPE' : gateways?.SSLCOMMERZ.configured ? 'SSLCOMMERZ' : null;
  return { ...state, gateways, selected };
}
