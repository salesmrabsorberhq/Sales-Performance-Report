import { useMemo, useState } from 'react';
import { ArrowUpDown, Download, Plus, Search } from 'lucide-react';
import type { DashboardFilters, Language, OrderStatus, SaleRecord } from '../types/sales';
import { formatRM } from '../utils/i18n';

interface TransactionsViewProps {
  records: SaleRecord[];
  filters: DashboardFilters;
  lang: Language;
  onFilterChange: (patch: Partial<DashboardFilters>) => void;
  onExportCsv: () => void;
  onAddRecord: (record: SaleRecord) => void;
}

type SortField = 'date' | 'revenue' | 'qty';

const STATUS_TEXT_CLASS: Record<OrderStatus, string> = {
  Completed: 'text-emerald-700 font-medium',
  Pending: 'text-amber-700 font-medium',
  Cancelled: 'text-red-600 font-medium',
  Refunded: 'text-slate-500 font-medium',
};

export function TransactionsView({
  records,
  filters,
  lang,
  onFilterChange,
  onExportCsv,
  onAddRecord,
}: TransactionsViewProps) {
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const [showAddForm, setShowAddForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [recordScope, setRecordScope] = useState<'all' | 'sales' | 'non_sales'>('all');

  const [newDate, setNewDate] = useState('2026-12-17');
  const [newBranch, setNewBranch] = useState('Shah Alam HQ');
  const [newStaff, setNewStaff] = useState('Aiman Hakim');
  const [newChannel, setNewChannel] = useState('Walk-In Workshop');
  const [newCategory, setNewCategory] = useState('Absorber');
  const [newProduct, setNewProduct] = useState('');
  const [newQty, setNewQty] = useState('1');
  const [newRevenue, setNewRevenue] = useState('');
  const [newStatus, setNewStatus] = useState<OrderStatus>('Completed');

  const pageSize = 15;

  const nonSalesCount = useMemo(() => records.filter((r) => Boolean(r.isNonSales)).length, [records]);

  const sorted = useMemo(() => {
    const scoped = records.filter((r) => {
      if (recordScope === 'sales') return !r.isNonSales;
      if (recordScope === 'non_sales') return Boolean(r.isNonSales);
      return true;
    });
    const copy = [...scoped];
    copy.sort((a, b) => {
      if (sortField === 'date') {
        return sortAsc ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date);
      }
      return sortAsc ? a[sortField] - b[sortField] : b[sortField] - a[sortField];
    });
    return copy;
  }, [records, recordScope, sortField, sortAsc]);

  const totalPages = Math.max(Math.ceil(sorted.length / pageSize), 1);
  const safePage = Math.min(page, totalPages);
  const pagedRows = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
    setPage(1);
  };

  const handleCreateEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const qtyNum = Number(newQty);
    const revNum = Number(newRevenue);

    if (!newProduct.trim()) {
      setFormError('Please enter a product or service name.');
      return;
    }
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setFormError('Quantity must be greater than 0.');
      return;
    }
    if (!Number.isFinite(revNum) || revNum <= 0) {
      setFormError('Total sales amount (RM) must be greater than 0.');
      return;
    }

    const record: SaleRecord = {
      id: `MA-${Date.now().toString().slice(-6)}`,
      date: newDate || '2026-12-17',
      branch: newBranch.trim() || 'Shah Alam HQ',
      salesperson: newStaff.trim() || 'Unassigned',
      channel: newChannel.trim() || 'Walk-In Workshop',
      category: newCategory.trim() || 'Absorber',
      product: newProduct.trim(),
      qty: qtyNum,
      unitPrice: revNum / qtyNum,
      revenue: revNum,
      cost: null,
      status: newStatus,
    };

    onAddRecord(record);
    setNewProduct('');
    setNewRevenue('');
    setFormError(null);
    setShowAddForm(false);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-sm">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search invoice, product, vehicle, customer, or staff"
              value={filters.search}
              onChange={(e) => {
                onFilterChange({ search: e.target.value });
                setPage(1);
              }}
              placeholder={
                lang === 'bm'
                  ? 'Cari no resit, produk, kereta, staf...'
                  : 'Search invoice, product, car model, staff...'
              }
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
            />
          </div>

          <select
            aria-label="Filter by order status"
            value={filters.status}
            onChange={(e) => {
              onFilterChange({ status: e.target.value as DashboardFilters['status'] });
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-red-600"
          >
            <option value="all">All Statuses</option>
            <option value="Completed">Completed</option>
            <option value="Pending">Pending</option>
            <option value="Cancelled">Cancelled</option>
            <option value="Refunded">Refunded</option>
          </select>

          {nonSalesCount > 0 && (
            <select
              aria-label="Filter sales vs non-sales claims"
              value={recordScope}
              onChange={(e) => {
                setRecordScope(e.target.value as 'all' | 'sales' | 'non_sales');
                setPage(1);
              }}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-red-600"
            >
              <option value="all">{lang === 'bm' ? 'Semua Rekod' : 'All Records'}</option>
              <option value="sales">{lang === 'bm' ? 'Jualan Sahaja' : 'Sales Only'}</option>
              <option value="non_sales">
                {lang === 'bm'
                  ? `Claim / Warranty / Marketing (${nonSalesCount})`
                  : `Claim / Warranty / Marketing (${nonSalesCount})`}
              </option>
            </select>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{lang === 'bm' ? 'Tambah Rekod' : 'Add Entry'}</span>
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export CSV ({sorted.length})</span>
          </button>
        </div>
      </div>

      {/* Quick Add Record Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateEntry}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              {lang === 'bm' ? 'Tambah Transaksi Jualan Baharu' : 'Log New Sales Transaction'}
            </h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              Close
            </button>
          </div>
          {formError && (
            <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {formError}
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs text-slate-600 mb-1" htmlFor="entry-date">
                Date
              </label>
              <input
                id="entry-date"
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1" htmlFor="entry-branch">
                Branch
              </label>
              <input
                id="entry-branch"
                type="text"
                value={newBranch}
                onChange={(e) => setNewBranch(e.target.value)}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1" htmlFor="entry-staff">
                Salesperson
              </label>
              <input
                id="entry-staff"
                type="text"
                value={newStaff}
                onChange={(e) => setNewStaff(e.target.value)}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1" htmlFor="entry-channel">
                Channel
              </label>
              <input
                id="entry-channel"
                type="text"
                value={newChannel}
                onChange={(e) => setNewChannel(e.target.value)}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1" htmlFor="entry-category">
                Category
              </label>
              <input
                id="entry-category"
                type="text"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-600 mb-1" htmlFor="entry-product">
                Product / SKU *
              </label>
              <input
                id="entry-product"
                type="text"
                placeholder="e.g. KYB Excel-G Full Set (Myvi)"
                value={newProduct}
                onChange={(e) => setNewProduct(e.target.value)}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1" htmlFor="entry-qty">
                Qty *
              </label>
              <input
                id="entry-qty"
                type="number"
                min={1}
                value={newQty}
                onChange={(e) => setNewQty(e.target.value)}
                className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1" htmlFor="entry-rev">
                Total Sales (RM) *
              </label>
              <input
                id="entry-rev"
                type="number"
                step="0.01"
                min={0}
                placeholder="880.00"
                value={newRevenue}
                onChange={(e) => setNewRevenue(e.target.value)}
                className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1" htmlFor="entry-status">
                Status
              </label>
              <select
                id="entry-status"
                aria-label="New entry status"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as OrderStatus)}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Completed">Paid</option>
                <option value="Pending">Pending</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors"
            >
              Save Transaction
            </button>
          </div>
        </form>
      )}

      {/* Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 font-medium">
              <tr>
                <th className="text-left py-3 px-4">Invoice</th>
                <th className="text-left py-3 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('date')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Date <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="text-left py-3 px-3">Branch & Staff</th>
                <th className="text-left py-3 px-3">Channel</th>
                <th className="text-left py-3 px-3">Product / Vehicle</th>
                <th className="text-right py-3 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('qty')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Qty <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="text-right py-3 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('revenue')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Total (RM) <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="text-left py-3 px-4">Classification / Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedRows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">{r.id}</td>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-700 whitespace-nowrap">{r.date}</td>
                  <td className="py-2.5 px-3">
                    <div className="text-slate-900 font-medium text-xs">{r.branch}</div>
                    <div className="text-slate-500 text-xs">{r.salesperson}</div>
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                    <div>{r.channel}</div>
                    {r.division && <div className="text-[11px] text-slate-400">{r.division}</div>}
                  </td>
                  <td className="py-2.5 px-3 max-w-[280px]">
                    <div className="font-medium text-slate-900 truncate" title={r.product}>
                      {r.product}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {r.category}
                      {r.vehicleModel ? ` · ${r.vehicleModel}` : ''}
                      {r.customer ? ` · ${r.customer}` : ''}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">{r.qty}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                    {formatRM(r.revenue, 2)}
                  </td>
                  <td className="py-2.5 px-4 text-xs whitespace-nowrap">
                    {r.isNonSales ? (
                      <span className="text-amber-700 font-medium">
                        {r.nonSalesCategory || 'Non-Sales'} (Excluded)
                      </span>
                    ) : (
                      <span className={STATUS_TEXT_CLASS[r.status]}>{r.status}</span>
                    )}
                  </td>
                </tr>
              ))}
              {pagedRows.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                    No transactions match your search or filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {sorted.length > pageSize && (
          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, sorted.length)} of{' '}
              {sorted.length} records
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded border border-slate-300 disabled:opacity-40 hover:bg-slate-50"
              >
                Previous
              </button>
              <span className="font-mono tabular-nums">
                Page {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded border border-slate-300 disabled:opacity-40 hover:bg-slate-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
