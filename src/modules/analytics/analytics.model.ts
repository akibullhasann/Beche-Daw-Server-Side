/** One bar in a chart. */
export interface ChartPoint {
  label: string;
  value: number;
}

export interface OrderTotals {
  orders: number;
  paidAmount: number;
  pendingShipments: number;
}

export interface ListingCounts {
  active: number;
  pending: number;
  sold: number;
}
