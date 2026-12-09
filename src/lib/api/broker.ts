/**
 * Broker (Dealer) endpoints (/broker/*), shapes verified against Restamp-backend
 * app/routers/broker.py and app/schemas.py.
 */
import { apiGet, type Page } from './client';
import { withRole } from './auth';
import type { ListingCard, ListingSearch } from './buyer';

export type BrokerDashboardOut = {
  available_property_count: number | null;
  covered_location_count: number;
  covered_localities: string[];
  unavailable?: Record<string, string>;
};

export const getBrokerDashboard = () =>
  withRole('BROKER', () => apiGet<BrokerDashboardOut>('/broker/dashboard'));

export type BrokerListingSearch = ListingSearch & {
  pincodes?: string[];
  page?: number;
  page_size?: number;
  count_only?: boolean;
};

export const listBrokerListings = (params: BrokerListingSearch = {}) =>
  withRole('BROKER', () => {
    const query: Record<string, string | number | boolean | undefined> = {
      page: params.page ?? 1,
      page_size: params.page_size ?? 20,
      deal: params.deal,
      property_type: params.property_type,
      locality: params.locality,
      city: params.city,
      bedrooms: params.bedrooms,
      bedrooms_min: params.bedrooms_min,
      min_price_paise: params.min_price_paise,
      max_price_paise: params.max_price_paise,
      q: params.q,
      construction_status: params.construction_status,
      sort: params.sort,
      count_only: params.count_only,
    };
    if (params.pincodes && params.pincodes.length > 0) {
      query.pincodes = params.pincodes.join(',');
    }
    return apiGet<Page<ListingCard>>('/broker/listings', query);
  });
