export type CategoryGroup =
  | 'red'
  | 'ev'
  | 'pink'
  | 'brt'
  | 'double_decker'
  | 'local'
  | 'other';

export interface FareRange {
  min: number;
  max: number;
  currency: string;
  isEstimate?: boolean;
}

export interface Category {
  _id: string;
  key: string;
  name: string;
  nameUr: string | null;
  displayName?: string;
  shortName: string;
  group: CategoryGroup;
  fareRange: FareRange;
  womenOnly: boolean;
  sortOrder: number;
  routeCount: number;
  isActive: boolean;
}

export interface CategoriesResponse {
  count: number;
  categories: Category[];
}

export interface RoutesResponse {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  routes: unknown[];
}

export interface StopsResponse {
  count: number;
  stops: {
    _id: string;
    slug: string;
    name: string;
    nameUr: string | null;
    displayName?: string;
    routeCount: number;
  }[];
}
