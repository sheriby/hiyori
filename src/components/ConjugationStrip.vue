<script setup lang="ts">
export interface ConjugationItem {
  key: string;
  value: string;
}

defineProps<{
  items: ConjugationItem[];
}>();
</script>

<template>
  <dl v-if="items?.length" class="conj-strip" data-no-lookup>
    <div v-for="item in items" :key="item.key" class="conj-cell">
      <dt class="conj-key">{{ item.key }}</dt>
      <dd class="conj-val" lang="ja">{{ item.value }}</dd>
    </div>
  </dl>
</template>

<style scoped lang="scss">
.conj-strip {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px 14px;
  width: 100%;
  box-sizing: border-box;
  margin: 0;
  padding: 8px 11px;
  border-radius: var(--radius-md);
  background: var(--surface-raised);
  border: 1px solid var(--border-subtle);
}

.conj-cell {
  display: flex;
  align-items: baseline;
  gap: 7px;
  min-width: 0;
}

.conj-key {
  flex: none;
  min-width: 28px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--text-muted);
}

.conj-val {
  min-width: 0;
  margin: 0;
  font-size: 13px;
  font-weight: 560;
  line-height: 1.4;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

@media (max-width: 374px) {
  .conj-strip {
    gap: 5px 8px;
    padding: 7px 9px;
  }

  .conj-cell {
    gap: 5px;
  }

  .conj-key {
    min-width: 24px;
  }

  .conj-val {
    font-size: 12.5px;
  }
}
</style>
