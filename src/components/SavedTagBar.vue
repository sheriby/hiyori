<script setup lang="ts">
import { computed, ref } from "vue";
import {
  addItemTag,
  getItemTags,
  PRESET_SAVED_TAGS,
  removeItemTag,
} from "../stores/savedTags.ts";

const props = defineProps<{
  itemKey: string;
}>();

const editing = ref(false);
const draft = ref("");

const tags = computed(() => getItemTags(props.itemKey));
const availablePresets = computed(() =>
  PRESET_SAVED_TAGS.filter((t) => !tags.value.includes(t)),
);

function onAdd(tag: string): void {
  if (addItemTag(props.itemKey, tag)) {
    draft.value = "";
  }
}

function onSubmitDraft(): void {
  const val = draft.value.trim();
  if (!val) {
    editing.value = false;
    return;
  }
  onAdd(val);
  editing.value = false;
}

function onRemove(tag: string): void {
  removeItemTag(props.itemKey, tag);
}
</script>

<template>
  <div class="saved-tag-bar" data-no-lookup>
    <span v-for="t in tags" :key="t" class="saved-tag-chip">
      <span>{{ t }}</span>
      <button
        type="button"
        class="saved-tag-x"
        :aria-label="`移除标签 ${t}`"
        @click.stop="onRemove(t)"
      >×</button>
    </span>

    <template v-if="editing">
      <form class="saved-tag-editor" @submit.prevent="onSubmitDraft">
        <input
          v-model="draft"
          type="text"
          maxlength="24"
          class="saved-tag-input"
          placeholder="自定义标签…"
          aria-label="新增收藏标签"
          @keydown.esc.stop.prevent="editing = false"
        />
        <button type="submit" class="saved-tag-add-ok">添加</button>
        <button
          v-for="p in availablePresets"
          :key="p"
          type="button"
          class="saved-tag-preset"
          @click.stop="onAdd(p)"
        >+ {{ p }}</button>
        <button type="button" class="saved-tag-close" @click.stop="editing = false">完成</button>
      </form>
    </template>
    <button
      v-else
      type="button"
      class="saved-tag-trigger"
      :aria-label="tags.length ? '编辑标签' : '添加标签'"
      @click.stop="editing = true"
    >+ 标签</button>
  </div>
</template>

<style scoped lang="scss">
.saved-tag-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  margin-top: 6px;
}

.saved-tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 8px;
  border-radius: var(--radius-full);
  background: var(--accent-soft);
  color: var(--accent-text);
  font-size: 12px;
  font-weight: 560;
}

.saved-tag-x {
  position: relative;
  border: 0;
  padding: 0 2px;
  background: transparent;
  color: inherit;
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
  opacity: 0.72;

  &::after {
    content: "";
    position: absolute;
    inset: -8px -6px;
  }

  &:hover {
    opacity: 1;
  }
}

.saved-tag-trigger,
.saved-tag-preset,
.saved-tag-close,
.saved-tag-add-ok {
  position: relative;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-full);
  background: var(--surface-raised);
  color: var(--text-muted);
  font-family: inherit;
  font-size: 11px;
  padding: 2px 8px;
  min-height: 24px;
  cursor: pointer;

  &::after {
    content: "";
    position: absolute;
    inset: -8px -4px;
  }

  &:hover {
    color: var(--text-primary);
    border-color: var(--border);
  }
}

.saved-tag-add-ok {
  background: var(--accent-soft);
  border-color: var(--border-accent);
  color: var(--accent-text);
  font-weight: 600;
}

.saved-tag-editor {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.saved-tag-input {
  width: 112px;
  min-height: 26px;
  padding: 0 8px;
  border: 1px solid var(--border);
  border-radius: var(--radius-full);
  background: var(--surface);
  color: var(--text-primary);
  font-family: inherit;
  font-size: 12px;
}
</style>
