import api from "@/lib/interceptor/axiosRES";

// Typed-enough wrappers for the admin endpoints added for the dashboard.

export const adminApi = {
  me: () => api.get("/api/auth/me").then((r) => r.data.user),
  logout: () => api.post("/api/auth/logout").then((r) => r.data),

  overview: (days: number) => api.get(`/api/admin/stats/overview?days=${days}`).then((r) => r.data),

  orders: (params: Record<string, string | number | undefined>) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== "") as any);
    return api.get(`/api/admin/orders?${q}`).then((r) => r.data as { orders: any[]; total: number; page: number; limit: number });
  },
  orderSummary: () => api.get("/api/admin/orders/summary").then((r) => r.data),
  order: (id: string) => api.get(`/api/admin/orders/${id}`).then((r) => r.data.order),
  setOrderStatus: (id: string, status: string, note?: string) => api.patch(`/api/admin/orders/${id}/status`, { status, note }).then((r) => r.data.order),
  cancelOrder: (id: string, reason?: string) => api.patch(`/api/admin/orders/${id}/cancel`, { reason }).then((r) => r.data.order),
  refundOrder: (id: string) => api.post(`/api/admin/orders/${id}/refund`).then((r) => r.data),
  assignOrder: (id: string, deliveryBoyId: string) => api.patch(`/api/admin/orders/${id}/assign-delivery`, { deliveryBoyId }).then((r) => r.data),

  customers: (params: Record<string, string | number | undefined>) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== "") as any);
    return api.get(`/api/admin/customers?${q}`).then((r) => r.data);
  },
  customer: (id: string) => api.get(`/api/admin/customers/${id}`).then((r) => r.data.customer),
  setCustomerActive: (id: string, isActive: boolean) => api.patch(`/api/admin/customers/${id}/status`, { isActive }).then((r) => r.data.customer),

  partners: (params: Record<string, string | undefined> = {}) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as any);
    return api.get(`/api/admin/delivery-partners?${q}`).then((r) => r.data.partners as any[]);
  },
  partner: (id: string) => api.get(`/api/admin/delivery-partners/${id}`).then((r) => r.data.partner),
  addPartner: (email: string) => api.post("/api/admin/delivery-partners", { email }).then((r) => r.data.partner),
  setPartnerActive: (id: string, isActive: boolean) => api.patch(`/api/admin/delivery-partners/${id}/status`, { isActive }).then((r) => r.data.partner),

  coupons: (params: Record<string, string | undefined> = {}) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as any);
    return api.get(`/api/admin/coupons?${q}`).then((r) => r.data.coupons as any[]);
  },
  coupon: (id: string) => api.get(`/api/admin/coupons/${id}`).then((r) => r.data.coupon),
  createCoupon: (body: any) => api.post("/api/admin/coupons", body).then((r) => r.data.coupon),
  updateCoupon: (id: string, body: any) => api.put(`/api/admin/coupons/${id}`, body).then((r) => r.data.coupon),
  setCouponActive: (id: string, isActive: boolean) => api.patch(`/api/admin/coupons/${id}/status`, { isActive }).then((r) => r.data.coupon),
  deleteCoupon: (id: string) => api.delete(`/api/admin/coupons/${id}`).then((r) => r.data),

  products: (params: Record<string, string | undefined> = {}) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as any);
    return api.get(`/api/admin/products?${q}`).then((r) => r.data.products as any[]);
  },
  categories: () => api.get("/api/cat").then((r) => (r.data.categories ?? r.data.data ?? r.data) as any[]),

  sessions: () => api.get("/api/auth/account/sessions").then((r) => r.data.sessions as any[]),
  revokeSession: (id: string) => api.post(`/api/auth/account/sessions/${id}/revoke`).then((r) => r.data),
  changePassword: (currentPassword: string, password: string) => api.put("/api/auth/account/cred/update", { currentPassword, password }).then((r) => r.data),
  logoutAll: () => api.post("/api/auth/logout-all").then((r) => r.data),
};
