import { useState, useCallback } from 'react';
import { Trash2, CheckSquare, X } from 'lucide-react';
import { executeApiMutation } from '../utils/apiClient';

/**
 * Shared hook to manage row multi-selection for bulk deletion across tables.
 */
export function useBulkSelection() {
  const [selectedIds, setSelectedIds] = useState([]);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  const toggleItem = useCallback((id) => {
    if (id === undefined || id === null) return;
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const toggleAllVisible = useCallback((visibleIds) => {
    const cleanIds = (visibleIds || []).filter((id) => id !== undefined && id !== null);
    if (cleanIds.length === 0) return;
    setSelectedIds((prev) => {
      const allSelected = cleanIds.every((id) => prev.includes(id));
      if (allSelected) {
        return prev.filter((id) => !cleanIds.includes(id));
      }
      const next = new Set([...prev, ...cleanIds]);
      return Array.from(next);
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedIds([]);
  }, []);

  const isSelected = useCallback((id) => selectedIds.includes(id), [selectedIds]);

  const areAllVisibleSelected = useCallback(
    (visibleIds) => {
      const cleanIds = (visibleIds || []).filter((id) => id !== undefined && id !== null);
      return cleanIds.length > 0 && cleanIds.every((id) => selectedIds.includes(id));
    },
    [selectedIds]
  );

  return {
    selectedIds,
    setSelectedIds,
    selectedCount: selectedIds.length,
    isBulkDeleting,
    setIsBulkDeleting,
    toggleItem,
    toggleAllVisible,
    clearSelection,
    isSelected,
    areAllVisibleSelected
  };
}

/**
 * Shared batch executor for deleting selected items via API without silent drift.
 */
export async function executeBulkDelete({ ids, getUrl, bulkUrl, onProgressDone }) {
  const cleanIds = Array.isArray(ids) ? ids.filter((id) => id !== undefined && id !== null) : [];
  const deletedIds = [];
  const failed = [];
  let offlineMode = false;

  if (bulkUrl && cleanIds.length > 0) {
    const bulkMut = await executeApiMutation(bulkUrl, {
      method: 'POST',
      body: JSON.stringify({ ids: cleanIds })
    });
    if (bulkMut.offline) {
      offlineMode = true;
      deletedIds.push(...cleanIds);
      if (typeof onProgressDone === 'function') {
        onProgressDone(deletedIds, failed, offlineMode);
      }
      return { deletedIds, failed, offlineMode };
    }
    if (bulkMut.ok) {
      const confirmedIds = Array.isArray(bulkMut.json?.deletedIds) ? bulkMut.json.deletedIds : cleanIds;
      deletedIds.push(...confirmedIds);
      if (typeof onProgressDone === 'function') {
        onProgressDone(deletedIds, failed, false);
      }
      return { deletedIds, failed, offlineMode: false, json: bulkMut.json || null };
    }
    if (bulkMut.status !== 404) {
      for (const id of cleanIds) {
        failed.push({ id, message: bulkMut.message || 'تعذر تنفيذ الحذف الجماعي من قاعدة البيانات' });
      }
      if (typeof onProgressDone === 'function') {
        onProgressDone(deletedIds, failed, false);
      }
      return { deletedIds, failed, offlineMode: false };
    }
  }

  for (const id of cleanIds) {
    const mut = await executeApiMutation(getUrl(id), { method: 'DELETE' });
    if (mut.offline) {
      offlineMode = true;
      deletedIds.push(id);
    } else if (mut.ok || mut.status === 404) {
      deletedIds.push(id);
    } else {
      failed.push({ id, message: mut.message || 'تعذر حذف السجل من قاعدة البيانات' });
    }
  }

  if (typeof onProgressDone === 'function') {
    onProgressDone(deletedIds, failed, offlineMode);
  }
  return { deletedIds, failed, offlineMode };
}

/**
 * Sticky/inline multi-select action bar rendered whenever >= 1 rows are checked.
 */
export function BulkSelectionBar({
  selectedCount,
  visibleCount = 0,
  allVisibleSelected = false,
  onToggleSelectAll,
  onClearSelection,
  onDeleteSelected,
  isDeleting = false,
  entityLabel = 'سجل'
}) {
  if (!selectedCount) return null;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        flexWrap: 'wrap',
        background: 'linear-gradient(135deg, #fef2f2 0%, #fff1f2 100%)',
        border: '1.5px solid #fca5a5',
        borderRadius: '10px',
        padding: '10px 14px',
        marginBottom: '12px',
        boxShadow: '0 4px 12px rgba(220, 38, 38, 0.08)'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            background: '#dc2626',
            color: '#ffffff',
            padding: '4px 10px',
            borderRadius: '999px',
            fontSize: '12px',
            fontWeight: 800
          }}
        >
          <CheckSquare size={14} />
          <span>تم تحديد {selectedCount.toLocaleString('ar-LY')} {entityLabel}</span>
        </span>

        {typeof onToggleSelectAll === 'function' && visibleCount > 0 && (
          <button
            type="button"
            onClick={onToggleSelectAll}
            style={{
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              color: '#0f172a',
              padding: '5px 10px',
              borderRadius: '8px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            {allVisibleSelected
              ? 'إلغاء تحديد الظاهر'
              : `تحديد كل الظاهر (${visibleCount.toLocaleString('ar-LY')})`}
          </button>
        )}

        <button
          type="button"
          onClick={onClearSelection}
          disabled={isDeleting}
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            color: '#475569',
            padding: '5px 10px',
            borderRadius: '8px',
            fontSize: '12px',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px'
          }}
        >
          <X size={13} />
          <span>إلغاء التحديد</span>
        </button>
      </div>

      <button
        type="button"
        onClick={onDeleteSelected}
        disabled={isDeleting}
        style={{
          background: isDeleting ? '#94a3b8' : 'linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)',
          color: '#ffffff',
          border: 'none',
          borderRadius: '8px',
          padding: '7px 14px',
          fontSize: '12.5px',
          fontWeight: 800,
          cursor: isDeleting ? 'wait' : 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          boxShadow: '0 2px 6px rgba(220, 38, 38, 0.25)'
        }}
      >
        <Trash2 size={14} />
        <span>
          {isDeleting
            ? 'جاري الحذف الفعلي...'
            : `حذف المحدد نهائياً (${selectedCount.toLocaleString('ar-LY')})`}
        </span>
      </button>
    </div>
  );
}
