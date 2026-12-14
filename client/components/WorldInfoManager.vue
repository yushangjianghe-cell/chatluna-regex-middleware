<template>
  <div class="lb-card">
    <div class="lb-toolbar">
      <div>
        <h2 class="lb-card-title" style="margin: 0">世界书条目</h2>
        <span class="lb-hint">共 {{ entries.length }} 条，按用户消息与最近上下文的关键词命中注入</span>
      </div>
      <div class="lb-toolbar-group">
        <input
          v-model="search"
          class="lb-input lb-search"
          type="search"
          placeholder="搜索关键词或内容"
        />
        <input
          ref="fileInput"
          type="file"
          accept=".json,application/json"
          style="display: none"
          @change="onImport"
        />
        <button class="lb-btn" @click="fileInput?.click()">导入</button>
        <button class="lb-btn" @click="api.downloadWorldInfo().catch(showError)">导出</button>
        <button class="lb-btn lb-btn-primary" @click="openCreate">新增条目</button>
      </div>
    </div>

    <p v-if="error" class="lb-error-text" style="margin-top: 0">{{ error }}</p>

    <div v-if="loading" class="lb-empty">正在加载世界书数据...</div>

    <div v-else-if="!filtered.length" class="lb-empty">
      {{ search ? '没有匹配的世界书条目' : '暂无世界书条目，点击“新增条目”开始配置' }}
    </div>

    <div v-else class="lb-table-wrap">
      <table class="lb-table">
        <thead>
          <tr>
            <th class="lb-th">关键词</th>
            <th class="lb-th">内容摘要</th>
            <th class="lb-th">属性</th>
            <th class="lb-th">状态</th>
            <th class="lb-th">顺序</th>
            <th class="lb-th">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="entry in filtered" :key="entry.id" class="lb-tr">
            <td class="lb-td">
              <div class="lb-cell-keys">
                <span v-for="key in entry.keys" :key="key" class="lb-tag lb-tag-info">{{ key }}</span>
                <span v-if="entry.constant" class="lb-tag lb-tag-warning">常驻</span>
                <span v-if="!entry.keys.length && !entry.constant" class="lb-tag lb-tag-default">无关键词</span>
              </div>
            </td>
            <td class="lb-td">
              <div v-if="entry.comment" class="lb-entry-comment" :title="entry.comment">{{ entry.comment }}</div>
              <div class="lb-cell-content" :title="entry.content">{{ entry.content }}</div>
            </td>
            <td class="lb-td">
              <span class="lb-tag lb-tag-default">{{ positionLabel(entry.insertPosition) }}</span>
              <span v-if="entry.caseSensitive" class="lb-tag lb-tag-default" style="margin-left: 4px">区分大小写</span>
            </td>
            <td class="lb-td">
              <label class="lb-checkbox">
                <input type="checkbox" :checked="entry.enabled" @change="toggle(entry)" />
                {{ entry.enabled ? '启用' : '停用' }}
              </label>
            </td>
            <td class="lb-td" style="font-variant-numeric: tabular-nums">{{ entry.order }}</td>
            <td class="lb-td">
              <div class="lb-row-actions">
                <button class="lb-btn lb-btn-text" @click="openEdit(entry)">编辑</button>
                <button class="lb-btn lb-btn-text" :disabled="entry.order === minOrder" @click="move(entry, -1)">上移</button>
                <button class="lb-btn lb-btn-text" :disabled="entry.order === maxOrder" @click="move(entry, 1)">下移</button>
                <button class="lb-btn lb-btn-text lb-btn-danger" @click="remove(entry)">删除</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <Teleport to="body">
      <div v-if="showModal" class="lb-modal-overlay" @click.self="showModal = false">
        <div class="lb-page">
          <div class="lb-modal">
            <div class="lb-modal-header">
              <span class="lb-modal-title">{{ editing ? '编辑世界书条目' : '新增世界书条目' }}</span>
              <button class="lb-btn lb-btn-text" @click="showModal = false">关闭</button>
            </div>
            <div class="lb-modal-body">
              <div class="lb-form-grid">
                <div class="lb-form-item lb-form-item-full">
                  <label class="lb-label lb-label-required">触发关键词</label>
                  <input v-model="form.keys" class="lb-input" placeholder="多个关键词用逗号分隔，例如：森林, 城堡, 魔法" />
                  <span class="lb-hint">按字面文本匹配，不使用正则表达式；常驻条目可留空</span>
                </div>
                <div class="lb-form-item lb-form-item-full">
                  <label class="lb-label lb-label-required">注入内容</label>
                  <textarea v-model="form.content" class="lb-textarea" rows="8" placeholder="命中关键词后插入到 ChatLuna 上下文的内容"></textarea>
                </div>
                <div class="lb-form-item">
                  <label class="lb-label">插入位置</label>
                  <select v-model="form.insertPosition" class="lb-select">
                    <option value="default">由预设决定</option>
                    <option value="before_char_defs">角色定义前</option>
                    <option value="after_char_defs">角色定义后</option>
                    <option value="before_example_messages">示例对话前</option>
                    <option value="after_example_messages">示例对话后</option>
                  </select>
                </div>
                <div class="lb-form-item">
                  <label class="lb-label">扫描深度</label>
                  <input v-model.number="form.scanDepth" class="lb-input" type="number" min="0" placeholder="跟随全局设置" />
                </div>
                <div class="lb-form-item lb-form-item-full">
                  <div class="lb-check-row">
                    <label class="lb-checkbox"><input v-model="form.enabled" type="checkbox" />启用</label>
                    <label class="lb-checkbox"><input v-model="form.constant" type="checkbox" />常驻注入（无需关键词）</label>
                    <label class="lb-checkbox"><input v-model="form.caseSensitive" type="checkbox" />区分大小写</label>
                    <label class="lb-checkbox"><input v-model="form.recursiveScan" type="checkbox" />允许嵌套触发</label>
                  </div>
                </div>
              </div>
              <p v-if="formError" class="lb-error-text">{{ formError }}</p>
            </div>
            <div class="lb-modal-footer">
              <button class="lb-btn" @click="showModal = false">取消</button>
              <button class="lb-btn lb-btn-primary" :disabled="saving" @click="save">
                {{ saving ? '保存中...' : '保存' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api, type WorldInfo } from '../api'

const emit = defineEmits(['change'])
const fileInput = ref<HTMLInputElement | null>(null)
const entries = ref<WorldInfo[]>([])
const search = ref('')
const loading = ref(true)
const saving = ref(false)
const error = ref('')
const formError = ref('')
const showModal = ref(false)
const editing = ref<WorldInfo | null>(null)

const form = ref({
  keys: '',
  content: '',
  insertPosition: 'default',
  scanDepth: 0,
  enabled: true,
  constant: false,
  caseSensitive: false,
  recursiveScan: false,
})

const filtered = computed(() => {
  const query = search.value.trim().toLowerCase()
  if (!query) return entries.value
  return entries.value.filter((entry) =>
    entry.keys.some((key) => key.toLowerCase().includes(query))
    || entry.content.toLowerCase().includes(query)
    || (entry.comment ?? '').toLowerCase().includes(query))
})

const minOrder = computed(() => Math.min(...entries.value.map((item) => item.order), 0))
const maxOrder = computed(() => Math.max(...entries.value.map((item) => item.order), 0))

function positionLabel(position: string): string {
  const labels: Record<string, string> = {
    default: '预设位置',
    before_char_defs: '角色定义前',
    after_char_defs: '角色定义后',
    before_example_messages: '示例前',
    after_example_messages: '示例后',
  }
  return labels[position] ?? '预设位置'
}

function showError(err: any): void {
  error.value = err?.message ?? String(err)
}

async function load(): Promise<void> {
  loading.value = true
  try {
    entries.value = await api.getWorldInfo()
  } catch (err) {
    showError(err)
  } finally {
    loading.value = false
  }
}

function openCreate(): void {
  editing.value = null
  formError.value = ''
  form.value = {
    keys: '',
    content: '',
    insertPosition: 'default',
    scanDepth: 0,
    enabled: true,
    constant: false,
    caseSensitive: false,
    recursiveScan: false,
  }
  showModal.value = true
}

function openEdit(entry: WorldInfo): void {
  editing.value = entry
  formError.value = ''
  form.value = {
    keys: entry.keys.join(', '),
    content: entry.content,
    insertPosition: entry.insertPosition || 'default',
    scanDepth: entry.scanDepth ?? 0,
    enabled: entry.enabled,
    constant: entry.constant,
    caseSensitive: entry.caseSensitive,
    recursiveScan: Boolean(entry.recursiveScan),
  }
  showModal.value = true
}

async function save(): Promise<void> {
  const keys = form.value.keys.split(/[,，\n]/).map((item) => item.trim()).filter(Boolean)
  if (!keys.length && !form.value.constant) {
    formError.value = '请填写触发关键词，或勾选常驻注入'
    return
  }
  if (!form.value.content.trim()) {
    formError.value = '请填写注入内容'
    return
  }

  saving.value = true
  error.value = ''
  try {
    const payload = {
      keys,
      content: form.value.content,
      insertPosition: form.value.insertPosition,
      scanDepth: form.value.scanDepth || undefined,
      enabled: form.value.enabled,
      constant: form.value.constant,
      caseSensitive: form.value.caseSensitive,
      recursiveScan: form.value.recursiveScan,
      order: editing.value?.order ?? entries.value.length,
    }
    if (editing.value) await api.updateWorldInfo(editing.value.id, payload)
    else await api.createWorldInfo(payload)
    showModal.value = false
    await load()
    emit('change')
  } catch (err) {
    formError.value = err instanceof Error ? err.message : String(err)
  } finally {
    saving.value = false
  }
}

async function toggle(entry: WorldInfo): Promise<void> {
  try {
    await api.updateWorldInfo(entry.id, { enabled: !entry.enabled })
    emit('change')
  } catch (err) {
    showError(err)
    await load()
  }
}

async function remove(entry: WorldInfo): Promise<void> {
  if (!window.confirm(`删除世界书条目「${entry.keys.join('、') || '常驻'}」？`)) return
  try {
    await api.deleteWorldInfo(entry.id)
    await load()
    emit('change')
  } catch (err) {
    showError(err)
  }
}

async function move(entry: WorldInfo, delta: number): Promise<void> {
  const target = entries.value.find((item) => item.order === entry.order + delta)
  if (!target) return
  try {
    await api.reorderWorldInfo([
      { id: entry.id, order: target.order },
      { id: target.id, order: entry.order },
    ])
    await load()
  } catch (err) {
    showError(err)
  }
}

async function onImport(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  error.value = ''
  try {
    const result = await api.importFile(file)
    window.alert(result.message)
    await load()
    emit('change')
  } catch (err) {
    showError(err)
  } finally {
    input.value = ''
  }
}

onMounted(load)
</script>
