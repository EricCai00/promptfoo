import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_GALLERY_SORT } from './gallerySorting';
import { getSavedResultsPagination, useResultsViewSettingsStore } from './store';

import type { ResultsFilter } from './store';

const initial = useResultsViewSettingsStore.getInitialState();
const filter: ResultsFilter = {
  id: 'saved',
  type: 'metadata',
  field: 'reasoningEffort',
  operator: 'equals',
  value: 'high',
  logicOperator: 'or',
  sortIndex: 0,
};

beforeEach(() => {
  useResultsViewSettingsStore.setState(initial, true);
});
afterEach(() => {
  useResultsViewSettingsStore.setState(initial, true);
});

describe('saved view preferences', () => {
  it('restores per-eval filters and sort rules from storage together with global value orders', async () => {
    const store = useResultsViewSettingsStore.getState();
    store.setGalleryColumns('8');
    store.setLastViewedEvalId('first');
    store.setResultPagination('first', { pageIndex: 1, pageSize: 10 });
    store.setGalleryFields(['model', 'status']);
    store.setGalleryHiddenResults('first', ['hidden']);
    store.setShowGalleryFieldNames(false);
    store.setResultFilters('first', [
      filter,
      { ...filter, id: 'draft', field: 'modelName', value: '', sortIndex: 1 },
    ]);
    store.setResultFilters('second', []);
    store.setGallerySort('first', {
      ...DEFAULT_GALLERY_SORT,
      mode: 'custom',
      cardOrder: ['result', 'placeholder:1:10:first'],
      valueOrders: { model: ['Z', 'A'], reasoningEffort: ['high', 'low'] },
      secondary: [{ field: 'reasoningEffort', mode: 'custom' }],
    });
    const saved = localStorage.getItem('eval-settings')!;
    useResultsViewSettingsStore.setState(initial, true);
    localStorage.setItem('eval-settings', saved);
    await useResultsViewSettingsStore.persist.rehydrate();
    const restored = useResultsViewSettingsStore.getState();
    expect(restored.lastViewedEvalId).toBe('first');
    expect(getSavedResultsPagination('first')).toEqual({ pageIndex: 1, pageSize: 10 });
    expect(getSavedResultsPagination('second')).toEqual({ pageIndex: 0, pageSize: 50 });
    expect(restored.galleryColumns).toBe('8');
    expect(restored.galleryFields).toEqual(['model', 'status']);
    expect(restored.galleryHiddenByEval.first).toEqual(['hidden']);
    expect(restored.showGalleryFieldNames).toBe(false);
    expect(restored.resultFiltersByEval.first.map((value) => value.value)).toEqual(['high', '']);
    expect(restored.resultFiltersByEval.first[0].logicOperator).toBe('or');
    expect(restored.resultFiltersByEval.second).toEqual([]);
    expect(restored.gallerySortByEval.first.secondary).toEqual([
      { field: 'reasoningEffort', mode: 'custom' },
    ]);
    expect(restored.gallerySortByEval.first.cardOrder).toEqual([
      'result',
      'placeholder:1:10:first',
    ]);
    expect(restored.galleryValueOrders).toEqual({
      model: ['Z', 'A'],
      reasoningEffort: ['high', 'low'],
    });
    expect(restored.galleryDefaultSort?.cardOrder).toEqual([]);
  });

  it('finds the eval and page for a layout saved before pagination was remembered', async () => {
    const cardOrder = ['one', 'placeholder:2:10:old', 'two'];
    localStorage.setItem(
      'eval-settings',
      JSON.stringify({
        version: 3,
        state: {
          resultsViewMode: 'gallery',
          gallerySortByEval: { old: { ...DEFAULT_GALLERY_SORT, mode: 'manual', cardOrder } },
        },
      }),
    );
    await useResultsViewSettingsStore.persist.rehydrate();
    const restored = useResultsViewSettingsStore.getState();
    expect(restored.lastViewedEvalId).toBe('old');
    expect(restored.gallerySortByEval.old.cardOrder).toEqual(cardOrder);
    expect(getSavedResultsPagination('old')).toEqual({ pageIndex: 2, pageSize: 10 });
  });

  it('reads changes from another tab before saving new preferences in this tab', () => {
    const local = useResultsViewSettingsStore.getState();
    local.setInComparisonMode(true);
    local.setComparisonEvalIds(['local-only']);
    const cardOrder = ['one', 'placeholder:0:50:other-tab'];
    const key = 'eval-settings';
    const newValue = JSON.stringify({
      version: 4,
      state: {
        gallerySortByEval: { a: { ...DEFAULT_GALLERY_SORT, mode: 'manual', cardOrder } },
      },
    });
    localStorage.setItem(key, newValue);
    window.dispatchEvent(new StorageEvent('storage', { key, newValue, storageArea: localStorage }));

    const synced = useResultsViewSettingsStore.getState();
    expect(synced.gallerySortByEval.a.cardOrder).toEqual(cardOrder);
    expect(synced.inComparisonMode).toBe(true);
    expect(synced.comparisonEvalIds).toEqual(['local-only']);
    synced.setGalleryColumns('6');
    const saved = JSON.parse(localStorage.getItem(key)!).state;
    expect(saved.galleryColumns).toBe('6');
    expect(saved.gallerySortByEval.a.cardOrder).toEqual(cardOrder);
    expect(saved).not.toHaveProperty('comparisonEvalIds');
  });

  it('migrates saved single-eval manual value orders to shared preferences', async () => {
    localStorage.setItem(
      'eval-settings',
      JSON.stringify({
        version: 2,
        state: {
          gallerySortByEval: {
            old: { ...DEFAULT_GALLERY_SORT, mode: 'custom', valueOrders: { model: ['Z', 'A'] } },
          },
        },
      }),
    );
    await useResultsViewSettingsStore.persist.rehydrate();
    expect(useResultsViewSettingsStore.getState().galleryColumns).toBe('auto');
    expect(useResultsViewSettingsStore.getState().showGalleryFieldNames).toBe(true);
    expect(useResultsViewSettingsStore.getState().galleryValueOrders.model).toEqual(['Z', 'A']);
    expect(useResultsViewSettingsStore.getState().galleryDefaultSort?.mode).toBe('custom');
    expect(useResultsViewSettingsStore.getState().resultFiltersByEval).toEqual({});
  });
});
