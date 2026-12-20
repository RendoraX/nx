import api from '@/lib/interceptor/axiosRES';
import { Product } from '@/types/product';

interface ProductFilters {
  searchQuery?: string;
  statusFilter?: string;
}

class ProductService {

  /**
   * Fetch all catalog products with integrated text filters & status criteria pipelines
   */
  async getProducts(filters?: ProductFilters): Promise<Product[]> {
    const params = new URLSearchParams();
    if (filters?.searchQuery) params.append('search', filters.searchQuery);
    if (filters?.statusFilter && filters.statusFilter !== 'all') {
      params.append('status', filters.statusFilter);
    }

    // Admin listing includes drafts/archived products and live stock per variant.
    const response = await api.get(`/api/admin/products?limit=200&${params.toString()}`);

    return response.data.products;
  }

  /**
   * Extract a complete singular product blueprint matrix by database identifier
   */
  async getProductById(id: string): Promise<Product> {
    const response = await fetch(`/api/products/${id}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    });

    if (!response.ok) throw new Error(`Failed to locate product resource node ID: ${id}`);
    return response.json();
  }

  /**
   * Commit a newly composed framework entity, converting media file drops to backend storage streams
   */
  async createProduct(data: Partial<Product>): Promise<Product> {
    // Process form data payloads seamlessly to transparently ship native Blob files alongside texts
    const formData = new FormData();

    
    
    // Split native file objects apart from standard external link arrays
    data.images?.forEach((img) => {
      if (img.file) {
        formData.append("images", img.file);
      } else if (img.url) {
        formData.append("imageUrls", img.url);
      }
    });
    
    
    // Deconstruct fields safely out into payload wrappers
    formData.append('payload', JSON.stringify({
      name: data.name,
      slug: data.slug,
      description: data.description,
      price: data.price,
      comparePrice: data.comparePrice,
      sku: data.sku,
      categoryId: data.categoryId,
      isActive: data.isActive,
      status: data.status,
      metaTitle: data.metaTitle,
      metaDescription: data.metaDescription,
      hasVariants: data.hasVariants,
      variants: data.variants || [],
      tags: data.tags || []
    }));
    
    
    const response = await api.post("/api/products" , formData , {
      withCredentials : true
    })
    
    return response.data;
  }

  /**
   * Patch and modify parameters of an active infrastructure catalog branch node
   */
  async updateProduct(id: string, data: Partial<Product> & { deletedVariantIds?: string[] }, original?: Product | null): Promise<Product> {
    // 1. Fields + variants (JSON). Prices and stock are validated again by the API.
    const response = await api.put(`/api/admin/products/${id}`, {
      name: data.name,
      description: data.description,
      price: Number(data.price ?? 0),
      comparePrice: data.comparePrice ? Number(data.comparePrice) : null,
      sku: data.sku,
      categoryId: data.categoryId,
      isActive: Boolean(data.isActive),
      variants: (data.variants ?? []).map((v: any) => ({
        id: v.id,
        sku: v.sku,
        sizeValue: v.sizeValue,
        sizeUnit: v.sizeUnit,
        size: v.sizeValue ? undefined : v.size,
        price: Number(v.price ?? 0),
        stock: Number(v.stock ?? 0),
      })),
      deletedVariantIds: data.deletedVariantIds ?? [],
    });
    let product = response.data.product;

    // 2. Images removed in the form.
    const keptIds = new Set((data.images ?? []).map((i) => i.id).filter(Boolean));
    for (const img of original?.images ?? []) {
      if (img.id && !keptIds.has(img.id)) {
        product = (await api.delete(`/api/admin/products/${id}/images/${img.id}`)).data.product;
      }
    }

    // 3. New image files.
    const files = (data.images ?? []).filter((i) => i.file && !i.id).map((i) => i.file as File);
    if (files.length) {
      const fd = new FormData();
      files.forEach((f) => fd.append('images', f));
      product = (await api.post(`/api/admin/products/${id}/images`, fd)).data.product;
    }
    return product;
  }

  /**
   * Delete or soft-archive target database product node instance context
   */
  async deleteProduct(id: string): Promise<{ success: boolean }> {
    const response = await api.delete(`/api/products/${id}`, {
      withCredentials : true
    });

    if (!response.data) throw new Error(`Execution error dropping target structural node index: ${id}`);
    return response.data;
  }
}

export const productService = new ProductService();