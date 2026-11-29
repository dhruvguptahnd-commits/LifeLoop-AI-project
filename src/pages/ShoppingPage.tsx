import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Minus, Plus, PlusCircle, Search, Trash2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useWorkspace } from '@/hooks/useWorkspace';
import { createShoppingItem, deleteShoppingItem, updateShoppingItem } from '@/services/dataService';
import { shoppingItemSchema } from '@/lib/validation';
import { cn } from '@/lib/utils';
import { EmptyState } from '@/components/ui/EmptyState';
import { Tilt3DCard } from '@/components/ui/Tilt3DCard';

export function ShoppingPage() {
  const { user } = useAuth();
  const { data: workspace, invalidateWorkspace } = useWorkspace();
  const { pushToast } = useToast();

  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState(1);
  const [newCategory, setNewCategory] = useState('Groceries');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);

  const items = useMemo(() => workspace?.shopping_items ?? [], [workspace?.shopping_items]);

  const { pending, purchased } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = items.filter(
      (i) => !q || i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q),
    );
    return {
      pending: filtered.filter((i) => !i.purchased),
      purchased: filtered.filter((i) => i.purchased),
    };
  }, [items, search]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const parsed = shoppingItemSchema.safeParse({
      name: newName,
      quantity: newQty,
      category: newCategory,
    });
    if (!parsed.success) {
      pushToast({ kind: 'error', title: parsed.error.issues[0]?.message || 'Invalid item' });
      return;
    }

    setAdding(true);
    try {
      await createShoppingItem(user.id, parsed.data);
      setNewName('');
      setNewQty(1);
      await invalidateWorkspace();
      pushToast({ kind: 'success', title: `Added "${parsed.data.name}"` });
    } catch (err) {
      pushToast({ kind: 'error', title: 'Could not add item', description: (err as Error).message });
    } finally {
      setAdding(false);
    }
  };

  const handleToggle = async (id: string, current: boolean) => {
    try {
      await updateShoppingItem(id, { purchased: !current });
      await invalidateWorkspace();
    } catch (err) {
      pushToast({ kind: 'error', title: 'Update failed', description: (err as Error).message });
    }
  };

  const handleStepQty = async (id: string, nextQty: number) => {
    if (nextQty < 1 || nextQty > 999) return;
    try {
      await updateShoppingItem(id, { quantity: nextQty });
      await invalidateWorkspace();
    } catch (err) {
      pushToast({ kind: 'error', title: 'Quantity update failed', description: (err as Error).message });
    }
  };

  const handleDelete = async (id: string, name: string) => {
    try {
      await deleteShoppingItem(id);
      await invalidateWorkspace();
      pushToast({ kind: 'info', title: `Removed "${name}"` });
    } catch (err) {
      pushToast({ kind: 'error', title: 'Delete failed', description: (err as Error).message });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-ll-navy">Shopping List</h1>
          <p className="text-sm text-ll-muted mt-1">
            Quick-add groceries or supplies, adjust quantities, and check off purchases live.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-ll-surface-elevated border border-ll-border font-mono text-xs text-ll-muted tabular-nums">
          <span>{pending.length} pending</span>
          <span>·</span>
          <span className="text-ll-success font-semibold">{purchased.length} purchased</span>
        </div>
      </div>

      {/* Quick-Add Bar */}
      <form
        onSubmit={handleAdd}
        className="ll-glass-card p-4 border border-ll-electric/45 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
      >
        <div className="relative flex-1">
          <PlusCircle className="w-4 h-4 text-ll-primary-accessible absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Add an item (e.g., Oat Milk, USB-C Hub, Bread)..."
            aria-label="New shopping item name"
            className="ll-input w-full pl-10 pr-3 py-2.5 text-sm"
          />
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="shop-qty" className="text-xs font-semibold text-ll-muted">
            Qty
          </label>
          <input
            id="shop-qty"
            type="number"
            min={1}
            max={999}
            value={newQty}
            onChange={(e) => setNewQty(Math.max(1, Number(e.target.value) || 1))}
            className="ll-input w-20 px-3 py-2.5 text-sm font-mono tabular-nums"
          />
        </div>

        <select
          aria-label="Shopping category"
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value)}
          className="ll-input px-3 py-2.5 text-sm"
        >
          <option value="Groceries">Groceries</option>
          <option value="Tech & Lab">Tech &amp; Lab</option>
          <option value="Home">Home</option>
          <option value="Exhibition">Exhibition</option>
        </select>

        <button
          type="submit"
          disabled={adding}
          className="ll-btn-primary px-5 py-2.5 rounded-xl text-sm font-semibold shrink-0"
        >
          {adding ? 'Adding...' : 'Add Item'}
        </button>
      </form>

      {/* Cart Completion 3D Progress Bar */}
      {(pending.length > 0 || purchased.length > 0) && (
        <Tilt3DCard maxTilt={4} className="ll-glass-card p-3.5 space-y-1.5 rounded-[22px]">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-ll-navy">Shopping Progress</span>
            <span className="font-mono text-ll-primary-accessible tabular-nums">
              {purchased.length} / {pending.length + purchased.length} items checked
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-ll-bg-2 overflow-hidden border border-ll-border">
            <motion.div
              className="h-full rounded-full bg-electric-gradient"
              initial={{ width: 0 }}
              animate={{
                width: `${Math.round((purchased.length / Math.max(1, pending.length + purchased.length)) * 100)}%`,
              }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
            />
          </div>
        </Tilt3DCard>
      )}

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-ll-muted absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter shopping items..."
          aria-label="Filter shopping items"
          className="ll-input w-full pl-10 pr-3 py-2 text-xs"
        />
      </div>

      {/* Pending & Purchased Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 ll-glass-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-lg text-ll-navy">To Buy</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-ll-bg-2 text-ll-primary-accessible text-xs font-semibold tabular-nums">
              {pending.length} items
            </span>
          </div>

          {pending.length === 0 ? (
            <EmptyState
              variant="shopping"
              title="Shopping list is empty"
              description="Add items above or ask your AI assistant to add groceries."
            />
          ) : (
            <div className="space-y-2.5">
              <AnimatePresence>
                {pending.map((item) => (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -20, transition: { duration: 0.18 } }}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-ll-bg-2/70 border border-ll-border"
                  >
                  <button
                    type="button"
                    onClick={() => handleToggle(item.id, item.purchased)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left"
                  >
                    <span className="w-5 h-5 rounded-md border-2 border-ll-primary-accessible bg-ll-surface-elevated flex items-center justify-center shrink-0" />
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-ll-navy truncate">{item.name}</p>
                      <p className="text-xs text-ll-muted">{item.category}</p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <motion.button
                      whileTap={{ scale: 0.88 }}
                      type="button"
                      onClick={() => handleStepQty(item.id, item.quantity - 1)}
                      aria-label={`Decrease quantity of ${item.name}`}
                      className="w-8 h-8 rounded-lg bg-ll-surface-elevated border border-ll-border flex items-center justify-center hover:border-ll-electric"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </motion.button>
                    <span className="w-8 text-center font-mono text-sm font-semibold tabular-nums">
                      {item.quantity}
                    </span>
                    <motion.button
                      whileTap={{ scale: 0.88 }}
                      type="button"
                      onClick={() => handleStepQty(item.id, item.quantity + 1)}
                      aria-label={`Increase quantity of ${item.name}`}
                      className="w-8 h-8 rounded-lg bg-ll-surface-elevated border border-ll-border flex items-center justify-center hover:border-ll-electric"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </motion.button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id, item.name)}
                      aria-label={`Delete ${item.name}`}
                      className="p-1.5 ml-1 rounded-lg text-ll-muted hover:text-ll-danger hover:bg-[var(--ll-danger-bg)]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 ll-glass-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-bold text-lg text-ll-navy">Purchased</h2>
            <div className="flex items-center gap-2">
              {purchased.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await Promise.all(purchased.map((item) => deleteShoppingItem(item.id)));
                      await invalidateWorkspace();
                      pushToast({ kind: 'info', title: `Cleared ${purchased.length} purchased item(s)` });
                    } catch (err) {
                      pushToast({ kind: 'error', title: 'Clear failed', description: (err as Error).message });
                    }
                  }}
                  className="text-[11px] font-semibold text-ll-muted hover:text-ll-danger transition-colors"
                >
                  Clear all
                </button>
              )}
              <span className="px-2.5 py-0.5 rounded-full bg-[var(--ll-success-bg)] text-ll-success text-xs font-semibold tabular-nums">
                {purchased.length} items
              </span>
            </div>
          </div>

          {purchased.length === 0 ? (
            <p className="text-sm text-ll-muted py-6 text-center">Checked items will appear here.</p>
          ) : (
            <div className="space-y-2.5">
              <AnimatePresence>
                {purchased.map((item) => (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20, transition: { duration: 0.18 } }}
                    className={cn(
                      'flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-ll-bg-2/40 border border-ll-border opacity-85',
                    )}
                  >
                  <button
                    type="button"
                    onClick={() => handleToggle(item.id, item.purchased)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left"
                  >
                    <span className="w-5 h-5 rounded-md bg-ll-success text-white flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-medium text-sm text-ll-muted line-through truncate">{item.name}</p>
                      <p className="text-xs text-ll-muted">{item.category}</p>
                    </div>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-xs text-ll-muted tabular-nums">x{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id, item.name)}
                      aria-label={`Delete ${item.name}`}
                      className="p-1 text-ll-muted hover:text-ll-danger"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
