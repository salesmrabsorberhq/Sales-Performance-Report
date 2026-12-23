import { useMemo, useState } from 'react';
import { ArrowUpDown } from 'lucide-react';
import type { DashboardFilters, Language, SalesAnalyticsResult } from '../types/sales';
import { formatRM } from '../utils/i18n';
import { HorizontalBarList } from './Charts';

interface ProductsViewProps {
  analytics: SalesAnalyticsResult;
  filters: DashboardFilters;
  lang: Language;
  onFilterChange: (patch: Partial<DashboardFilters>) => void;
}

type ProductSortKey = 'revenue' | 'units' | 'orders' | 'avgPrice';

export function ProductsView({ analytics, filters, lang, onFilterChange }: ProductsViewProps) {
  const [sortBy, setSortBy] = useState<ProductSortKey>('revenue');
  const [sortAsc, setSortAsc] = useState(false);

  const sortedProducts = useMemo(() => {
    const list = [...analytics.byProduct];
    list.sort((a, b) => {
      const av = a[sortBy] ?? -1;
      const bv = b[sortBy] ?? -1;
      return sortAsc ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });
    return list;
  }, [analytics.byProduct, sortBy, sortAsc]);

  const toggleSort = (key: ProductSortKey) => {
    if (sortBy === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortBy(key);
      setSortAsc(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              {lang === 'bm' ? 'Pecahan Kategori Produk' : 'Category Revenue Mix'}
            </h2>
            {filters.category !== 'all' && (
              <button
                type="button"
                onClick={() => onFilterChange({ category: 'all' })}
                className="text-xs text-red-600 hover:underline"
              >
                Clear filter
              </button>
            )}
          </div>
          <HorizontalBarList
            items={analytics.byCategory}
            emptyText="No category data"
            accentColor="red"
            onSelect={(cat) => onFilterChange({ category: cat })}
            activeName={filters.category}
          />
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            {lang === 'bm' ? 'Ringkasan Jualan & Unit Kategori' : 'Category Sales & Volume Summary'}
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 font-medium">
                  <th className="text-left py-2.5 pr-3">{lang === 'bm' ? 'Kategori' : 'Category'}</th>
                  <th className="text-right py-2.5 px-2">{lang === 'bm' ? 'Unit' : 'Units'}</th>
                  <th className="text-right py-2.5 px-2">{lang === 'bm' ? 'Pesanan' : 'Orders'}</th>
                  <th className="text-right py-2.5 px-2">{lang === 'bm' ? 'Jualan' : 'Revenue'}</th>
                  <th className="text-right py-2.5 pl-2">{lang === 'bm' ? 'Sumbangan' : 'Share'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analytics.byCategory.map((c) => (
                  <tr key={c.name} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-medium text-slate-900">{c.name}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700">{c.units}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600">{c.orders}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatRM(c.revenue, 2)}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono tabular-nums text-slate-600">
                      {c.sharePct.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Full SKU Performance Table */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {lang === 'bm' ? 'Senarai Prestasi SKU Lengkap' : 'Complete SKU Performance Breakdown'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {sortedProducts.length} distinct products / services · Click column headers to sort
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 font-medium">
                <th className="text-left py-2.5 pr-3">Product / SKU</th>
                <th className="text-left py-2.5 px-3">Category</th>
                <th className="text-right py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('units')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Units <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="text-right py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('orders')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Orders <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="text-right py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('avgPrice')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Avg Price <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="text-right py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('revenue')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Revenue <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="text-right py-2.5 pl-3">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedProducts.map((p) => (
                <tr key={p.name} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-2.5 pr-3 font-medium text-slate-900">{p.name}</td>
                  <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">{p.category}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">{p.units}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">{p.orders}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                    {formatRM(p.avgPrice, 0)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatRM(p.revenue, 2)}
                  </td>
                  <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-slate-500">
                    {p.sharePct.toFixed(1)}%
                  </td>
                </tr>
              ))}
              {sortedProducts.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-sm text-slate-500">
                    No matching products found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
